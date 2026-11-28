// The screen: login, add a magnet or URL, pick a folder, watch and manage the tasks.

import { createClient, DsmError, isSessionError } from "./lib/api.js";
import { cleanInput, isDownloadUrl, magnetName } from "./lib/url.js";
import { formatBytes, formatSpeed, progress, statusKey } from "./lib/format.js";
import { t, setLang, pickLang, errorMessage } from "./lib/i18n.js";
import { createPoller } from "./lib/poller.js";

const TOKEN_KEY = "dsmagnet.token";
const FOLDER_KEY = "dsmagnet.folder";

const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, onClick) {
  const b = el("button", "", text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function setMsg(node, text = "", kind = "") {
  node.textContent = text;
  node.className = kind ? `msg ${kind}` : "msg";
}

// localStorage can throw (private browsing, storage off): the app still works without it.
const store = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch { /* nothing to keep */ }
  },
};

const lang = pickLang(navigator.languages?.length ? navigator.languages : [navigator.language || "en"]);
setLang(lang);
document.documentElement.lang = lang;
for (const node of document.querySelectorAll("[data-t]")) node.textContent = t(node.dataset.t);

const api = createClient({ fetch: (...args) => fetch(...args) });

let loggedIn = false;
let folder = null;
let adding = false;

/** Shows the error where it belongs; a lost session goes back to the login screen. */
function handleError(err, context, node) {
  if (isSessionError(err)) {
    showLogin(t("session_expired"));
    return;
  }
  setMsg(node, err instanceof DsmError ? errorMessage(context, err.code) : t("network_error"), "error");
}

// ---- views

function showLogin(message = "") {
  loggedIn = false;
  poller.stop();
  api.useToken(null);
  store.set(TOKEN_KEY, null);
  rows.clear();
  $("tasks").replaceChildren();
  $("picker").hidden = true;
  $("app-view").hidden = true;
  $("login-view").hidden = false;
  $("login-form").passwd.value = "";
  setMsg($("login-msg"), message, message ? "error" : "");
}

async function showApp() {
  loggedIn = true;
  $("login-view").hidden = true;
  $("app-view").hidden = false;
  $("paste").hidden = !(window.isSecureContext && navigator.clipboard?.readText);
  setMsg($("list-msg"));
  if (document.visibilityState === "visible") poller.start();
  await initFolder();
}

// ---- login

$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector("button[type=submit]");
  submit.disabled = true;
  setMsg($("login-msg"));
  try {
    await api.login({
      account: form.account.value.trim(),
      passwd: form.passwd.value,
      otp: form.otp.value.trim() || undefined,
    });
    store.set(TOKEN_KEY, api.token());
    form.passwd.value = "";
    form.otp.value = "";
    $("otp-row").hidden = true;
    await showApp();
  } catch (err) {
    if (err instanceof DsmError && err.code === 403) {
      $("otp-row").hidden = false;
      form.otp.focus();
      setMsg($("login-msg"), t("otp_needed"), "error");
    } else {
      setMsg($("login-msg"), err instanceof DsmError ? errorMessage("login", err.code) : t("network_error"), "error");
    }
  } finally {
    submit.disabled = false;
  }
});

$("logout").addEventListener("click", async () => {
  loggedIn = false;
  poller.stop();
  try { await api.logout(); } catch { /* the session may be gone already */ }
  showLogin();
});

// ---- add

function updateAdd() {
  $("add").disabled = adding || !folder || !isDownloadUrl(cleanInput($("url").value));
}

function onInput() {
  const value = cleanInput($("url").value);
  if (!value) setMsg($("add-msg"));
  else if (!isDownloadUrl(value)) setMsg($("add-msg"), t("not_url"), "error");
  else setMsg($("add-msg"));
  updateAdd();
}

$("url").addEventListener("input", onInput);

$("paste").addEventListener("click", async () => {
  try {
    $("url").value = cleanInput(await navigator.clipboard.readText());
    onInput();
  } catch { /* the user said no to the paste prompt */ }
});

$("add-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const url = cleanInput($("url").value);
  if (adding || !folder || !isDownloadUrl(url)) return;
  adding = true;
  updateAdd();
  try {
    await api.addUrl(url, folder);
    $("url").value = "";
    setMsg($("add-msg"), t("added"), "ok");
    refreshNow();
  } catch (err) {
    handleError(err, "task", $("add-msg"));
  } finally {
    adding = false;
    updateAdd();
  }
});

// ---- folder

function setFolder(path, remember) {
  folder = path || null;
  $("folder").textContent = folder ?? t("choose");
  if (remember && folder) store.set(FOLDER_KEY, folder);
  updateAdd();
}

async function initFolder() {
  let path = store.get(FOLDER_KEY);
  try {
    if (!path) path = await api.defaultDestination();
    if (!path) path = (await api.listShares())[0];
  } catch (err) {
    handleError(err, "task", $("add-msg"));
  }
  setFolder(path, false);
}

let pickerPath = "";

