import { test } from "node:test";
import assert from "node:assert/strict";
import { formatBytes, formatSpeed, progress, statusKey, ratio, formatRatio, seedProgress } from "../ui/lib/format.js";

test("formatBytes", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1536), "1.5 KiB");
  assert.equal(formatBytes(4302789559), "4.0 GiB");
});

test("formatSpeed", () => {
  assert.equal(formatSpeed(0), "—");
  assert.equal(formatSpeed(1572864), "1.5 MiB/s");
});

test("progress", () => {
  assert.equal(progress(0, 0), 0);
  assert.equal(progress(50, 200), 25);
  assert.equal(progress(200, 200), 100);
  assert.equal(progress(1, 3), 33);
});

test("statusKey", () => {
  assert.equal(statusKey(1), "waiting");
  assert.equal(statusKey(2), "downloading");
  assert.equal(statusKey(3), "paused");
  assert.equal(statusKey(13), "finishing");
  assert.equal(statusKey(5), "finished");
  assert.equal(statusKey(8), "seeding");
  assert.equal(statusKey(10), "extracting");
  assert.equal(statusKey(101), "error");
  assert.equal(statusKey(117), "error");
  assert.equal(statusKey(42), "unknown");
});

test("ratio is uploaded over size, 0 without a size", () => {
  assert.equal(ratio(34, 100), 0.34);
  assert.equal(ratio(5, 0), 0);
});

test("formatRatio has two decimals", () => {
  assert.equal(formatRatio(0.3456), "0.35");
  assert.equal(formatRatio(0), "0.00");
});

test("seedProgress follows the ratio target", () => {
  assert.equal(seedProgress({ uploaded: 50, size: 100, seedElapsed: 0 }, { ratio: 1, minutes: 0 }), 50);
  assert.equal(seedProgress({ uploaded: 300, size: 100, seedElapsed: 0 }, { ratio: 1.5, minutes: 0 }), 100);
  assert.equal(seedProgress({ uploaded: 5, size: 0, seedElapsed: 0 }, { ratio: 1, minutes: 0 }), 0);
});

test("seedProgress follows the time target, and the nearer of the two", () => {
  assert.equal(seedProgress({ uploaded: 0, size: 100, seedElapsed: 2700 }, { ratio: 0, minutes: 90 }), 50);
  assert.equal(seedProgress({ uploaded: 10, size: 100, seedElapsed: 2700 }, { ratio: 1, minutes: 90 }), 50);
  assert.equal(seedProgress({ uploaded: 80, size: 100, seedElapsed: 2700 }, { ratio: 1, minutes: 90 }), 80);
});

test("seedProgress is null without a target", () => {
  assert.equal(seedProgress({ uploaded: 50, size: 100, seedElapsed: 10 }, { ratio: 0, minutes: 0 }), null);
  assert.equal(seedProgress({ uploaded: 50, size: 100, seedElapsed: 10 }, null), null);
});
