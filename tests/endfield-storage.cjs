// node tests/endfield-storage.cjs app.apk [--web-root checkout] [--candidate-sha sha256] [--report result.json]
// Fresh offline contexts only. Use the APK UI and Chromium's real quota. Simulate
// lifecycle notifications explicitly; device lifecycle tests remain independent.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const { parseArgs } = require("node:util");
const { candidate, bundledPath, legacyJs, ORIGIN, WORKSPACE, RESULT, MIME, CSP } = require("./endfield.e2e.cjs");
const { positionals, values } = parseArgs({ allowPositionals: true, options: {
  "web-root": { type: "string" }, "candidate-sha": { type: "string" }, report: { type: "string" }
} });
assert.equal(positionals.length, 1, "Provide a candidate APK or Endfield assets directory");
const { storage: required } = require("./mobile-cases.cjs");
const report = { type: "offline-storage-ui", status: "FAILED", candidate_sha: null,
  cases: required.map(id => ({ id, status: "unexecuted" })) };
const expected = values["candidate-sha"]?.toLowerCase();
const peer = "https://riic.autos/";
const filler = "test:quota", unrelated = "test:unrelated";

async function fillStorage(page) {
  const full = await page.evaluate(key => {
    const data = "x".repeat(12 * 1024 * 1024);
    let low = 0, high = data.length, exceeded = false;
    while (low + 1 < high) {
      const size = (low + high) >> 1;
      try { localStorage.setItem(key, data.slice(0, size)); low = size; }
      catch (e) {
        if (e.name !== "QuotaExceededError") throw e;
        exceeded = true;
        high = size;
      }
    }
    return low > 0 && exceeded && localStorage.getItem(key).length === low;
  }, filler);
  assert(full, "Browser storage quota was not reached");
}

// Observe the actual header tap before React handles it. Replacing data here
// exercises the final write guard before another window's storage event arrives.
function armProbe({ switching, returning, conflict, removed, quota, key, cache, original, incoming, other }) {
  function probe() {
    const pending = document.querySelector(".rm-import-result strong")?.textContent.includes("正在保存");
    if (!pending || localStorage.getItem(key) !== original) throw new Error("Missed pending save");
    if (conflict) {
      localStorage.setItem(key, other);
      localStorage.setItem(cache, "peer-result");
    } else if (removed) {
      localStorage.removeItem(key);
      localStorage.removeItem(cache);
    }
  }
  function record() {
    sessionStorage.setItem("test:outcome", localStorage.getItem(key) === incoming ? "saved" : "held");
  }
  if (switching) {
    const link = document.querySelector('#rm-ef-head a[href^="https://riic.autos/"]');
    link.addEventListener("click", event => {
      if (!event.isTrusted) throw new Error("Expected a touch");
      probe();
      window.addEventListener("click", record, { once: true });
    }, { once: true });
  } else {
    probe();
    // A delayed save can produce the same UI. Require the conflict or actual
    // browser quota exception during this event, before any timer can fire.
    let blocked = false, full = false;
    const changed = () => { blocked = true; };
    const set = Storage.prototype.setItem;
    if (quota) Storage.prototype.setItem = function (k, value) {
      try { return set.call(this, k, value); }
      catch (error) {
        if (k === key && error.name === "QuotaExceededError") full = true;
        throw error;
      }
    };
    window.addEventListener("riic:endfield:storage-conflict", changed);
    try {
      if (returning) {
        if (window[Symbol.for("riic.endfield.ui")].back() !== "unsaved") throw new Error("Back lost the pending draft");
      } else {
        Object.defineProperty(document, "hidden", { value: true, configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
      }
      if (blocked !== (conflict || removed) || full !== quota) throw new Error("Missing synchronous storage guard");
      record();
    } finally {
      if (!returning) delete document.hidden;
      window.removeEventListener("riic:endfield:storage-conflict", changed);
      if (quota) Storage.prototype.setItem = set;
    }
  }
}

async function clearWhileHidden(page) {
  const click = name => page.getByRole("button", { name, exact: true }).click();
  // Keep the real clear operation between storage removal and reload.
  await page.evaluate(() => {
    const keys = caches.keys.bind(caches);
    caches.keys = async () => {
      await new Promise(resolve => { window.resumeClear = resolve; });
      return keys();
    };
  });
  await click("清除数据");
  await click("确认清除");
  await page.waitForFunction(() => typeof window.resumeClear === "function");
  assert(await page.evaluate(key => {
    if (localStorage.getItem(key) !== null) return false;
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
    window.dispatchEvent(new PageTransitionEvent("pagehide"));
    return localStorage.getItem(key) === null;
  }, WORKSPACE));
  await Promise.all([page.waitForNavigation(), page.evaluate(() => window.resumeClear())]);
  await page.locator("[data-endfield-settings]").waitFor();
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.operators.length === 0, WORKSPACE);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), unrelated), "keep");
}

