import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesFilter, isStuck, sortTasks, countByFilter, statusLabel, displayTitle, FILTERS, SORTS } from "../ui/lib/tasks.js";

const task = (id, status, extra = {}) => ({
  id: `dbid_${id}`, title: `t${id}`, type: "bt", status, size: 0, downloaded: 0, uploaded: 0,
  speedDown: 0, speedUp: 0, seedElapsed: 0, destination: "", ...extra,
});

test("filters and sorts are the ones the screen offers", () => {
  assert.deepEqual(FILTERS, ["all", "downloading", "seeding", "stuck", "done"]);
  assert.deepEqual(SORTS, ["added", "status", "size", "speed"]);
});

test("downloading is everything not downloaded yet and not stuck", () => {
  for (const s of [1, 3, 6]) assert.ok(matchesFilter(task(1, s), "downloading"), String(s));
  assert.ok(matchesFilter(task(1, 2, { speedDown: 10 }), "downloading"));
  for (const s of [5, 7, 8]) assert.ok(!matchesFilter(task(1, s), "downloading"), String(s));
  assert.ok(!matchesFilter(task(1, 2), "downloading"), "stalled is stuck, not downloading");
  assert.ok(!matchesFilter(task(1, 117), "downloading"), "an error is stuck, not downloading");
});

test("statusLabel tells stalled and metadata-less downloads apart from real ones", () => {
  assert.equal(statusLabel(task(1, 2, { size: 100, speedDown: 10 })), "downloading");
  assert.equal(statusLabel(task(1, 2, { size: 0 })), "metadata");
  assert.equal(statusLabel(task(1, 2, { size: 100 })), "stalled");
  assert.equal(statusLabel(task(1, 8)), "seeding");
  assert.equal(statusLabel(task(1, 117)), "error");
});

test("seeding and done", () => {
  assert.ok(matchesFilter(task(1, 8), "seeding"));
  assert.ok(matchesFilter(task(1, 7), "seeding"));
  assert.ok(!matchesFilter(task(1, 5), "seeding"));
  assert.ok(matchesFilter(task(1, 5), "done"));
  assert.ok(!matchesFilter(task(1, 8), "done"));
  assert.ok(matchesFilter(task(1, 8), "all"));
});

test("stuck is an error, or downloading at zero speed", () => {
  assert.ok(isStuck(task(1, 117)));
  assert.ok(isStuck(task(1, 2, { speedDown: 0 })));
  assert.ok(!isStuck(task(1, 2, { speedDown: 10 })));
  assert.ok(!isStuck(task(1, 1)), "waiting is queued, not stuck");
  assert.ok(!isStuck(task(1, 3)), "paused on purpose");
  assert.ok(!isStuck(task(1, 8)));
  assert.equal(matchesFilter(task(1, 117), "stuck"), true);
});

test("countByFilter counts every filter", () => {
  const tasks = [task(1, 2, { speedDown: 5 }), task(2, 2), task(3, 8), task(4, 5), task(5, 117)];
  assert.deepEqual(countByFilter(tasks), { all: 5, downloading: 1, seeding: 1, stuck: 2, done: 1 });
});

test("sort by added: newest first, by the number in the id", () => {
  const sorted = sortTasks([task(9, 2), task(10, 2), task(2, 2)], "added");
  assert.deepEqual(sorted.map((t) => t.id), ["dbid_10", "dbid_9", "dbid_2"]);
});

test("sort by size and speed: biggest first, newest breaks ties", () => {
  const tasks = [task(1, 2, { size: 5, speedDown: 1 }), task(2, 2, { size: 9, speedUp: 3 }), task(3, 2, { size: 5, speedDown: 2 })];
  assert.deepEqual(sortTasks(tasks, "size").map((t) => t.id), ["dbid_2", "dbid_3", "dbid_1"]);
  assert.deepEqual(sortTasks(tasks, "speed").map((t) => t.id), ["dbid_2", "dbid_3", "dbid_1"]);
});

test("sort by status: active first, done last", () => {
  const tasks = [task(1, 5), task(2, 8), task(3, 117), task(4, 3), task(5, 1), task(6, 2)];
  assert.deepEqual(sortTasks(tasks, "status").map((t) => t.status), [2, 1, 3, 117, 8, 5]);
});

test("sortTasks does not change its input and falls back to added", () => {
  const tasks = [task(1, 2), task(2, 2)];
  const sorted = sortTasks(tasks, "nonsense");
  assert.deepEqual(tasks.map((t) => t.id), ["dbid_1", "dbid_2"]);
  assert.deepEqual(sorted.map((t) => t.id), ["dbid_2", "dbid_1"]);
});

test("displayTitle decodes HTML entities Download Station leaves in titles", () => {
  assert.equal(displayTitle(task(1, 8, { title: "Marvel&#039;s Avengers &amp; Co &quot;x&quot; &#x41;" })), "Marvel's Avengers & Co \"x\" A");
});

test("displayTitle turns the raw dn of a magnet still without metadata into words", () => {
  assert.equal(displayTitle(task(1, 2, { size: 0, title: "Marvel&#039;s+Avengers+(CUSA14026)+PS4" })), "Marvel's Avengers (CUSA14026) PS4");
  assert.equal(displayTitle(task(1, 2, { size: 0, title: "Some%20Name+Here" })), "Some Name Here");
  assert.equal(displayTitle(task(1, 8, { size: 5, title: "C++.Primer" })), "C++.Primer", "a real name keeps its plus signs");
});

test("displayTitle uses the magnet's dn while the title is the magnet itself, else the id", () => {
  assert.equal(displayTitle(task(1, 2, { title: "magnet:?xt=urn:btih:ABC&dn=Big+Buck+Bunny" })), "Big Buck Bunny");
  assert.equal(displayTitle(task(1, 2, { title: "" })), "dbid_1");
});
