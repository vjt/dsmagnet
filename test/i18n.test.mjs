import { test } from "node:test";
import assert from "node:assert/strict";
import { t, setLang, pickLang, errorMessage, taskErrorText, filterLabel, STRINGS } from "../ui/lib/i18n.js";

test("pickLang", () => {
  assert.equal(pickLang(["it-IT", "en"]), "it");
  assert.equal(pickLang(["de-DE"]), "en");
  assert.equal(pickLang(["de-DE", "it"]), "it");
  assert.equal(pickLang(["en-GB", "it-IT"]), "en");
  assert.equal(pickLang([]), "en");
});

test("every key exists in both languages", () => {
  assert.ok(Object.keys(STRINGS.en).length > 0);
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});

test("every status key has a label", () => {
  for (const k of ["waiting", "downloading", "paused", "finishing", "finished", "hash_checking",
    "preseeding", "seeding", "filehosting_waiting", "extracting", "error", "unknown", "metadata", "stalled"])
    assert.ok(STRINGS.en[`status.${k}`], k);
});

test("t fills variables and follows the language", () => {
  setLang("en");
  assert.equal(t("status.error", { code: 117 }), "error 117");
  assert.equal(t("status.unknown", { code: 42 }), "status 42");
  setLang("it");
  assert.equal(t("status.error", { code: 117 }), "errore 117");
  setLang("en");
});

test("t returns the key when it is missing", () => {
  assert.equal(t("no.such.key"), "no.such.key");
});

test("errorMessage shows the code and, when known, a readable message", () => {
  setLang("en");
  assert.equal(errorMessage("task", 403), "Error 403: Destination folder does not exist.");
  assert.equal(errorMessage("login", 400), "Error 400: Wrong account or password.");
  assert.equal(errorMessage("task", 99999), "Error 99999");
  assert.equal(errorMessage("task", 105), "Error 105: No permission.");
});

test("taskErrorText describes Download Station's error statuses, in both languages", () => {
  setLang("en");
  assert.equal(taskErrorText(113), "Duplicate torrent file");
  assert.equal(taskErrorText(105), "No free space on the volume");
  assert.equal(taskErrorText(199), "error 199");
  setLang("it");
  assert.equal(taskErrorText(113), "Torrent duplicato");
  setLang("en");
  for (let code = 102; code <= 134; code++) assert.ok(Object.hasOwn(STRINGS.en, `taskerr.${code}`), String(code));
});

test("filterLabel shows the label alone until the counts are known", () => {
  setLang("en");
  assert.equal(filterLabel("stuck", null), "Stuck");
  assert.equal(filterLabel("stuck", { stuck: 0 }), "Stuck 0");
  setLang("it");
  assert.equal(filterLabel("done", null), "Completati");
  assert.equal(filterLabel("done", { done: 12 }), "Completati 12");
  setLang("en");
});
