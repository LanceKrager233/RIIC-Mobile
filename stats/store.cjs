const { createHash } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const TREND_DAYS = 14;
const localDay = ms => Math.floor((ms + 8 * HOUR) / DAY);

function openStore(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS installs (
      id_hash BLOB PRIMARY KEY, seen INTEGER NOT NULL, version TEXT NOT NULL
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS last_seen ON installs(seen);
    CREATE TABLE IF NOT EXISTS daily (day INTEGER PRIMARY KEY, count INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS totals (id INTEGER PRIMARY KEY CHECK(id = 1), count INTEGER NOT NULL);
    INSERT OR IGNORE INTO totals VALUES (1, 0);
  `);

  const expire = db.prepare("DELETE FROM installs WHERE seen <= ?");
  const trimDays = db.prepare("DELETE FROM daily WHERE day < ?");
  const previous = db.prepare("SELECT seen FROM installs WHERE id_hash = ?");
  const update = db.prepare(`
    INSERT INTO installs VALUES (?, ?, ?)
    ON CONFLICT(id_hash) DO UPDATE SET seen = excluded.seen, version = excluded.version
  `);
  const newInstall = db.prepare("UPDATE totals SET count = count + 1 WHERE id = 1");
  const newVisitor = db.prepare(`
    INSERT INTO daily VALUES (?, 1)
    ON CONFLICT(day) DO UPDATE SET count = count + 1
  `);
  const windows = db.prepare(`
    SELECT COUNT(*) FILTER (WHERE seen > ?) AS online,
           COUNT(*) FILTER (WHERE seen > ?) AS day,
           COUNT(*) FILTER (WHERE seen > ?) AS week,
           COUNT(*) AS month, (SELECT count FROM totals WHERE id = 1) AS total
    FROM installs WHERE seen <= ?
  `);
  const versions = db.prepare(`
    SELECT version, COUNT(*) AS count FROM installs WHERE seen <= ?
    GROUP BY version ORDER BY count DESC, version
  `);
  const daily = db.prepare("SELECT day, count FROM daily");

  function transaction(now, action) {
    const firstDay = localDay(now) - TREND_DAYS + 1;
    db.exec("BEGIN IMMEDIATE");
    try {
      expire.run(now - 30 * DAY);
      trimDays.run(firstDay);
      const result = action?.(firstDay);
      db.exec("COMMIT");
      return result;
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  // Clean up even when both the app and dashboard are idle.
  const cleanup = setInterval(() => {
    try { transaction(Date.now()); }
    catch { process.emitWarning("Usage cleanup failed. Retrying on the next request."); }
  }, HOUR);
  cleanup.unref();

  return {
    record(id, version, now = Date.now()) {
      const hash = createHash("sha256").update(id.toLowerCase()).digest();
      transaction(now, () => {
        const last = previous.get(hash);
        if (last && last.seen > now) return;
        // A returning installation after expiry counts as new. No permanent ID history.
        if (!last) newInstall.run();
        // Only the last observation is needed for daily deduplication.
        if (!last || localDay(last.seen) !== localDay(now)) newVisitor.run(localDay(now));
        update.run(hash, now, version);
      });
    },
    snapshot(now = Date.now()) {
      return transaction(now, firstDay => {
        const counts = new Map(daily.all().map(row => [row.day, row.count]));
        return {
          ...windows.get(now - 5 * 60000, now - DAY, now - 7 * DAY, now),
          versions: versions.all(now).map(({ version, count }) => ({ version, count })),
          trend: Array.from({ length: TREND_DAYS }, (_, i) => ({
            date: new Date((firstDay + i) * DAY).toISOString().slice(0, 10),
            count: counts.get(firstDay + i) ?? 0
          }))
        };
      });
    },
    close() {
      clearInterval(cleanup);
      db.close();
    }
  };
}

module.exports = { openStore };