// Use the same bridge as MainActivity. Only a verified same-document history
// entry may bypass the native prompt. The prompt itself needs a device test.
const back = page => page.evaluate(() => window[Symbol.for("riic.endfield.ui")].back());
const backToGame = page => page.evaluate(() => window[Symbol.for("riic.endfield.ui")].back(true));

async function checkDraftBack(page, conflict) {
  if (conflict) {
    const reload = page.getByRole("button", { name: "重新读取本机配置", exact: true });
    const review = page.getByRole("dialog", { name: "放弃本页草稿？" });
    await reload.tap();
    await review.waitFor();
    assert.equal(await back(page), true, "Back must cancel the reload, not discard the draft");
    await review.waitFor({ state: "hidden" });
    await reload.tap();
    await review.getByRole("button", { name: "保留草稿" }).tap();
    await review.waitFor({ state: "hidden" });
  } else {
    await page.locator('#rm-ef-head a[href^="https://riic.autos/"]').tap();
    const dialog = page.locator(".rm-switch");
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /未保存/);
    assert.equal(await back(page), true, "Close the dialog before considering an exit");
    await dialog.waitFor({ state: "hidden" });
  }
  assert.equal(await back(page), "unsaved", "Leaving would discard the in-memory draft");
  assert.equal(await backToGame(page), "unsaved", "Game identity alone cannot prove document continuity");
  if (!conflict) {
    await page.locator('.rm-backup a[href="/settings"]').tap();
    await page.locator("[data-endfield-settings]").waitFor();
    assert.equal(await page.evaluate(() => navigation.entries()[navigation.currentEntry.index - 1]?.sameDocument), true);
    assert.equal(await backToGame(page), false, "A same-document return preserves the draft");
    assert.equal(await back(page), "unsaved", "Leaving this document still needs confirmation");
    await page.goBack();
    await page.locator(".rm-transfer").waitFor();
  }
}

