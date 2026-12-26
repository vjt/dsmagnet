// Dev only: runs ui/ in a private context of a Chrome with remote debugging (CDP=http://127.0.0.1:9222),
// against a slow fake DSM answered from here, and prints what the screen shows at each step.
// usage: node --experimental-websocket tools/browser-check.mjs [directory for screenshots]   (Node 22+: without the flag)
import { readFileSync, writeFileSync } from "node:fs";

const UI = new URL("../ui/", import.meta.url), ORIGIN = "http://dsmagnet.test/", OUT = process.argv[2];
const { webSocketDebuggerUrl } = await (await fetch(`${process.env.CDP ?? "http://127.0.0.1:9222"}/json/version`)).json();
const ws = new WebSocket(webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let lastId = 0;
const waiting = new Map(), listeners = new Set();
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data);
  if (!msg.id) { listeners.forEach((listen) => listen(msg)); return; }
  const { resolve, reject } = waiting.get(msg.id);
  waiting.delete(msg.id);
  if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  waiting.set(++lastId, { resolve, reject });
  ws.send(JSON.stringify({ id: lastId, method, params, sessionId }));
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const task = (id, title, status, size, downloaded, down = 0, up = 0) => ({
  id: `dbid_${id}`, title, type: "bt", status, size,
  additional: { transfer: { size_downloaded: downloaded, size_uploaded: 1e8, speed_download: down, speed_upload: up }, detail: {} },
});
const TASKS = [task(1, "Big Buck Bunny", 2, 7e8, 3e8, 4e6, 1e5), task(2, "Sintel", 8, 9e8, 9e8, 0, 2e5),
  task(3, "Debian 13", 5, 6e8, 6e8), task(4, "Tears of Steel", 2, 5e8, 1e8)];
const TYPES = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", png: "image/png" };
const ok = (data = {}) => ({ success: true, data });
const error = (code) => ({ success: false, error: { code } });

// dsm: { session, down, ms, tasks }, changed by the steps while the page runs.
function answer(dsm, form) {
  const api = form.get("api"), method = form.get("method");
  if (dsm.down) return null;
  if (api === "SYNO.API.Auth") {
    if (method === "token") return dsm.session ? ok({ synotoken: "t" }) : error(400);
    dsm.session = method === "login";
    return ok({ synotoken: "t" });
  }
  if (!dsm.session) return error(119);
  if (api === "SYNO.DownloadStation2.Task" && method === "list") return ok({ task: dsm.tasks });
  return ok({ default_destination: "downloads" });
}

async function scenario(name, dsm, steps) {
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId, newWindow: true });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  const lines = [], errors = [], asked = [];
  const listen = async (msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description);
    if (msg.method !== "Fetch.requestPaused") return;
    const { requestId, request } = msg.params, path = new URL(request.url).pathname.slice(1) || "index.html";
    let type = TYPES[path.split(".").pop()], body;
    if (path.startsWith("webapi/")) {
      const form = new URLSearchParams(request.postData);
      asked.push(form.get("method"));
      await sleep(dsm.ms);
      const reply = answer(dsm, form);
      if (!reply) { page("Fetch.failRequest", { requestId, errorReason: "ConnectionFailed" }).catch(() => {}); return; }
      [type, body] = [TYPES.json, Buffer.from(JSON.stringify(reply))];
    } else {
      try { body = readFileSync(new URL(path, UI)); } catch { body = null; }
    }
    page("Fetch.fulfillRequest", { requestId, responseCode: body ? 200 : 404,
      responseHeaders: [{ name: "Content-Type", value: type ?? "text/plain" }], body: (body ?? Buffer.from("")).toString("base64") }).catch(() => {});
  };
  listeners.add(listen);
  try {
    await page("Page.enable");
    await page("Runtime.enable");
    await page("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    await page("Emulation.setDeviceMetricsOverride", { width: 393, height: 700, deviceScaleFactor: 2, mobile: true });
    await page("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
    await page("Emulation.setFocusEmulationEnabled", { enabled: true });
    await page("Page.navigate", { url: ORIGIN });
    const run = async (expression) => (await page("Runtime.evaluate", { expression, returnByValue: true })).result.value;
    const state = async (label) => {
      const seen = await run(`(() => {
        const text = (id) => { const e = document.getElementById(id); return e.offsetParent ? e.textContent : undefined; };
        const shown = !document.getElementById("app-view").hidden;
        return shown ? { chips: [...document.querySelectorAll("#filters button")].map((b) => b.textContent).join("|"),
          rows: document.querySelectorAll("#tasks li").length, loading: text("loading"), empty: text("empty"),
          folder: text("folder"), msg: text("list-msg") } : { login: true, msg: text("login-msg") };
      })()`);
      lines.push(`  ${label}: ${JSON.stringify(seen)}`);
      if (OUT) {
        const { data } = await page("Page.captureScreenshot", { format: "png" });
        writeFileSync(`${OUT}/${name}-${label}.png`.replaceAll(" ", "-"), Buffer.from(data, "base64"));
      }
    };
    const click = (id) => run(`document.getElementById("${id}").click()`);
    const login = () => run(`(() => { const f = document.getElementById("login-form"); f.account.value = f.passwd.value = "x"; f.requestSubmit(); })()`);
    const reload = () => page("Page.reload");
    await steps({ state, click, login, reload, dsm });
  } finally {
    console.log(`${name}\n${lines.join("\n")}\n  calls: ${asked.slice(0, 9).join(" ")}\n  page errors: ${errors.length ? errors.join("; ") : "none"}`);
    listeners.delete(listen);
    await send("Target.closeTarget", { targetId }).catch(() => {});
    await send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
  }
}

await Promise.all([
  scenario("logged in to DSM", { session: true, ms: 1500, tasks: TASKS }, async ({ state, click, reload, dsm }) => {
    await sleep(2300); await state("loading");
    await sleep(2000); await state("loaded");
    dsm.ms = 100;
    await click("logout"); await sleep(800); await state("logged out");
    await reload(); await sleep(1200); await state("reloaded");
  }),
  scenario("not logged in", { session: false, ms: 400, tasks: [] }, async ({ state, login, reload }) => {
    await sleep(600); await state("asking");
    await sleep(800); await state("login page");
    await login(); await sleep(1500); await state("logged in");
    await reload(); await sleep(1800); await state("reloaded");
  }),
  scenario("session ends", { session: true, ms: 100, tasks: TASKS }, async ({ state, dsm }) => {
    await sleep(1200); await state("loaded");
    dsm.session = false; await sleep(3600); await state("expired");
  }),
  scenario("DSM away at first", { session: true, down: true, ms: 100, tasks: TASKS }, async ({ state, dsm }) => {
    await sleep(1200); await state("away");
    dsm.down = false; await sleep(3600); await state("back");
  }),
]);
ws.close();
