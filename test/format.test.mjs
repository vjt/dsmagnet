import { test } from "node:test";
import assert from "node:assert/strict";
import { formatBytes, formatSpeed, progress, statusKey } from "../ui/lib/format.js";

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