async function exercise(browser, input, model, id) {
  const switching = id.startsWith("switch-"), quota = id.includes("quota"), conflict = id.endsWith("conflict");
  const clear = id === "clear-while-hidden", removed = id === "visibility-removed";
  const returning = id === "back-quota" || id === "back-conflict";
  const setup = count => {
    const operators = model.catalog.slice(0, count).map(({ name }) => ({ name, elite: 4 }));
    const value = { version: 1, operators, options: model.DEFAULT_OPTIONS, manual: model.manualTemplate(model.DEFAULT_OPTIONS) };
    value.manual[0].a = [operators[0].name];
    assert.deepEqual(model.parseWorkspace(JSON.stringify(value)), value);
    return JSON.stringify(value);
  };
  const original = setup(3), incoming = setup(model.catalog.length), other = setup(8);
  assert(incoming.length > other.length && other.length > original.length);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, locale: "zh-CN", isMobile: true, hasTouch: true,
    serviceWorkers: "block", offline: true, storageState: { cookies: [], origins: [{ origin: ORIGIN,
      localStorage: [{ name: WORKSPACE, value: original }, { name: unrelated, value: "keep" }] }] }
  });
  let failures = 0, exits = 0;
  try {
    await context.route("**/*", route => {
      const request = route.request(), url = new URL(request.url()), name = bundledPath(url, request);
      if (name && input.entries.has(name)) return route.fulfill({
        body: input.entries.get(name), contentType: MIME[name.split(".").at(-1)],
        headers: { "Cache-Control": "no-store", ...(name === "index.html" ? { "Content-Security-Policy": CSP } : {}) }
      });
      if (request.isNavigationRequest() && request.method() === "GET" && url.href === peer) {
        exits++;
        return route.fulfill({ body: "<title>Offline destination</title>", contentType: "text/html" });
      }
      if (url.origin !== ORIGIN || request.method() !== "GET" || url.pathname !== "/api/auth/get-session") failures++;
      return route.abort("internetdisconnected");
    });
    await context.addInitScript(legacyJs);
    if (switching) await context.addInitScript(() => Object.defineProperty(navigator, "onLine", { value: true }));
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", () => failures++);
    const q = css => page.locator(css);
    const read = (key = WORKSPACE) => page.evaluate(k => localStorage.getItem(k), key);
    // A full page load and a later in-app tap both lead to Endfield settings.
    // Only the latter shares this document and its in-memory draft.
    if (id === "back-quota") {
      await page.goto(ORIGIN + "/settings");
      await q("[data-endfield-settings]").waitFor();
    }
    await page.goto(ORIGIN + (clear ? "/settings" : "/backup"));
    await q('body[data-app-hydrated="true"] #rm-ef-nav').waitFor();
    assert.equal(await read(), original);
    if (returning) assert.equal(await back(page), false, "A saved setup must not block Back");
    if (clear) {
      await clearWhileHidden(page);
    } else {
      const probe = { switching, returning, conflict, removed, quota, key: WORKSPACE, cache: RESULT, original, incoming, other };
      if (quota) await fillStorage(page);
      if (switching) await page.evaluate(armProbe, probe);
      await q('.rm-transfer input[type="file"]').setInputFiles({
        name: "fixture.json", mimeType: "application/json", buffer: Buffer.from(incoming)
      });
      await q('input[value="restore"]').check();
      await q("[data-rm-import]").click();
      await q(".rm-import-result strong").waitFor();
      if (switching) await q('#rm-ef-head a[href^="https://riic.autos/"]').tap();
      else await page.evaluate(armProbe, probe);
      if (id === "switch-save") {
        await page.waitForURL(peer + "#riic-mobile-me");
        await page.goto(ORIGIN + "/backup");
        await q(".rm-transfer").waitFor();
      }
      const outcome = await page.evaluate(() => sessionStorage.getItem("test:outcome"));
      assert.equal(outcome, id.endsWith("-save") ? "saved" : "held", "Unexpected synchronous save");
      if (id === "switch-quota") {
        const warning = q(".rm-switch");
        await warning.waitFor();
        assert.match(await warning.innerText(), /未保存/);
        await warning.locator("[data-rm-cancel]").click();
      }
      if (quota || conflict || removed) {
        if (quota) await q(".rm-import-result strong").filter({ hasText: "当前页面生效" }).waitFor();
        const exportButton = quota ? q(".rm-transfer-list button").first() : q("#rm-ef-conflict button").first();
        if (returning) {
          await exportButton.waitFor();
          await checkDraftBack(page, conflict);
        }
        const [file] = await Promise.all([page.waitForEvent("download"), exportButton.click()]);
        assert.equal(file.suggestedFilename(), "endfield-workspace.json");
        assert.deepEqual(JSON.parse(fs.readFileSync(await file.path(), "utf8")), JSON.parse(incoming));
        // Let the original debounce elapse and exercise its pagehide fallback.
        await page.waitForTimeout(330);
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
        assert.equal(await read(), conflict ? other : removed ? null : original);
        assert.equal(await read(RESULT), conflict ? "peer-result" : null);
        if (id === "back-conflict") {
          await page.getByRole("button", { name: "重新读取本机配置" }).tap();
          await Promise.all([page.waitForNavigation(),
            page.getByRole("button", { name: "放弃草稿并重新读取" }).tap()]);
          await q(".rm-transfer").waitFor();
          assert.deepEqual(JSON.parse(await read()), JSON.parse(other), "Reload must keep the newer archive");
        }
        if (id === "visibility-quota-repair") {
          await page.evaluate(key => localStorage.removeItem(key), filler);
          await q('.rm-backup a[href="/settings"]').click();
          await page.getByRole("button", { name: "修复本地存档", exact: true }).click();
          await page.getByRole("button", { name: "确认修复", exact: true }).click();
          await page.waitForFunction(({ key, value }) => localStorage.getItem(key) === value, { key: WORKSPACE, value: incoming });
          await page.reload();
          await q("[data-endfield-settings]").waitFor();
          assert.equal(await read(), incoming);
        }
      } else assert.equal(await read(), incoming);
    }
    assert.equal(exits, id === "switch-save" ? 1 : 0, "Unexpected navigation");
    assert.equal(failures, 0, "Unexpected resource or page error");
  } finally { await context.close(); }
}

