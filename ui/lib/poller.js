// Runs `run` now and then every `intervalMs` after the previous run settled: never two at once.

export function createPoller({
  run,
  intervalMs = 3000,
  setTimeout = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout = (id) => globalThis.clearTimeout(id),
}) {
  let running = false;
  let inFlight = false;
  let timer = null;

  async function tick() {
    timer = null;
    if (!running || inFlight) return;
    inFlight = true;
    try {
      await run();
    } catch {
      // run reports its own errors; a failed run must not end the polling.
    } finally {
      inFlight = false;
    }
    if (running && timer === null) timer = setTimeout(tick, intervalMs);
  }

  return {
    start() {
      if (running) return;
      running = true;
      if (!inFlight) tick();
    },
    stop() {
      running = false;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}
