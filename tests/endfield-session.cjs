// Isolated mobile UI regression only. Simulated identities and Skland responses
// exercise the offline APK client, not a real service, login or account action.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { parseArgs } = require("node:util");
const { candidate, bundledPath, legacyJs, ORIGIN, WORKSPACE, MIME, CSP } = require("./endfield.e2e.cjs");
const { positionals, values } = parseArgs({ allowPositionals: true, options: {
  "web-root": { type: "string" }, "candidate-sha": { type: "string" }, report: { type: "string" }
} });
assert.equal(positionals.length, 1, "Provide a candidate APK or Endfield assets directory");
const target = candidate(positionals[0]);
if (values["candidate-sha"]) assert.equal(target.sha, values["candidate-sha"].toLowerCase());
const base = values["web-root"] || process.env.RIIC_WEB_ROOT;
const root = (base ? [path.resolve(base)] : ["../../..", "../../RIIC-Web"].map(p => path.resolve(__dirname, p)))
  .find(p => fs.existsSync(path.join(p, "apps/endfield/src/state.tsx")));
assert(root, "Supply --web-root for a paired RIIC-Web checkout");
const web = createRequire(path.join(root, "package.json"));
const { chromium } = web(process.env.RIIC_PLAYWRIGHT || "playwright");
const { catalog, DEFAULT_OPTIONS, manualTemplate } = web("@riic/endfield-solver/model.mjs");
const { normalizeEndfieldSnapshot } = web("tsx/cjs/api").require(web.resolve("@riic/endfield-skland/model"), __filename);
const draft = {
  version: 1, operators: catalog.slice(0, 4).map(op => ({ name: op.name, elite: 4 })),
  options: DEFAULT_OPTIONS, manual: manualTemplate(DEFAULT_OPTIONS)
};
draft.manual[0].a = [draft.operators[0].name];
const first = "fixture-A", second = "fixture-B";
const role = { uid: "fixture", roleId: "role-1", serverId: "server-1", nickname: "Test role", serverName: "Fixture", isDefault: true };
const snapshot = normalizeEndfieldSnapshot({
  base: { ...role, name: role.nickname, level: 30, charNum: 2, weaponNum: 0, worldLevel: 5 },
  config: { charSwitch: true },
  chars: catalog.slice(0, 2).map(({ name, id }, index) => ({
    id: "owned-" + index, charData: { id, name }, level: 60, evolvePhase: 1, potentialLevel: 0
  }))
});
const required = ["change-owner", "signed-out", "unavailable", "expired", "stale-review", "confirm",
  "hold-focus", "hold-expired", "hold-empty", "hold-reentry"];
const report = { type: "offline-synthetic-account-ui", candidate_sha: target.sha, status: "FAILED", cases: [] };

