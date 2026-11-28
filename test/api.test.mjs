import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient, DsmError, isSessionError } from "../ui/lib/api.js";

// A fetch that records every request and answers from a queue of canned JSON replies.
function fakeFetch(...replies) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init, body: new URLSearchParams(init.body) });
    const reply = replies.shift() ?? { success: true, data: {} };
    return { ok: true, status: 200, json: async () => reply };
  };
  return { fetch, calls };
}

const ok = (data = {}) => ({ success: true, data });

test("every call is a same-origin form POST to entry.cgi", async () => {
  const { fetch, calls } = fakeFetch(ok({ task: [] }));
  await createClient({ fetch }).listTasks();
  const [{ url, init, body }] = calls;
  assert.equal(url, "/webapi/entry.cgi");
  assert.equal(init.method, "POST");
  assert.equal(init.credentials, "same-origin");
  assert.equal(init.headers["Content-Type"], "application/x-www-form-urlencoded");
  assert.equal(body.get("api"), "SYNO.DownloadStation2.Task");
  assert.equal(body.get("method"), "list");
  assert.equal(body.get("version"), "2");
});

test("login sends OTP and keeps the token", async () => {
  const { fetch, calls } = fakeFetch(ok({ sid: "s", synotoken: "tok" }), ok({ task: [] }));
  const client = createClient({ fetch });
  await client.login({ account: "me", passwd: "pw", otp: "123456" });
  const login = calls[0].body;
  assert.equal(login.get("api"), "SYNO.API.Auth");
  assert.equal(login.get("version"), "6");
  assert.equal(login.get("method"), "login");
  assert.equal(login.get("account"), "me");
  assert.equal(login.get("passwd"), "pw");
  assert.equal(login.get("otp_code"), "123456");
  assert.equal(login.get("session"), "DownloadStation");
  assert.equal(login.get("format"), "cookie");
  assert.equal(login.get("enable_syno_token"), "yes");
  assert.equal(calls[0].init.headers["X-SYNO-TOKEN"], undefined);
  await client.listTasks();
  assert.equal(calls[1].init.headers["X-SYNO-TOKEN"], "tok");
});

test("login without OTP sends no otp_code", async () => {
  const { fetch, calls } = fakeFetch(ok({ synotoken: "tok" }));
  await createClient({ fetch }).login({ account: "me", passwd: "pw" });
  assert.equal(calls[0].body.has("otp_code"), false);
});

test("logout ends the session and drops the token", async () => {
  const { fetch, calls } = fakeFetch(ok({ synotoken: "tok" }), ok(), ok({ task: [] }));
  const client = createClient({ fetch });
  await client.login({ account: "me", passwd: "pw" });
  await client.logout();
  assert.equal(calls[1].body.get("api"), "SYNO.API.Auth");
  assert.equal(calls[1].body.get("method"), "logout");
  assert.equal(calls[1].body.get("session"), "DownloadStation");
  await client.listTasks();
  assert.equal(calls[2].init.headers["X-SYNO-TOKEN"], undefined);
});

test("JSON-format params are JSON-encoded", async () => {
  const { fetch, calls } = fakeFetch(ok({ task_id: ["dbid_1"], list_id: [] }));
  await createClient({ fetch }).addUrl("magnet:?xt=urn:btih:ABC&dn=x y", "video/film");
  const raw = calls[0].init.body;
  assert.match(raw, /(^|&)url=%5B%22magnet%3A%3Fxt%3Durn%3Abtih%3AABC%26dn%3Dx(\+|%20)y%22%5D(&|$)/);
  assert.match(raw, /(^|&)destination=%22video%2Ffilm%22(&|$)/);
  assert.match(raw, /(^|&)type=%22url%22(&|$)/);
  assert.match(raw, /(^|&)create_list=false(&|$)/);
  assert.match(raw, /(^|&)method=create(&|$)/);
});

