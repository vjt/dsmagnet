// The screen: login, add a magnet or URL, pick a folder, watch and manage the tasks.

import { createClient, DsmError, isSessionError } from "./lib/api.js";
import { cleanInput, isDownloadUrl } from "./lib/url.js";
import { formatBytes, formatSpeed, formatRatio, progress, ratio, seedProgress, statusKey } from "./lib/format.js";
import { t, setLang, pickLang, errorMessage, taskErrorText, filterLabel } from "./lib/i18n.js";
import { createPoller } from "./lib/poller.js";
import { FILTERS, SORTS, countByFilter, displayTitle, matchesFilter, sortTasks, statusLabel } from "./lib/tasks.js";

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
let session = 0; // bumped on every login and logout: a late reply from an older session is ignored
let folder = null;
let adding = false;
let seedConfig = null;
let listMsgFromRefresh = false; // a refresh may clear only the message a refresh wrote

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
  session++;
  poller.stop();
  api.useToken(null);
  store.set(TOKEN_KEY, null);
  renderTasks(null);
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
  renderTasks(null);
  // Admin only in Download Station: other users simply see no seeding progress.
  api.seedingConfig().then((config) => { seedConfig = config; }, () => { seedConfig = null; });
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
    session++;
    form.passwd.value = "";
    form.otp.value = "";
    await showApp();
  } catch (err) {
    if (err instanceof DsmError && err.code === 403) {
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
let finishedCount = 0;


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
  row.del = button("", () => {
    const question = row.done ? "confirm_remove" : "confirm_delete";
    if (confirm(t(question, { title: row.title.textContent }))) act(row, "remove");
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

// Colour group of each status (app.css).
const TONE = {
  downloading: "downloading", seeding: "seeding", preseeding: "seeding", finished: "finished",
  paused: "paused", error: "error", hash_checking: "busy", finishing: "busy", extracting: "busy",
  metadata: "stuck", stalled: "stuck",
};

function updateRow(row, task) {
  const key = statusKey(task.status);
  const pct = progress(task.downloaded, task.size);
  const seeding = key === "seeding";
  const done = seeding || key === "finished";
  const seedPct = seeding ? seedProgress(task, seedConfig) : null;
  row.id = task.id;
  const label = statusLabel(task);
  row.li.dataset.tone = TONE[label] ?? "waiting";
  row.title.textContent = displayTitle(task);
  row.done = done; // downloaded: removing the task leaves the files where they are
  row.state.textContent = seedPct !== null ? t("status.seeding_pct", { pct: seedPct })
    : label === "error" ? taskErrorText(task.status)
    : t(`status.${label}`, { code: task.status });
  row.bar.value = seedPct ?? pct;
  const nums = [];
  if (task.type === "bt" && done) {
    nums.push(t("ratio", { ratio: formatRatio(ratio(task.uploaded, task.size)) }));
  }
  if (task.size > 0) nums.push(done ? formatBytes(task.size) : `${pct}% · ${formatBytes(task.size)}`);
  if (label === "downloading" || task.speedDown > 0) nums.push(`↓ ${formatSpeed(task.speedDown)}`);
  if (label === "downloading" || seeding || task.speedUp > 0) nums.push(`↑ ${formatSpeed(task.speedUp)}`);
  // Non-breaking inside each item: a line may wrap between "· 4.0 GiB" and "· ↓ 4.1 MiB/s", never within.
  row.nums.textContent = nums.map((n) => ` · ${n.replaceAll(" ", "\u00a0")}`).join("");
  row.action = PAUSABLE.has(key) ? "pause" : RESUMABLE.has(key) ? "resume" : null;
  row.toggle.hidden = !row.action;
  row.toggle.textContent = row.action ? t(row.action) : "";
  row.del.textContent = t(done ? "remove" : "delete");
}

const FILTER_KEY = "dsmagnet.filter";
const SORT_KEY = "dsmagnet.sort";
let filter = FILTERS.includes(store.get(FILTER_KEY)) ? store.get(FILTER_KEY) : "all";
let sortBy = SORTS.includes(store.get(SORT_KEY)) ? store.get(SORT_KEY) : "added";
let lastTasks = null; // null until the first list of the session arrives

const chips = new Map(
  FILTERS.map((name) => [name, button("", () => {
    filter = name;
    store.set(FILTER_KEY, name);
    renderTasks(lastTasks);
  })]),
);
$("filters").replaceChildren(...chips.values());

for (const name of SORTS) $("sort").append(new Option(t(`sort.${name}`), name));
$("sort").value = sortBy;
$("sort").addEventListener("change", () => {
  sortBy = $("sort").value;
  store.set(SORT_KEY, sortBy);
  renderTasks(lastTasks);
});

/**
 * Updates the rows in place (filtered, sorted), so a tap is never lost to a redraw.
 * `tasks` is null while the list is loading: bare filter labels, the spinner, no rows.
 */
function renderTasks(tasks) {
  lastTasks = tasks;
  const counts = tasks && countByFilter(tasks);
  for (const [name, chip] of chips) {
    chip.textContent = filterLabel(name, counts);
    chip.classList.toggle("active", name === filter);
  }
  finishedCount = counts?.done ?? 0;
  $("clear-done").hidden = finishedCount === 0;
  $("clear-done").textContent = t("clear_done", { n: finishedCount });

  const list = $("tasks");
  const shown = sortTasks((tasks ?? []).filter((task) => matchesFilter(task, filter)), sortBy);
  const seen = new Set();
  shown.forEach((task, i) => {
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
  $("loading").hidden = tasks !== null;
  $("empty").hidden = tasks === null || shown.length > 0;
}

async function refresh() {
  if (!loggedIn) return;
  const mine = session;
  try {
    const tasks = await api.listTasks();
    if (mine !== session) return;
    renderTasks(tasks);
    if (listMsgFromRefresh) setMsg($("list-msg"));
    listMsgFromRefresh = false;
  } catch (err) {
    if (mine !== session) return;
    handleError(err, "task", $("list-msg"));
    $("loading").hidden = true; // the message says why there is no list
    listMsgFromRefresh = true;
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
  const mine = session;
  row.toggle.disabled = row.del.disabled = true;
  setMsg($("list-msg"));
  try {
    await api[action]([row.id]);
    refreshNow();
  } catch (err) {
    if (mine !== session) return;
    handleError(err, "task", $("list-msg"));
    listMsgFromRefresh = false; // stays until the next action: the poll must not wipe it
  } finally {
    row.toggle.disabled = row.del.disabled = false;
  }
}

$("clear-done").addEventListener("click", async () => {
  if (!finishedCount || !confirm(t("confirm_clear", { n: finishedCount }))) return;
  const mine = session;
  const clear = $("clear-done");
  clear.disabled = true;
  setMsg($("list-msg"));
  try {
    await api.clearFinished();
    refreshNow();
  } catch (err) {
    if (mine !== session) return;
    handleError(err, "task", $("list-msg"));
    listMsgFromRefresh = false;
  } finally {
    clear.disabled = false;
  }
});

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