async function run(browser, id, lang, width, height) {
  const context = await browser.newContext({
    offline: true, locale: lang, viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: "block"
  });
  const calls = [], failures = [];
  let user = first, expire = false, down = false, delay = false, release;
  const held = new Promise(resolve => { release = resolve; });
  const empty = id === "hold-empty";
  let checking = false, started = false;
  const record = { id, status: "FAILED", language: lang, width, height };
  report.cases.push(record);
  try {
    await context.route("**/*", async route => {
      const request = route.request(), url = new URL(request.url()), name = bundledPath(url, request);
      if (name && target.entries.has(name)) return route.fulfill({
        body: target.entries.get(name), contentType: MIME[name.split(".").at(-1)],
        headers: { "Cache-Control": "no-store", ...(name === "index.html" ? { "Content-Security-Policy": CSP } : {}) }
      });
      const key = request.method() + " " + url.pathname;
      if (url.origin === ORIGIN) {
        calls.push(key);
        const ok = data => route.fulfill({ json: { success: true, data } });
        if (key === "GET /api/auth/get-session") {
          if (checking) { started = true; await held; }
          if (down) return route.fulfill({ status: 503, json: { success: false } });
          return route.fulfill({ json: user === null ? null : { session: { expiresAt: "2099-01-01" },
            user: { id: user, name: user, email: user + "@example.invalid" } } });
        }
        if (key === "GET /api/endfield/admin/access") return route.fulfill({ status: 403, json: { success: false } });
        if (key === "GET /api/skland/accounts") return ok({
          accounts: [{ id: "fixture", label: "Test Skland", source: "endfield" }], ownerKey: user
        });
        if (key === "POST /api/skland/roles") return ok({ roles: [role] });
        if (key === "POST /api/skland/sync") {
          if (expire) return route.fulfill({ status: 401, json: { success: false,
            error: { code: "AIC-AUTH-2008", message: "Test only" } } });
          if (delay) await held;
          return ok({ snapshot });
        }
      }
      failures.push(key);
      return route.abort("internetdisconnected");
    });
    // Keep browser networking disabled. Expose the online UI only to this
    // isolated test page so its normal website session bootstrap runs.
    await context.addInitScript(legacyJs);
    await context.addInitScript(({ key, draft }) => {
      Object.defineProperty(navigator, "onLine", { value: true });
      localStorage.setItem(key, JSON.stringify(draft));
    }, { key: WORKSPACE, draft: empty ? { version: 1, operators: [], options: DEFAULT_OPTIONS } : draft });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", error => failures.push(error.message));
    const q = css => page.locator(css);
    const review = q(".rm-sync-review"), keep = q(".rm-sync-review [data-rm-cancel]");
    const refresh = q(".ef-skland-controls .ef-action--yellow");
    const roster = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), WORKSPACE);
    await page.goto(ORIGIN + (empty ? "/manual" : "/skland") + "?ui_locale=" + lang);
    if (id.startsWith("hold-")) {
      if (!empty) await keep.click();
      await q('body[data-app-hydrated="true"] #rm-ef-nav').waitFor();
      const shell = await q("#rm-ef-head").elementHandle();
      const navigate = async name => {
        await q('#rm-ef-nav a[href="/' + name + '"]').click();
        await q('html[data-ef-mobile="' + name + '"]').waitFor({ state: "attached" });
      };
      const session = "GET /api/auth/get-session";
      const syncs = () => calls.filter(key => key === "POST /api/skland/sync").length;
      assert.equal(calls.filter(key => key === session).length, 1);
      checking = true; user = second;
      if (id === "hold-expired") {
        expire = true;
        await refresh.click();
        await q("[data-rm-skland-access]").waitFor();
        expire = false;
      } else if (id !== "hold-reentry") {
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      }
      if (!empty) await navigate("manual");
      const count = syncs();
      await navigate("skland");
      await q(id === "hold-expired" ? ".rm-access-actions [aria-busy=true]" : "[data-rm-session-check]").waitFor();
      await page.waitForTimeout(330);
      assert(started, "No website session request");
      assert.equal(syncs(), count, "No sync may start while the owner is unconfirmed");
      assert.equal(await q("[data-skland-data],.ef-skland-header,.rm-sync-review,.rm-skland-local").count(), 0);
      if (empty) assert.equal((await roster()).operators.length, 0);
      else assert.deepEqual(await roster(), draft);
      checking = false;
      release();
      if (id === "hold-expired") {
        await q(".rm-access-actions [aria-busy=false]").waitFor();
        assert.equal(syncs(), count, "Changing routes must not resume a 401");
        await q(".rm-access-actions [aria-busy=false]").click();
      }
      if (empty) {
        await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).operators.length === 2, WORKSPACE);
      } else {
        await keep.waitFor();
        assert.deepEqual(await roster(), draft);
      }
      assert.equal(syncs(), count + 1, "Refresh only once after verification");
      assert(await shell.evaluate(node => node === document.querySelector("#rm-ef-head")));
      assert.deepEqual(failures, []);
      record.status = "PASSED";
      record.session_reads = calls.filter(key => key === session).length;
      return;
    }
    await keep.waitFor();
    const shell = await q("#rm-ef-head").elementHandle();
    assert.deepEqual(await roster(), draft);
    assert(await review.locator(".rm-transfer-warning").isVisible());
    if (id === "confirm") {
      await q(".rm-sync-review [data-rm-import]").click();
      await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).operators.length === 2, WORKSPACE);
      const saved = await roster();
      assert.equal(saved.manual, undefined);
      assert.deepEqual(saved.operators.map(op => op.name), draft.operators.slice(0, 2).map(op => op.name));
      assert(saved.sklandRoster.length === 2);
    } else {
      await keep.click();
      await q(".rm-skland-local button").waitFor();
      assert.deepEqual(await roster(), draft);
      if (id === "stale-review") {
        delay = true;
        await refresh.click();
        await q('[data-endfield-skland][aria-busy="true"]').waitFor();
        assert.equal(await q(".rm-skland-local button,.rm-sync-review").count(), 0);
        await q('[data-endfield-skland] > p[role=status] .ef-action--red').click();
        await q('[data-endfield-skland][aria-busy="false"]').waitFor();
        release();
        await page.waitForLoadState("networkidle");
        assert.equal(await q(".rm-sync-review,.rm-skland-disconnect").count(), 0);
      } else {
        expire = true;
        if (id === "change-owner") user = second;
        if (id === "signed-out") user = null;
        if (id === "unavailable") down = true;
        await refresh.click();
        await q("[data-rm-skland-access]").waitFor();
        await q('.rm-access-actions [aria-busy="false"]').waitFor();
        await page.waitForLoadState("networkidle");
        assert.equal(await q("[data-skland-data],.rm-sync-review,.rm-skland-local").count(), 0);
        if (id === "signed-out" || down) assert(await q('.rm-access-actions [aria-haspopup="dialog"]').isVisible());
        if (id === "expired") assert(await q('.rm-access-actions a[href="/settings"]').isVisible());
        assert.equal(calls.filter(key => key === "POST /api/skland/sync").length, 2, "Never replay a rejected sync");
      }
      await q('#rm-ef-nav a[href="/manual"]').click();
      await q("[data-manual-slot]").first().waitFor();
      await q("[data-endfield-mobile-navigation]").click();
      await q('.rm-drawer-body a[href="/settings"]').click();
      await q("[data-endfield-settings]").waitFor();
      const current = q("[data-settings-identity]");
      if (!user || down) assert.equal(await current.count(), 0);
      else assert((await current.innerText()).includes(user), "Unexpected website user after navigation");
      assert(await shell.evaluate(node => node === document.querySelector("#rm-ef-head")), "The application shell remounted");
      assert.deepEqual(await roster(), draft);
    }
    assert.deepEqual(failures, []);
    record.status = "PASSED";
    record.session_reads = calls.filter(key => key === "GET /api/auth/get-session").length;
  } finally {
    release();
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL, headless: true });
  try {
    for (const [i, id] of required.entries()) {
      const [lang, width, height] = [["zh-CN", 320, 640], ["en", 390, 844], ["zh-TW", 640, 320]][i % 3];
      await run(browser, id, lang, width, height);
    }
    assert.equal(report.cases.length, required.length);
    assert(report.cases.every(test => test.status === "PASSED"));
    report.status = "PASSED";
  } finally {
    await browser.close();
    const json = JSON.stringify(report, null, 2) + "\n";
    if (values.report) {
      assert(/\.json$/i.test(values.report));
      fs.mkdirSync(path.dirname(values.report), { recursive: true });
      fs.writeFileSync(values.report, json);
    }
    process.stdout.write(json);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
