// Relative taps build on the last requested time, even if the worker
// is still computing an earlier one. Chart taps supply an absolute time.
export function shiftReplayTime(view, target, delta) {
  return Math.max(0, Math.min(view.maxTSec, (target ?? view.tSec) + delta));
}

// The paired hook keeps the same view object while a seek is pending and
// replaces it on reply. Only send the latest target after that reply.
export function nextReplaySeek(sent, view, target) {
  if (sent?.view === view) return sent;
  if (target === view.tSec) return null;
  if (sent?.seconds === target) {
    // Clear log uses the same worker slot. A tap while it was occupied
    // couldn't start a seek. Its reply clears the log without moving time.
    const cleared = sent.view.tSec === view.tSec && sent.view.log.length && !view.log.length;
    if (!cleared) return null;
  }
  return { view, seconds: target };
}
