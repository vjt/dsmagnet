// The DSM Web API, as Download Station uses it. Measured shapes: docs/api.md.

/** A DSM API error; `code` is DSM's error code. */
export class DsmError extends Error {
  constructor(code, message = `DSM error ${code}`) {
    super(message);
    this.name = "DsmError";
    this.code = code;
  }
}

// 105 also means "no permission" (e.g. no File Station privilege), so it is not one of these.
const NO_SESSION = 119;
const SESSION_CODES = new Set([106, 107, NO_SESSION]);

/** True when the DSM session is gone and the user has to log in again. */
export function isSessionError(err) {
  return err instanceof DsmError && SESSION_CODES.has(err.code);
}

// APIs whose SYNO.API.Info entry says requestFormat "JSON": every param value JSON-encoded.
const JSON_FORMAT = new Set([
  "SYNO.DownloadStation2.Task",
  "SYNO.DownloadStation2.Settings.Location",
  "SYNO.DownloadStation2.Settings.BT",
  "SYNO.FileStation.List",
]);

const TASK = "SYNO.DownloadStation2.Task";
const TIMEOUT_MS = 15000;
const FINISHED = 5; // Download Station's TASK_FINISHED
const stripSlash = (path) => path.replace(/^\//, "");

export function createClient({ fetch, base = "/webapi" }) {
  let token = null;
  let session = null; // the promise of a session, shared by the calls made before it is there

  async function post(api, method, version, params = {}) {
    const body = new URLSearchParams({ api, method, version: String(version) });
    for (const [k, v] of Object.entries(params))
      body.set(k, JSON_FORMAT.has(api) ? JSON.stringify(v) : String(v));
    const headers = { "Content-Type": "application/x-www-form-urlencoded" };
    if (token) headers["X-SYNO-TOKEN"] = token;
    // A request left hanging (iOS suspends pages) would otherwise stall polling for good.
    const signal = AbortSignal.timeout ? AbortSignal.timeout(TIMEOUT_MS) : new AbortController().signal;
    const res = await fetch(`${base}/entry.cgi`, {
      method: "POST", headers, body: body.toString(), credentials: "same-origin", signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const reply = await res.json();
    if (!reply.success) throw new DsmError(reply.error?.code ?? 0);
    // resume and delete report per-task failures here even when success is true.
    const failed = reply.data?.failed_task?.find((t) => t.error);
    if (failed) throw new DsmError(failed.error);
    return reply.data ?? {};
  }

  /** Takes up the session this browser already has with DSM, from DSM's desktop or from our login. */
  async function resumeSession() {
    try {
      token = (await post("SYNO.API.Auth", "token", 6)).synotoken ?? null;
    } catch (err) {
      session = null;
      throw err instanceof DsmError ? new DsmError(NO_SESSION) : err;
    }
  }

  async function call(...request) {
    session ??= resumeSession();
    await session;
    return post(...request);
  }

  return {
    async login({ account, passwd, otp }) {
      const params = {
        account, passwd, session: "DownloadStation", format: "cookie", enable_syno_token: "yes",
      };
      if (otp) params.otp_code = otp;
      token = (await post("SYNO.API.Auth", "login", 6, params)).synotoken ?? null;
      session = Promise.resolve();
    },

    async logout() {
      try {
        await post("SYNO.API.Auth", "logout", 6, { session: "DownloadStation" });
      } finally {
        token = session = null;
      }
    },

    async listTasks() {
      const data = await call(TASK, "list", 2, {
        type: ["emule"], type_inverse: true, additional: ["transfer", "detail"],
      });
      return (data.task ?? []).map((t) => ({
        id: t.id,
        title: t.title,
        type: t.type,
        status: t.status,
        size: t.size ?? 0,
        downloaded: t.additional?.transfer?.size_downloaded ?? 0,
        uploaded: t.additional?.transfer?.size_uploaded ?? 0,
        speedDown: t.additional?.transfer?.speed_download ?? 0,
        speedUp: t.additional?.transfer?.speed_upload ?? 0,
        seedElapsed: t.additional?.detail?.seed_elapsed ?? 0,
        destination: t.additional?.detail?.destination ?? "",
      }));
    },

    async addUrl(url, destination) {
      await call(TASK, "create", 2, { type: "url", url: [url], destination, create_list: false });
    },

    async pause(ids) { await call(TASK, "pause", 2, { id: ids }); },
    async resume(ids) { await call(TASK, "resume", 2, { id: ids }); },
    /** Removes every finished task from the list (the files stay), like Download Station's Clear. */
    async clearFinished() {
      await call(TASK, "delete_condition", 2, { type: ["emule"], type_inverse: true, status: [FINISHED] });
    },
    async remove(ids) { await call(TASK, "delete", 2, { id: ids, force_complete: false }); },

    async listShares() {
      const data = await call("SYNO.FileStation.List", "list_share", 2);
      return (data.shares ?? []).map((s) => stripSlash(s.path));
    },

    async listDirs(path) {
      const data = await call("SYNO.FileStation.List", "list", 2, {
        folder_path: `/${stripSlash(path)}`, filetype: "dir",
      });
      return (data.files ?? []).filter((f) => f.isdir).map((f) => stripSlash(f.path));
    },

    /** Download Station's seeding limits: ratio (1.5 = 150 %) and minutes, 0 = no limit. Admin only. */
    async seedingConfig() {
      const data = await call("SYNO.DownloadStation2.Settings.BT", "get", 1);
      return { ratio: (data.seeding_ratio ?? 0) / 100, minutes: data.seeding_interval ?? 0 };
    },

    async defaultDestination() {
      const data = await call("SYNO.DownloadStation2.Settings.Location", "get", 1);
      return data.default_destination ?? "";
    },
  };
}