test("Auth params stay plain", async () => {
  const { fetch, calls } = fakeFetch(ok({ synotoken: "tok" }));
  await createClient({ fetch }).login({ account: "me", passwd: "pw" });
  assert.match(calls[0].init.body, /(^|&)account=me(&|$)/);
});

test("listTasks maps the measured shape", async () => {
  const { fetch, calls } = fakeFetch(ok({
    offset: 0, total: 2, task: [
      { id: "dbid_1", title: "Some Linux ISO", type: "bt", status: 2, size: 4302789559, username: "u",
        additional: {
          detail: { destination: "video/film", uri: "magnet:?xt=urn:btih:ABC", created_time: 1, seed_elapsed: 3600 },
          transfer: { size_downloaded: 1000, size_uploaded: 5, speed_download: 1572864, speed_upload: 2048 } } },
      { id: "dbid_2", title: "magnet:?xt=urn:btih:DEF", type: "bt", status: 1, size: 0, username: "u" },
    ],
  }));
  const tasks = await createClient({ fetch }).listTasks();
  assert.deepEqual(tasks, [
    { id: "dbid_1", title: "Some Linux ISO", type: "bt", status: 2, size: 4302789559,
      downloaded: 1000, uploaded: 5, speedDown: 1572864, speedUp: 2048, seedElapsed: 3600,
      destination: "video/film" },
    { id: "dbid_2", title: "magnet:?xt=urn:btih:DEF", type: "bt", status: 1, size: 0,
      downloaded: 0, uploaded: 0, speedDown: 0, speedUp: 0, seedElapsed: 0, destination: "" },
  ]);
  const body = calls[0].body;
  assert.equal(body.get("additional"), '["transfer","detail"]');
  assert.equal(body.get("type"), '["emule"]');
  assert.equal(body.get("type_inverse"), "true");
});

test("pause, resume and remove send the ids as a JSON array", async () => {
  const { fetch, calls } = fakeFetch(ok(), ok({ failed_task: [] }), ok({ failed_task: [] }));
  const client = createClient({ fetch });
  await client.pause(["dbid_1", "dbid_2"]);
  await client.resume(["dbid_1"]);
  await client.remove(["dbid_2"]);
  assert.deepEqual(calls.map((c) => c.body.get("method")), ["pause", "resume", "delete"]);
  assert.equal(calls[0].body.get("id"), '["dbid_1","dbid_2"]');
  assert.equal(calls[1].body.get("id"), '["dbid_1"]');
  assert.equal(calls[2].body.get("id"), '["dbid_2"]');
  assert.equal(calls[2].body.get("force_complete"), "false");
  assert.equal(calls[0].body.has("force_complete"), false);
});

test("a failed_task entry with a non-zero error throws even on success", async () => {
  const { fetch } = fakeFetch(ok({ failed_task: [{ id: "dbid_1", error: 0 }, { id: "dbid_2", error: 544 }] }));
  await assert.rejects(createClient({ fetch }).remove(["dbid_1", "dbid_2"]),
    (err) => err instanceof DsmError && err.code === 544);
});

test("failed_task entries with error 0 are success", async () => {
  const { fetch } = fakeFetch(ok({ failed_task: [{ id: "dbid_1", error: 0 }] }));
  await createClient({ fetch }).resume(["dbid_1"]);
});

test("success:false throws DsmError with code", async () => {
  const { fetch } = fakeFetch({ success: false, error: { code: 403 } });
  await assert.rejects(createClient({ fetch }).login({ account: "me", passwd: "pw" }),
    (err) => err instanceof DsmError && err instanceof Error && err.code === 403);
});

test("a reply that is not OK throws", async () => {
  const fetch = async () => ({ ok: false, status: 405, json: async () => { throw new Error("html"); } });
  await assert.rejects(createClient({ fetch }).listTasks(), /405/);
});

