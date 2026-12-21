const assert = require("node:assert/strict");
const test = require("node:test");
const { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { dirname, join } = require("node:path");
const { readDownloads, refreshDownloads } = require("../stats/downloads.cjs");

function cacheFile(t) {
  const dir = mkdtempSync(join(tmpdir(), "riic-downloads-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "counts.json");
}

const item = { version: "1.4.6", count: 2 };
const cache = { asOf: 1780000000000, items: [item] };
function release(version, count = 2) {
  return {
    tag_name: "v" + version, draft: false, prerelease: false,
    assets: [{ name: "RIIC-Mobile-v" + version + ".apk", state: "uploaded", download_count: count }]
  };
}

test("only a strictly typed local aggregate is visible to the dashboard", t => {
  const file = cacheFile(t);
  assert.equal(readDownloads(file), null);
  writeFileSync(file, "{");
  assert.equal(readDownloads(file), null);
  for (const invalid of [
    null, [], {}, { ...cache, extra: true }, { ...cache, items: {} },
    ...[0, -1, 0.5, "0", Number.MAX_SAFE_INTEGER].map(asOf => ({ ...cache, asOf })),
    { ...cache, items: [item, item] },
    ...[null, {}, { ...item, extra: 1 }, ...[-1, 1.5, "2", 2 ** 53].map(count => ({ ...item, count })),
      ...["v1.4.6", "01.4.6", "1.4", "1.4.6-rc", "1.4.6/.."].map(version => ({ ...item, version }))
    ].map(bad => ({ ...cache, items: [bad] }))
  ]) {
    writeFileSync(file, JSON.stringify(invalid));
    assert.equal(readDownloads(file), null);
  }
  writeFileSync(file, JSON.stringify(cache));
  assert.deepEqual(readDownloads(file), cache);
});

test("selects exact final APKs on every page and never follows a supplied URL", async t => {
  const file = cacheFile(t);
  const newest = release("1.4.6");
  newest.assets.push(
    { state: "uploaded", name: "RIIC-Mobile.ui", download_count: 100 },
    { state: "uploaded", name: "RIIC-Mobile-v1.4.5.apk", download_count: 300 }
  );
  const pages = [[newest, { ...release("1.4.8"), draft: true }, { ...release("1.4.7"), prerelease: true },
    release("1.4.7-beta"), { ...release("1.4.4"), assets: [] }], [release("1.4.5", 0)]];
  let calls = 0;
  await refreshDownloads(file, {
    token: "test-only",
    request: async (url, options) => {
      assert.equal(url, "https://api.github.com/repos/LanceKrager233/RIIC-Mobile/releases?per_page=100&page=" + ++calls);
      assert.equal(options.headers.Authorization, "Bearer test-only");
      assert.equal(options.redirect, "error");
      const headers = calls === 1 ? { Link: '<https://example.invalid/path>; rel="next"' } : {};
      return Response.json(pages[calls - 1], { headers });
    }
  });
  assert.equal(calls, 2);
  assert.deepEqual(readDownloads(file).items, [item, { version: "1.4.5", count: 0 }]);
  assert.ok(!readFileSync(file, "utf8").includes("test-only"));
  await refreshDownloads(file, { request: async (url, options) => {
    assert.ok(!("Authorization" in options.headers));
    return Response.json([release("1.4.6", 3)]);
  } });
  assert.deepEqual(readDownloads(file).items, [{ version: "1.4.6", count: 3 }]);
  assert.deepEqual(readdirSync(dirname(file)), ["counts.json"]);
});

test("pagination failure or malformed data preserves the previous cache byte for byte", async t => {
  const file = cacheFile(t);
  const original = JSON.stringify(cache, null, 2);
  writeFileSync(file, original);
  for (const failure of [
    new Response(null, { status: 403 }), new Response("{"), Response.json({}),
    Response.json([release("1.4.5", -1)]), Response.json([release("1.4.6")])
  ]) {
    let calls = 0;
    await assert.rejects(refreshDownloads(file, { request: async () => ++calls === 1
      ? Response.json([release("1.4.6")], { headers: { Link: '<next>; rel="next"' } })
      : failure }));
    assert.equal(calls, 2);
    assert.equal(readFileSync(file, "utf8"), original);
  }
  await assert.rejects(refreshDownloads(file, { request: async () => Response.json([]) }));
  assert.equal(readFileSync(file, "utf8"), original);
});
