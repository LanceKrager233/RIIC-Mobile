// One reviewed set per client test. The candidate verifier reads it independently
// of the report, so a missing, unexecuted or duplicate case cannot disappear.
"use strict";
module.exports = Object.freeze({
  schedule: Object.freeze([
    "empty-roster", "empty-roster-export", "roster", "roster-download", "auto-worker", "invalid-worker-input", "auto-image", "direct-image", "failed-save-preserves-result", "manual-worker", "manual-image",
    "auto-checklist", "manual-checklist", "persistence", "simulation-worker", "replay-controls", "replay-resume", "replay-reset", "skills", "skills-reading", "navigation", "locales",
    "offline-access", "roster-vacancy", "transfer-export", "transfer-rejection", "transfer-restore",
    "mobile-history", "offline-switch", "stale-cache", "archive-recovery", "archive-conflict",
    "offline-isolation"
  ]),
  session: Object.freeze(["change-owner", "signed-out", "unavailable", "expired", "stale-review", "confirm",
    "hold-focus", "hold-expired", "hold-empty", "hold-reentry",
    "settings-owner", "settings-busy", "accounts-down", "accounts-owner", "roster-during-sync",
    "restore-confirm", "restore-switch", "restore-pending", "restore-close", "restore-same"]),
  storage: Object.freeze(["switch-save", "switch-quota", "switch-conflict", "visibility-save",
    "visibility-quota-repair", "visibility-conflict", "visibility-removed", "clear-while-hidden", "back-quota", "back-conflict",
    "import-quota-undo", "import-quota-retry", "backup-unreadable", "import-peer-conflict"]),
});