test("listShares returns share names without the leading slash", async () => {
  const { fetch, calls } = fakeFetch(ok({ offset: 0, total: 2, shares: [
    { name: "downloads", path: "/downloads", isdir: true },
    { name: "video", path: "/video", isdir: true },
  ] }));
  assert.deepEqual(await createClient({ fetch }).listShares(), ["downloads", "video"]);
  assert.equal(calls[0].body.get("api"), "SYNO.FileStation.List");
  assert.equal(calls[0].body.get("method"), "list_share");
  assert.equal(calls[0].body.get("version"), "2");
});

test("listDirs lists directories only, as destination paths", async () => {
  const { fetch, calls } = fakeFetch(ok({ offset: 0, total: 2, files: [
    { name: "film", path: "/video/film", isdir: true },
    { name: "tv", path: "/video/tv", isdir: true },
  ] }));
  assert.deepEqual(await createClient({ fetch }).listDirs("video"), ["video/film", "video/tv"]);
  const body = calls[0].body;
  assert.equal(body.get("method"), "list");
  assert.equal(body.get("folder_path"), '"/video"');
  assert.equal(body.get("filetype"), '"dir"');
});

test("defaultDestination reads Download Station's setting", async () => {
  const { fetch, calls } = fakeFetch(ok({ default_destination: "downloads" }), ok({ default_destination: "" }));
  const client = createClient({ fetch });
  assert.equal(await client.defaultDestination(), "downloads");
  assert.equal(await client.defaultDestination(), "");
  assert.equal(calls[0].body.get("api"), "SYNO.DownloadStation2.Settings.Location");
  assert.equal(calls[0].body.get("method"), "get");
  assert.equal(calls[0].body.get("version"), "1");
});

test("base is configurable", async () => {
  const { fetch, calls } = fakeFetch(ok({ task: [] }));
  await createClient({ fetch, base: "/x/webapi" }).listTasks();
  assert.equal(calls[0].url, "/x/webapi/entry.cgi");
});

test("isSessionError", () => {
  for (const c of [106, 107, 119]) assert.ok(isSessionError(new DsmError(c)), String(c));
  // 105 is "no permission" too (e.g. no File Station privilege): not a reason to log out.
  for (const c of [105, 400, 403, 544]) assert.ok(!isSessionError(new DsmError(c)), String(c));
  assert.ok(!isSessionError(new Error("network")));
});

test("the token can be read back and restored after a reload", async () => {
  const { fetch, calls } = fakeFetch(ok({ synotoken: "tok" }), ok({ task: [] }));
  const before = createClient({ fetch });
  assert.equal(before.token(), null);
  await before.login({ account: "me", passwd: "pw" });
  assert.equal(before.token(), "tok");
  const after = createClient({ fetch });
  after.useToken("tok");
  await after.listTasks();
  assert.equal(calls[1].init.headers["X-SYNO-TOKEN"], "tok");
});

test("seedingConfig reads Download Station's BT seeding limits", async () => {
  const { fetch, calls } = fakeFetch(ok({ seeding_ratio: 150, seeding_interval: 90, max_upload_rate: 0 }));
  assert.deepEqual(await createClient({ fetch }).seedingConfig(), { ratio: 1.5, minutes: 90 });
  assert.equal(calls[0].body.get("api"), "SYNO.DownloadStation2.Settings.BT");
  assert.equal(calls[0].body.get("method"), "get");
  assert.equal(calls[0].body.get("version"), "1");
});

test("every request carries an abort signal, so a hung request cannot stall polling", async () => {
  const { fetch, calls } = fakeFetch(ok({ task: [] }));
  await createClient({ fetch }).listTasks();
  assert.ok(calls[0].init.signal instanceof AbortSignal);
});

test("clearFinished removes every finished task, as Download Station's Clear does", async () => {
  const { fetch, calls } = fakeFetch(ok());
  await createClient({ fetch }).clearFinished();
  const body = calls[0].body;
  assert.equal(body.get("api"), "SYNO.DownloadStation2.Task");
  assert.equal(body.get("method"), "delete_condition");
  assert.equal(body.get("version"), "2");
  assert.equal(body.get("status"), "[5]");
  assert.equal(body.get("type"), '["emule"]');
  assert.equal(body.get("type_inverse"), "true");
});
