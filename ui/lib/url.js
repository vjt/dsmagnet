// What the user pastes: a magnet link or an http(s) URL, nothing else.

const SCHEME = /^([a-z][a-z0-9+.-]*):/i;

/** The first word only (text after the link is dropped), with the scheme lowercased (iOS may capitalise it). */
export function cleanInput(text) {
  const s = String(text ?? "").trim().split(/\s/, 1)[0];
  return s.replace(SCHEME, (m) => m.toLowerCase());
}

/** True for a value Download Station can take as a URL task. */
export function isDownloadUrl(text) {
  return /^magnet:\?.+/.test(text) || /^https?:\/\/[^\s/]+/.test(text);
}

/** The display name (dn) of a magnet link, or null. */
export function magnetName(url) {
  if (!url.startsWith("magnet:?")) return null;
  return new URLSearchParams(url.slice("magnet:?".length)).get("dn");
}
