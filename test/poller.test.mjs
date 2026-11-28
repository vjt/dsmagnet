import { test } from "node:test";
import assert from "node:assert/strict";
import { createPoller } from "../ui/lib/poller.js";

// Timers fired by hand.
function fakeTimers() {
  let next = 1;
  const pending = new Map();
  return {
    setTimeout: (fn, ms) => { const id = next++; pending.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => { pending.delete(id); },
    get count() { return pending.size; },
    fireAll() { const due = [...pending.values()]; pending.clear(); for (const { fn } of due) fn(); },
  };
}

// A run that stays in flight until settle() is called.
function manualRun() {
  const r = { calls: 0, settle: null, fail: false };
  r.run = () => {
    r.calls++;
    return new Promise((resolve, reject) => { r.settle = () => (r.fail ? reject(new Error("x")) : resolve()); });
  };
  return r;
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test("start runs at once, then every interval after the previous run settles", async () => {
  const timers = fakeTimers();
  const r = manualRun();
  const p = createPoller({ run: r.run, intervalMs: 3000, ...timers });
  p.start();
  assert.equal(r.calls, 1);
  assert.equal(timers.count, 0, "nothing scheduled while the run is in flight");
  r.settle(); await flush();
  assert.equal(timers.count, 1);
  timers.fireAll();
  assert.equal(r.calls, 2);
  p.stop();
});

test("poller never overlaps runs", async () => {
  const timers = fakeTimers();
  const r = manualRun();
  const p = createPoller({ run: r.run, ...timers });
  p.start();
  timers.fireAll(); timers.fireAll();
  p.stop(); p.start();
  assert.equal(r.calls, 1, "a restart while a run is in flight waits for it");
  r.settle(); await flush();
  assert.equal(timers.count, 1, "one next run, not two");
  timers.fireAll();
  assert.equal(r.calls, 2);
  p.stop();
});

test("start while running is a no-op", async () => {
  const timers = fakeTimers();
  const r = manualRun();
  const p = createPoller({ run: r.run, ...timers });
  p.start(); p.start();
  assert.equal(r.calls, 1);
  r.settle(); await flush();
  p.start();
  assert.equal(r.calls, 1);
  assert.equal(timers.count, 1);
  p.stop();
});

test("poller stop cancels the next run", async () => {
  const timers = fakeTimers();
  const r = manualRun();
  const p = createPoller({ run: r.run, ...timers });
  p.start();
  r.settle(); await flush();
  p.stop();
  assert.equal(timers.count, 0);
  timers.fireAll();
  assert.equal(r.calls, 1);
});

test("stop while a run is in flight schedules nothing after it", async () => {
  const timers = fakeTimers();
  const r = manualRun();
  const p = createPoller({ run: r.run, ...timers });
  p.start();
  p.stop();
  r.settle(); await flush();
  assert.equal(timers.count, 0);
});

test("a failing run does not stop polling", async () => {
  const timers = fakeTimers();
  const r = manualRun();
  r.fail = true;
  const p = createPoller({ run: r.run, ...timers });
  p.start();
  r.settle(); await flush();
  assert.equal(timers.count, 1);
  p.stop();
});
