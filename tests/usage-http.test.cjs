const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { start } = require("../stats/server.cjs");

async function setup(t, demo = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "riic-usage-"));
  const app = await start({ dir, demo, panelPort: 0, pulsePort: 0 });
  t.after(async () => {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return { ...app, dir };
}

test("real collector only accepts minimal pulses, stores no raw ID, and exposes no dashboard", async t => {
  const { panelUrl, pulseUrl, dir } = await setup(t);
  const stats = async () => (await fetch(panelUrl + "/api/stats")).json();
  const report = { id: randomUUID(), version: "1.4.7" };
  const send = (body, headers = {}) => fetch(pulseUrl, {
    method: "POST", headers: { "content-type": "application/json", ...headers }, body
  }).then(r => r.status);
  const post = (data, headers) => send(JSON.stringify(data), headers);
  assert.equal((await fetch(new URL("/api/stats", pulseUrl))).status, 404);
  assert.equal((await fetch(panelUrl + "/v1/pulse", {method:"POST"})).status, 405);
  assert.equal((await fetch(panelUrl + "/data/usage.sqlite")).status, 404);
  assert.equal((await fetch(panelUrl + "/api/stats", {headers:{"sec-fetch-site":"cross-site"}})).status, 403);
  assert.equal((await fetch(pulseUrl)).status, 405);
  assert.equal((await fetch(panelUrl)).status, 200);
  assert.equal(await send("{"), 400);
  for (const invalid of [null, {}, 1, { id: report.id }, { ...report, id: "invalid" },
    { ...report, email: "sample" }, { ...report, version: "v1.2.3" },
    { ...report, id: [report.id] }, { ...report, version: "1.0.0\n" }]) {
    assert.equal(await post(invalid), 400);
  }
  assert.equal(await post(report, { cookie: "ignored=1" }), 403);
  assert.equal(await post(report, { origin: "https://example.org" }), 403);
  assert.equal(await post(report, { "content-type": "text/plain" }), 415);
  assert.equal(await send(" ".repeat(161)), 413);
  assert.equal((await stats()).total, 0);
  assert.equal(await post(report), 204);
  assert.equal(await post(report), 204);
  assert.equal(await post({ ...report, version: "1.4.8" }), 204);
  const result = await stats();
  assert.equal(result.demo, false);
  assert.deepEqual([result.online, result.day, result.week, result.month, result.total], [1,1,1,1,1]);
  assert.deepEqual(result.versions, [{version:"1.4.8",count:1}]);
  assert.equal(JSON.stringify(result).includes(report.id), false);
  assert.equal(fs.readFileSync(path.join(dir, "usage.sqlite")).includes(report.id), false);
});

test("startup fails if the pulse port cannot be bound", async t => {
  const app = await setup(t);
  const isolated = path.join(app.dir, "second");
  await assert.rejects(start({ dir: isolated, pulsePort: Number(new URL(app.pulseUrl).port), panelPort: 0 }),
    { code: "EADDRINUSE" });
  assert.equal((await (await fetch(app.panelUrl + "/api/stats")).json()).total, 0);
});

test("demo is read-only and isolated from the usage database", async t => {
  const { panelUrl, dir, pulseUrl } = await setup(t, true);
  assert.equal(pulseUrl, undefined);
  const result = await (await fetch(panelUrl + "/api/stats")).json();
  assert.equal(result.demo, true);
  assert.ok(result.month > 0);
  assert.equal(fs.existsSync(path.join(dir, "usage.sqlite")), false);
});
