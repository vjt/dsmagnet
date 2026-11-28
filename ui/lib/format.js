// Numbers for humans, and Download Station's task status codes.

const UNITS = ["B", "KiB", "MiB", "GiB", "TiB"];

export function formatBytes(n) {
  let i = 0;
  while (n >= 1024 && i < UNITS.length - 1) { n /= 1024; i++; }
  return i === 0 ? `${n} B` : `${n.toFixed(1)} ${UNITS[i]}`;
}

export function formatSpeed(bytesPerSec) {
  return bytesPerSec > 0 ? `${formatBytes(bytesPerSec)}/s` : "—";
}

/** Percent done, 0–100, rounded down so an unfinished task never shows 100. */
export function progress(downloaded, size) {
  if (!(size > 0)) return 0;
  return Math.min(100, Math.max(0, Math.floor((downloaded / size) * 100)));
}

// Measured from Download Station 4.1's own UI (SYNO.DownloadStation2.Task status).
const STATUS = {
  1: "waiting", 2: "downloading", 3: "paused", 4: "finishing", 5: "finished",
  6: "hash_checking", 7: "preseeding", 8: "seeding", 9: "filehosting_waiting",
  10: "extracting", 13: "finishing", 14: "finishing",
};

export function statusKey(code) {
  if (code >= 101) return "error";
  return STATUS[code] ?? "unknown";
}

/** Share ratio: uploaded over size, 0 while the size is unknown. */
export function ratio(uploaded, size) {
  return size > 0 ? uploaded / size : 0;
}

export function formatRatio(r) {
  return r.toFixed(2);
}

/**
 * How far seeding is towards Download Station's stop condition (ratio or time, whichever
 * comes first), 0–100; null when seeding has no limit. `config` is { ratio, minutes }.
 */
export function seedProgress({ uploaded, size, seedElapsed }, config) {
  if (!config || !(config.ratio > 0 || config.minutes > 0)) return null;
  const byRatio = config.ratio > 0 ? ratio(uploaded, size) / config.ratio : 0;
  const byTime = config.minutes > 0 ? seedElapsed / (config.minutes * 60) : 0;
  return Math.min(100, Math.floor(Math.max(byRatio, byTime) * 100));
}