(async () => {
  let browser, checker;
  try {
    const input = candidate(positionals[0]);
    report.candidate_sha = input.sha;
    report.candidate_type = input.kind;
    report.client_sha256 = input.clientSha;
    if (expected !== undefined) assert.equal(input.sha, expected, "Wrong candidate SHA-256");
    assert(input.entries.has("index.html"), "Missing Endfield client");
    const base = values["web-root"] || process.env.RIIC_WEB_ROOT;
    const root = (base ? [path.resolve(base)] : ["../../..", "../../RIIC-Web"].map(p => path.resolve(__dirname, p)))
      .find(p => fs.existsSync(path.join(p, "apps/endfield/src/state.tsx")));
    assert(root, "Supply --web-root for the paired RIIC-Web checkout");
    checker = await import(pathToFileURL(path.join(root, "scripts/check-required-results.mjs")).href);
    const web = createRequire(path.join(root, "package.json"));
    const { chromium } = web(process.env.RIIC_PLAYWRIGHT || "playwright");
    const model = web("@riic/endfield-solver/model.mjs");
    browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL, headless: true });
    for (const item of report.cases) {
      try {
        await exercise(browser, input, model, item.id);
        item.status = "passed";
      } catch (error) {
        item.status = "failed";
        console.error(item.id, error.message.split("\n")[0]);
      }
    }
    if (required.length && report.cases.every(item => item.status === "passed")) report.status = "PASSED";
  } finally {
    await browser?.close();
    const count = status => report.cases.filter(item => item.status === status).length;
    report.passed = count("passed");
    report.failed = count("failed");
    report.skipped = count("skipped");
    report.executed = report.passed + report.failed;
    if (checker) {
      const result = checker.verifyRequiredResults({ report: checker.parseTestReport(JSON.stringify(report)),
        requiredIds: required, expectedCandidateSha: expected || report.candidate_sha });
      if (!result.ok) report.status = "FAILED";
    }
    const json = JSON.stringify(report, null, 2) + "\n";
    if (values.report) {
      assert(/\.json$/i.test(values.report));
      fs.mkdirSync(path.dirname(values.report), { recursive: true });
      fs.writeFileSync(values.report, json);
    }
    process.stdout.write(json);
    if (report.status !== "PASSED") process.exitCode = 1;
  }
})().catch(error => { console.error(error.message.split("\n")[0]); process.exitCode = 1; });
