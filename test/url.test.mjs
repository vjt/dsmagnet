import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanInput, isDownloadUrl, magnetName } from "../ui/lib/url.js";

test("accepts magnet and http(s) after cleaning", () => {
  assert.equal(isDownloadUrl(cleanInput("  magnet:?xt=urn:btih:ABC\n")), true);
  assert.equal(isDownloadUrl(cleanInput("MAGNET:?xt=urn:btih:ABC")), true);
  assert.equal(isDownloadUrl("https://example.org/a.torrent"), true);
  assert.equal(isDownloadUrl("http://example.org/a.torrent"), true);
});

test("cleanInput lowercases only the scheme", () => {
  assert.equal(cleanInput("  MAGNET:?xt=urn:btih:ABC&dn=Foo  "), "magnet:?xt=urn:btih:ABC&dn=Foo");
  assert.equal(cleanInput("HTTPS://Example.org/A"), "https://Example.org/A");
});

test("rejects everything else", () => {
  for (const s of ["", "ftp://x", "see magnet:?xt=urn:btih:ABC", "magnet:", "magnet:?", "javascript:alert(1)", "https://"])
    assert.equal(isDownloadUrl(cleanInput(s)), false, s);
});

test("magnetName decodes dn", () => {
  assert.equal(magnetName("magnet:?xt=urn:btih:ABC&dn=Ubuntu+26.04%20ISO"), "Ubuntu 26.04 ISO");
  assert.equal(magnetName("magnet:?xt=urn:btih:ABC"), null);
  assert.equal(magnetName("https://example.org/a.torrent"), null);
});

test("cleanInput keeps only the link when text follows it", () => {
  assert.equal(cleanInput("magnet:?xt=urn:btih:ABC (1.2 GB)"), "magnet:?xt=urn:btih:ABC");
  assert.equal(cleanInput("  MAGNET:?xt=urn:btih:ABC\nmore text\n"), "magnet:?xt=urn:btih:ABC");
  assert.equal(cleanInput("https://example.org/a.torrent\tx"), "https://example.org/a.torrent");
  assert.equal(isDownloadUrl(cleanInput("see magnet:?xt=urn:btih:ABC")), false);
});
