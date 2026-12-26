import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const ui = new URL("../ui/", import.meta.url);

test("the offline shell holds every module of the app", () => {
  const source = readFileSync(new URL("sw.js", ui), "utf8");
  const shell = JSON.parse(source.match(/const SHELL = (\[[^\]]*\])/)[1].replace(/,\s*\]/, "]"));
  const modules = readdirSync(new URL("lib/", ui)).map((name) => `lib/${name}`);
  assert.deepEqual(modules.filter((name) => !shell.includes(name)), []);
});
