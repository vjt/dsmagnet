// Which tasks a filter shows, and the orders the list can take.

import { statusKey } from "./format.js";
import { magnetName } from "./url.js";

export const FILTERS = ["all", "downloading", "seeding", "stuck", "done"];
export const SORTS = ["added", "status", "size", "speed"];

const DOWNLOADED = new Set(["seeding", "preseeding", "finished"]);

/** In error, or downloading with nothing coming in. Waiting (queued) and paused are not stuck. */
export function isStuck(task) {
  const key = statusKey(task.status);
  return key === "error" || (key === "downloading" && !(task.speedDown > 0));
}

export function matchesFilter(task, filter) {
  const key = statusKey(task.status);
  switch (filter) {
    case "downloading": return !DOWNLOADED.has(key) && !isStuck(task);
    case "seeding": return key === "seeding" || key === "preseeding";
    case "done": return key === "finished";
    case "stuck": return isStuck(task);
    default: return true;
  }
}

export function countByFilter(tasks) {
  return Object.fromEntries(FILTERS.map((f) => [f, tasks.filter((t) => matchesFilter(t, f)).length]));
}

const STATUS_RANK = {
  downloading: 0, hash_checking: 1, finishing: 1, extracting: 1, waiting: 2,
  filehosting_waiting: 2, paused: 3, error: 4, preseeding: 5, seeding: 5, finished: 6,
};

const added = (task) => Number(String(task.id).replace(/\D/g, "")) || 0;

const ORDER = {
  added: () => 0,
  status: (a, b) => (STATUS_RANK[statusKey(a.status)] ?? 7) - (STATUS_RANK[statusKey(b.status)] ?? 7),
  size: (a, b) => (b.size ?? 0) - (a.size ?? 0),
  speed: (a, b) => (b.speedDown + b.speedUp) - (a.speedDown + a.speedUp),
};

/** A sorted copy; newest first breaks ties, and an unknown order means newest first. */
export function sortTasks(tasks, by) {
  const order = Object.hasOwn(ORDER, by) ? ORDER[by] : ORDER.added;
  return [...tasks].sort((a, b) => order(a, b) || added(b) - added(a));
}

/**
 * The status to show. Download Station says "downloading" for a magnet still without metadata
 * (size 0) and for a download with nothing coming in: those read "metadata" and "stalled".
 */
export function statusLabel(task) {
  const key = statusKey(task.status);
  if (key !== "downloading" || task.speedDown > 0) return key;
  return task.size > 0 ? "stalled" : "metadata";
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

// Download Station hands titles over HTML-escaped. Decoded to plain text, shown with textContent.
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
    const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
  });
}

/**
 * The name to show. While a magnet has no metadata yet (size 0), Download Station shows the
 * magnet itself, or its raw dn with "+" for spaces: both are turned into the plain name.
 */
export function displayTitle(task) {
  let title = decodeEntities(task.title ?? "");
  if (title.startsWith("magnet:")) title = magnetName(title) ?? title;
  else if (!(task.size > 0) && !title.includes(" ")) {
    title = title.replace(/\+/g, " ");
    try { title = decodeURIComponent(title); } catch { /* not percent-encoded after all */ }
  }
  return title || task.id;
}
