const assert = require("node:assert/strict");
const test = require("node:test");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { openStore } = require("../stats/store.cjs");

const A = "abcdef12-3456-4567-8901-000000000001";
const B = "abcdef12-3456-4567-8901-000000000002";
const C = "abcdef12-3456-4567-8901-000000000003";
const HOUR = 3600000;
const DAY = 24 * HOUR;
const start = Date.parse("2026-01-01T00:00:00+08:00");

function tempFile(t) {
  const dir = mkdtempSync(join(tmpdir(), "riic-usage-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "usage.sqlite");
}

test("CST daily counts deduplicate repeated pings and upgrades, including across midnight", t => {
  const store = openStore(":memory:");
  t.after(() => store.close());
  const empty = store.snapshot(start);
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.versions, []);
  assert.equal(empty.trend.length, 14);
  assert.ok(empty.trend.every(x => x.count === 0));
  store.record(A, "1.4.5", start - 1);
  store.record(A, "1.4.6", start);
  store.record(A.toUpperCase(), "1.4.6", start);
  store.record(A, "1.4.5", start - 1);
  store.record(B, "1.4.7", start + 1);
  const result = store.snapshot(start + 1);
  assert.equal(result.total, 2);
  assert.deepEqual(result.trend.slice(-2), [
    { date: "2025-12-31", count: 1 }, { date: "2026-01-01", count: 2 }
  ]);
  assert.deepEqual(result.versions, [
    { version: "1.4.6", count: 1 }, { version: "1.4.7", count: 1 }
  ]);
  store.record(C, "1.4.7", start + 2);
  assert.deepEqual(store.snapshot(start + 2).versions, [
    { version: "1.4.7", count: 2 }, { version: "1.4.6", count: 1 }
  ]);
  const trend = store.snapshot(start + 13 * DAY).trend;
  assert.deepEqual(trend[0], { date: "2026-01-01", count: 3 });
  assert.ok(trend.slice(1).every(x => x.count === 0));
});

test("rolling windows expire at their exact cutoff; a return after 30 days is new", t => {
  const store = openStore(":memory:");
  t.after(() => store.close());
  store.record(A, "1.4.6", start);
  for (const [window, ms] of [["online", 300000], ["day", DAY], ["week", 7 * DAY], ["month", 30 * DAY]]) {
    assert.equal(store.snapshot(start + ms - 1)[window], 1);
    assert.equal(store.snapshot(start + ms)[window], 0);
  }
  assert.deepEqual(store.snapshot(start + 30 * DAY).versions, []);
  store.record(A, "1.4.7", start + 30 * DAY);
  store.record(A, "1.4.7", start + 60 * DAY);
  const final = store.snapshot(start + 60 * DAY);
  assert.equal(final.total, 3);
  assert.equal(final.month, 1);
  assert.equal(final.trend.at(-1).count, 1);
});

test("file store retains counts across restart and rolls back failed writes", t => {
  const file = tempFile(t);
  const first = openStore(file);
  try {
    first.record(A, "1.4.6", start);
    assert.throws(() => first.record(B, null, start + 1), /NOT NULL/);
  } finally { first.close(); }
  assert.ok(!readFileSync(file).includes(A));
  const next = openStore(file);
  try {
    next.record(A, "1.4.7", start + 1000);
    const result = next.snapshot(start + 2000);
    assert.equal(result.total, 1);
    assert.equal(result.trend.at(-1).count, 1);
    assert.deepEqual(result.versions, [{ version: "1.4.7", count: 1 }]);
    assert.ok(!JSON.stringify(result).includes(A));
  } finally { next.close(); }
});

test("hourly cleanup removes expired data without another request and stops on close", t => {
  t.mock.timers.enable({ apis: ["setInterval", "Date"], now: start + 30 * DAY - HOUR });
  const file = tempFile(t);
  const store = openStore(file);
  const reader = new DatabaseSync(file, { readOnly: true });
  try {
    store.record(A, "1.4.7", start);
    const count = reader.prepare("SELECT count(*) AS n FROM installs");
    assert.equal(count.get().n, 1);
    t.mock.timers.tick(HOUR);
    assert.equal(count.get().n, 0);
    assert.equal(reader.prepare("SELECT count(*) AS n FROM daily").get().n, 0);
    assert.equal(reader.prepare("SELECT count FROM totals").get().count, 1);
  } finally {
    reader.close();
    store.close();
  }
  t.mock.timers.tick(HOUR);
});