async function openPicker(path) {
  pickerPath = path;
  $("picker").hidden = false;
  $("picker-use").disabled = !path;
  const crumbs = $("crumbs");
  crumbs.replaceChildren(button(t("shares"), () => openPicker("")));
  const parts = path ? path.split("/") : [];
  parts.forEach((part, i) => {
    crumbs.append("›", button(part, () => openPicker(parts.slice(0, i + 1).join("/"))));
  });
  const list = $("dirs");
  list.replaceChildren();
  try {
    const dirs = path ? await api.listDirs(path) : await api.listShares();
    if (pickerPath !== path) return; // the user moved on while this was loading
    for (const dir of dirs) {
      const item = el("li");
      item.append(button(dir.split("/").pop(), () => openPicker(dir)));
      list.append(item);
    }
  } catch (err) {
    handleError(err, "task", $("add-msg"));
  }
}

$("folder").addEventListener("click", () => openPicker(folder ?? ""));
$("picker-cancel").addEventListener("click", () => { $("picker").hidden = true; });
$("picker-use").addEventListener("click", () => {
  setFolder(pickerPath, true);
  $("picker").hidden = true;
});

// ---- task list

const PAUSABLE = new Set(["waiting", "downloading", "hash_checking", "preseeding", "seeding", "filehosting_waiting"]);
const RESUMABLE = new Set(["paused", "finished", "error"]);
const rows = new Map();

function displayTitle(task) {
  if (task.title?.startsWith("magnet:")) return magnetName(task.title) ?? task.title;
  return task.title || task.id;
}

function makeRow() {
  const row = {
    li: el("li", "task"),
    title: el("div", "title"),
    state: el("span"),
    nums: el("span"),
    bar: el("progress"),
    id: null,
    action: null,
  };
  row.bar.max = 100;
  row.toggle = button("", () => act(row, row.action));
  row.del = button(t("delete"), () => {
    if (confirm(t("confirm_delete", { title: row.title.textContent }))) act(row, "remove");
  });
  const text = el("div", "text");
  text.append(row.state, row.nums);
  const actions = el("div", "actions");
  actions.append(row.toggle, row.del);
  const info = el("div", "info");
  info.append(text, actions);
  row.li.append(row.title, row.bar, info);
  return row;
}

function updateRow(row, task) {
  const key = statusKey(task.status);
  const pct = progress(task.downloaded, task.size);
  row.id = task.id;
  row.title.textContent = displayTitle(task);
  row.state.textContent = t(`status.${key}`, { code: task.status });
  row.state.className = key === "error" ? "error" : "";
  row.bar.value = pct;
  const nums = [];
  if (task.size > 0) nums.push(`${pct}%`, formatBytes(task.size));
  if (key === "downloading") nums.push(formatSpeed(task.speedDown));
  row.nums.textContent = nums.length ? ` · ${nums.join(" · ")}` : "";
  row.action = PAUSABLE.has(key) ? "pause" : RESUMABLE.has(key) ? "resume" : null;
  row.toggle.hidden = !row.action;
  row.toggle.textContent = row.action ? t(row.action) : "";
}

const idNumber = (id) => Number(String(id).replace(/\D/g, "")) || 0;

/** Updates the rows in place, newest first, so a tap is never lost to a redraw. */
function renderTasks(tasks) {
  const list = $("tasks");
  const sorted = [...tasks].sort((a, b) => idNumber(b.id) - idNumber(a.id));
  const seen = new Set();
  sorted.forEach((task, i) => {
    seen.add(task.id);
    let row = rows.get(task.id);
    if (!row) {
      row = makeRow();
      rows.set(task.id, row);
    }
    updateRow(row, task);
    if (list.children[i] !== row.li) list.insertBefore(row.li, list.children[i] ?? null);
  });
  for (const [id, row] of rows) {
    if (!seen.has(id)) {
      row.li.remove();
      rows.delete(id);
    }
  }
  $("empty").hidden = tasks.length > 0;
}

async function refresh() {
  if (!loggedIn) return;
  try {
    const tasks = await api.listTasks();
    if (!loggedIn) return;
    renderTasks(tasks);
    setMsg($("list-msg"));
  } catch (err) {
    if (loggedIn) handleError(err, "task", $("list-msg"));
  }
}

const poller = createPoller({ run: refresh, intervalMs: 3000 });

/** A refresh right away, through the poller so two list requests never overlap. */
function refreshNow() {
  if (!loggedIn) return;
  poller.stop();
  if (document.visibilityState === "visible") poller.start();
}

async function act(row, action) {
  if (!action || !row.id) return;
  row.toggle.disabled = row.del.disabled = true;
  try {
    await api[action]([row.id]);
    refreshNow();
  } catch (err) {
    handleError(err, "task", $("list-msg"));
  } finally {
    row.toggle.disabled = row.del.disabled = false;
  }
}

document.addEventListener("visibilitychange", () => {
  if (!loggedIn) return;
  if (document.visibilityState === "visible") poller.start();
  else poller.stop();
});

// ---- offline shell: only where the browser allows a service worker (HTTPS).

if (window.isSecureContext && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* the app works without it */ });
}

// ---- start: a token saved by an earlier login is tried; the first call tells if it still works.

const saved = store.get(TOKEN_KEY);
if (saved) {
  api.useToken(saved);
  showApp();
} else {
  showLogin();
}
