// node tests/endfield.e2e.cjs <app.apk|assets/endfield> [--report result.json]
//   [--candidate-sha expected-sha256] [--web-root path-to-RIIC-Web]
// An offline browser exercises the APK client. Android interception, sign-in and
// remote sync need separate device tests. No server responses or solver data are injected.
"use strict";
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { parseArgs } = require("node:util");

const ORIGIN = "https://dj.riic.autos";
const WORKSPACE = "riic:endfield:workspace:v1", RESULT = "riic:endfield:result:v1";
const { schedule: REQUIRED } = require("./mobile-cases.cjs");
const sha256 = data => createHash("sha256").update(data).digest("hex");

function candidate(file) {
  const entries = new Map();
  const directory = fs.statSync(file).isDirectory();
  let apkSha;
  if (directory) {
    for (const entry of fs.readdirSync(file, { recursive: true, withFileTypes: true })) {
      if (entry.isDirectory()) continue;
      assert(entry.isFile(), "Only regular files are allowed in the client directory");
      const full = path.join(entry.parentPath, entry.name);
      entries.set(path.relative(file, full).split(path.sep).join("/"), fs.readFileSync(full));
    }
  } else {
    // Hash and unpack the same bytes. Python reads the ZIP in memory and never
    // writes archive-controlled paths to disk.
    const apk = fs.readFileSync(file);
    apkSha = sha256(apk);
    const python = process.env.RIIC_PYTHON || (process.platform === "win32" ? "py" : "python3");
    const unpack = `
import base64, io, json, sys, zipfile
entries = {}
prefix = "assets/endfield/"
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as apk:
    size = 0
    for info in apk.infolist():
        if not info.filename.startswith(prefix) or info.is_dir():
            continue
        name = info.filename[len(prefix):]
        size += info.file_size
        if size > 48 * 1024 * 1024 or name in entries:
            raise ValueError("Oversized or duplicate Endfield assets")
        entries[name] = base64.b64encode(apk.read(info)).decode("ascii")
json.dump(entries, sys.stdout)
`;
    const raw = execFileSync(python, ["-c", unpack], {
      input: apk, maxBuffer: 72 * 1024 * 1024, windowsHide: true, timeout: 30000
    });
    for (const [name, data] of Object.entries(JSON.parse(raw))) entries.set(name, Buffer.from(data, "base64"));
  }
  const manifest = [...entries.keys()].sort().map(name => [name, sha256(entries.get(name))]);
  const clientSha = sha256(JSON.stringify(manifest));
  return { entries, clientSha, sha: apkSha || clientSha, kind: directory ? "client" : "apk" };
}

// Mirror EndfieldRoutes and EndfieldAssets. No route may continue to the network.
const PAGES = new Set(["/", "/manual", "/skills", "/skland", "/settings", "/docs", "/mobile", "/backup", "/changelog", "/step", "/roster"]);
const CSP = "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; " +
  "script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data: blob: https:; font-src 'self' data:; form-action 'self'";
const MIME = {
  html: "text/html", js: "application/javascript", css: "text/css", woff: "font/woff", woff2: "font/woff2",
  ttf: "font/ttf", otf: "font/otf", png: "image/png", jpg: "image/jpeg", webp: "image/webp"
};
function bundledPath(url, request) {
  if (url.origin !== ORIGIN || request.method() !== "GET") return;
  if (request.isNavigationRequest()) return PAGES.has(url.pathname) ? "index.html" : undefined;
  if (url.pathname.includes("..")) return;
  return /^\/\.riic-endfield\/(assets\/[\w][\w.-]*\.(?:js|css|woff2?|ttf|otf))$/.exec(url.pathname)?.[1]
    || /^\/(images\/(?:game|partners)\/(?:[\w-]+\/)*[\w][\w.-]*\.(?:png|jpg|webp))$/.exec(url.pathname)?.[1];
}

// Exercise a subset of missing WebView 101 JS features in a modern Chromium
// context. This does not emulate the original engine's CSS or rendering.
function legacyJs() {
  for (const [target, names] of [
    [AbortSignal, ["any", "timeout"]], [Promise, ["withResolvers"]], [Object, ["groupBy"]],
    [Map, ["groupBy"]], [URL, ["canParse"]], [Element.prototype, ["checkVisibility"]],
    [Array.prototype, ["toSorted", "toReversed", "toSpliced", "with", "findLast", "findLastIndex"]],
    [HTMLElement.prototype, ["inert", "showPopover", "hidePopover", "togglePopover"]]
  ]) for (const name of names) Reflect.deleteProperty(target, name);
  for (const target of [Element.prototype, Document.prototype, DocumentFragment.prototype]) {
    for (const name of ["querySelector", "querySelectorAll", "closest", "matches"]) {
      const native = target[name];
      if (!native) continue;
      target[name] = function (selector) {
        if (String(selector).includes(":has(")) throw new DOMException("Unsupported :has selector", "SyntaxError");
        return native.call(this, selector);
      };
    }
  }
}

async function exercise(browser, files, run) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 846 }, isMobile: true, hasTouch: true,
    locale: "zh-CN", offline: true, serviceWorkers: "block"
  });
  const errors = [], workers = [], offlineApi = {};
  await context.route("**/*", route => {
    const request = route.request(), url = new URL(request.url());
    const name = bundledPath(url, request);
    if (name && files.has(name)) {
      return route.fulfill({
        body: files.get(name), contentType: MIME[name.split(".").at(-1)],
        headers: { "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
          ...(name === "index.html" ? { "Content-Security-Policy": CSP } : {}) }
      });
    }
    if (url.origin === ORIGIN && request.method() === "GET" &&
        ["/api/auth/get-session", "/api/skland/accounts"].includes(url.pathname)) {
      offlineApi[url.pathname] = (offlineApi[url.pathname] || 0) + 1;
    } else errors.push("Unexpected or missing resource: " + request.method() + " " + url.pathname);
    return route.abort("internetdisconnected");
  });
  await context.addInitScript(legacyJs);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("worker", worker => workers.push(worker.url()));
  const button = name => page.getByRole("button", { name, exact: true });
  const nav = page.locator("#rm-ef-nav");
  const open = async pathname => {
    await page.goto(ORIGIN + pathname, { waitUntil: "domcontentloaded" });
    await page.locator('body[data-app-hydrated="true"] #rm-ef-nav').waitFor();
  };
  const go = async pathname => {
    const link = nav.locator('a[href="' + pathname + '"]');
    await link.click();
    await nav.locator('a[aria-current="page"][href="' + pathname + '"]').waitFor();
    assert.equal(new URL(page.url()).pathname, pathname);
  };
  const stored = key => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const waitStored = key => page.waitForFunction(k => !!localStorage.getItem(k), key, { timeout: 30000 });
  const workerAction = async (type, action) => {
    const [worker] = await Promise.all([
      page.waitForEvent("worker", worker => worker.url().startsWith(ORIGIN + "/.riic-endfield/assets/" + type + ".worker-")),
      action()
    ]);
    return worker.url();
  };

  const back = async () => assert.equal(await page.evaluate(() => window[Symbol.for("riic.endfield.ui")].back()), true);
  async function exerciseChecklist(expected) {
    const before = await stored(WORKSPACE), saved = await stored(RESULT);
    const workerCount = workers.length;
    await button("详细报告").click();
    await button("排班图").click();
    const preview = page.locator(".rm-picture");
    const image = preview.locator(".rm-image-area img");
    await image.waitFor();
    await image.evaluate(node => node.decode());
    const text = preview.locator("textarea");
    const original = await text.inputValue();
    const originalUrl = await image.getAttribute("src");
    const point = await image.evaluate(img => {
      const body = img.closest(".ef-dialog-body");
      body.scrollTop = body.scrollHeight;
      const r = img.getBoundingClientRect(), box = body.getBoundingClientRect();
      const x = r.left + r.width * 0.72, y = Math.min(r.bottom - 45, box.top + box.height * 0.75);
      return { x, y, relativeX: (x - r.left) / r.width, relativeY: (y - r.top) / r.height };
    });
    await page.touchscreen.tap(point.x, point.y);
    await preview.locator('.rm-image-area button[aria-pressed="true"]').waitFor();
    const drift = await image.evaluate((img, p) => {
      const r = img.getBoundingClientRect();
      return Math.hypot(r.left + p.relativeX * r.width - p.x, r.top + p.relativeY * r.height - p.y);
    }, point);
    assert(drift < 3, "Zoom moved the selected slot by " + drift + "px");
    await back();
    await preview.locator('.rm-image-area button[aria-pressed="false"]').waitFor();
    await button("换班清单").click();
    const groups = preview.locator(".rm-handovers section");
    const times = [...new Set([0, ...expected.map(room => room.hour)])].sort((a, b) => a - b);
    const labels = times.map(value => String(value).padStart(2, "0") + ":00");
    assert.deepEqual(await groups.locator("h3").allTextContents(), labels);
    for (const [index, hour] of times.entries()) {
      const rows = await groups.nth(index).locator(".rm-handover").allTextContents();
      const rooms = hour ? expected.filter(room => room.hour === hour) : expected;
      assert.equal(rows.length, rooms.length);
      for (const [i, room] of rooms.entries()) {
        const shift = hour ? "b" : "a";
        assert(rows[i].includes(shift.toUpperCase() + "　" + labels[index]));
        for (const name of room[shift].filter(Boolean)) assert(rows[i].includes(name));
      }
    }
    const checks = preview.getByRole("checkbox");
    assert.equal(await checks.count(), expected.length * 2);
    assert(await button("清除勾选").isDisabled());
    await checks.first().check();
    const marked = await text.inputValue();
    assert.equal(marked.match(/^\[x\] /gm)?.length, 1);
    assert.equal(marked.match(/^\[ \] /gm)?.length, expected.length * 2 - 1);
    assert(!marked.includes("riic:") && !marked.includes("sklandRoster"));
    await context.grantPermissions([], { origin: ORIGIN });
    assert.equal(await page.evaluate(async () => (await navigator.permissions.query({name:"clipboard-write"})).state), "denied");
    await button("复制清单").click();
    await preview.getByRole("alert").waitFor();
    assert(await text.isVisible());
    assert.equal(await text.inputValue(), marked);
    await button("按设施").click();
    assert.equal(await image.getAttribute("src"), originalUrl);
    assert.equal(await text.inputValue(), original);
    await button("换班清单").click();
    assert(await checks.first().isChecked());
    await button("清除勾选").click();
    assert.equal(await preview.getByRole("checkbox", { checked: true }).count(), 0);
    await button("撤销清除").click();
    assert.equal(await text.inputValue(), marked);
    assert(await checks.first().isChecked());
    await button("清除勾选").click();
    await checks.last().check();
    assert.equal(await button("撤销清除").count(), 0);
    assert.equal(await preview.getByRole("checkbox", { checked: true }).count(), 1);
    await back();
    await preview.waitFor({ state: "hidden" });
    await button("排班图").click();
    await button("换班清单").click();
    assert.equal(await checks.count(), expected.length * 2);
    assert.equal(await preview.getByRole("checkbox", { checked: true }).count(), 0);
    await back();
    await preview.waitFor({ state: "hidden" });
    await back();
    await page.locator(".ef-report-body").waitFor({ state: "hidden" });
    assert.equal(workers.length, workerCount);
    assert.deepEqual(await stored(WORKSPACE), before);
    assert.deepEqual(await stored(RESULT), saved);
    return { shifts: expected.length * 2, time_groups: times.length, zoom_error_px: +drift.toFixed(2),
      denied_copy_fallback: true, undo_clear: true, no_new_worker: true, session_marks_cleared: true };
  }
  async function exercisePicture(mode, expected) {
    const automatic = mode === "自动排班";
    const before = await stored(WORKSPACE), saved = await stored(RESULT);
    await button("详细报告").click();
    const report = page.locator(".ef-report-body");
    await report.waitFor();
    await button("排班图").click();
    const dialog = page.getByRole("dialog", { name: "排班图预览" });
    const image = dialog.locator("img");
    await image.waitFor();
    const text = await dialog.locator("textarea").inputValue();
    assert(text.startsWith("帝江号排班 · " + mode));
    const assigned = expected.flatMap(room => [...room.a, ...room.b]).filter(Boolean);
    assert(assigned.length > 0);
    for (const name of roster.map(op => op.name)) {
      assert.equal(text.includes(name), assigned.includes(name), "Roster mismatch in " + mode + " image for " + name);
    }
    for (const room of expected) {
      const hour = String(room.hour).padStart(2, "0") + ":00";
      assert(text.includes("00:00 – " + hour) && text.includes(hour + " – 24:00"));
    }
    assert(!text.includes("riic:") && !text.includes("sklandRoster"));
    const [png] = await Promise.all([page.waitForEvent("download"), button("保存图片").click()]);
    assert.equal(png.suggestedFilename(), "endfield-schedule.png");
    const bytes = fs.readFileSync(await png.path());
    assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert(bytes.length > 4096 && bytes.length <= 8 * 1024 * 1024);
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    // Offline CSP deliberately forbids fetch(blob:). Decode the downloaded
    // bytes and compare their pixels against the actual on-screen image.
    const preview = await image.evaluate(async (node, encoded) => {
      await node.decode();
      const file = new Image();
      file.src = "data:image/png;base64," + encoded;
      await file.decode();
      const canvas = document.createElement("canvas");
      canvas.width = file.naturalWidth;
      canvas.height = file.naturalHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const pixels = image => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      };
      const shown = pixels(node), saved = pixels(file);
      return [node.naturalWidth, node.naturalHeight, shown.every((value, i) => value === saved[i])];
    }, bytes.toString("base64"));
    assert.deepEqual(preview, [width, height, true], "Preview must match the saved file");
    assert(width === 1080 && height > width);
    await png.delete();
    await back();
    await dialog.waitFor({ state: "hidden" });
    assert(await report.isVisible(), "Back must retain the detailed report");
    await back();
    await report.waitFor({ state: "hidden" });
    assert.deepEqual(await stored(WORKSPACE), before);
    assert.deepEqual(await stored(RESULT), saved);
    return { automatic, assigned: assigned.length, width, height, bytes: bytes.length };
  }
  let roster, auto, solverUrl, draft;
  await run("empty-roster", async () => {
    await open("/");
    await waitStored(WORKSPACE);
    const before = await stored(WORKSPACE);
    assert.deepEqual(before.operators, []);
    const generate = button("生成排班");
    await generate.waitFor();
    assert(await generate.isDisabled(), "An empty roster must disable scheduling");
    await generate.evaluate(node => node.click());
    assert.deepEqual(await stored(WORKSPACE), before);
    assert.equal(await stored(RESULT), null);
    assert.equal(workers.length, 0);
  });
  const editor = page.getByRole("dialog", { name: "我的干员" });
  await run("empty-roster-export", async () => {
    const before = await stored(WORKSPACE);
    await button("编辑名单").click();
    const save = editor.locator(".ef-dialog-footer button.ef-action--dark");
    await save.waitFor({ state: "attached" });
    assert((await save.textContent()).includes("导出名单"));
    assert(await save.isDisabled(), "Do not offer a roster file that cannot be imported");
    assert(await button("完成").isEnabled());
    assert.deepEqual(await stored(WORKSPACE), before);
  });
  await run("roster", async () => {
    await button("全精4 · 技能全解锁").click();
    await page.getByRole("menuitem", { name: /补齐全部干员并升级/ }).click();
    await button("完成").click();
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).operators.length > 0, WORKSPACE);
    roster = (await stored(WORKSPACE)).operators;
    assert(roster.every(op => op.name && op.elite === 4));
    assert.equal(new Set(roster.map(op => op.name)).size, roster.length);
    return { operators: roster.length };
  });
  await run("roster-download", async () => {
    const before = await stored(WORKSPACE);
    await button("编辑名单").click();
    const [file] = await Promise.all([page.waitForEvent("download"), button("导出名单").click()]);
    assert.equal(file.suggestedFilename(), "endfield-roster.json");
    assert.deepEqual(JSON.parse(fs.readFileSync(await file.path(), "utf8")), { operators: roster });
    await button("完成").click();
    await editor.waitFor({ state: "hidden" });
    assert.deepEqual(await stored(WORKSPACE), before);
    return { exported: roster.length };
  });
  await run("auto-worker", async () => {
    solverUrl = await workerAction("solver", () => button("生成排班").click());
    await waitStored(RESULT);
    auto = (await stored(RESULT)).result;
    assert.equal(auto.verification.ok, true);
    assert.deepEqual(auto.verification.errors, []);
    assert(auto.rooms.length && auto.rooms.every(room => !room.single));
    assert(Object.values(auto.scores).some(value => value > 0));
    const names = [auto.center, ...auto.rooms].flatMap(room => [...room.a, ...room.b]).filter(Boolean);
    assert(names.length > 0 && names.every(name => roster.some(op => op.name === name)));
    assert.equal(new Set(names).size, names.length);
    return { revision: auto.revision, worker: path.basename(solverUrl), facilities: auto.rooms.length + 1, assigned: names.length };
  });
  await run("invalid-worker-input", async () => {
    // Use the exact module requested by the UI. The UI blocks this input, so
    // also post it to a separate instance to verify the worker's own refusal.
    const before = await stored(WORKSPACE), cache = await stored(RESULT);
    const message = await page.evaluate(async ({ url, input }) => {
      const worker = new Worker(url, { type: "module" });
      try {
        return await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error("Worker did not reject empty roster")), 10000);
          worker.onerror = () => reject(Error("Worker failed to load"));
          worker.onmessage = ({ data }) => {
            if (data.type === "progress") return;
            clearTimeout(timer);
            resolve(data);
          };
          worker.postMessage({ input: { ...input, operators: [] } });
        });
      } finally { worker.terminate(); }
    }, { url: solverUrl, input: before });
    assert.equal(message.type, "error");
    assert.match(message.error, /^\[roster\]/);
    assert.deepEqual(await stored(WORKSPACE), before);
    assert.deepEqual(await stored(RESULT), cache);
    return { rejection: message.error, cache_preserved: true };
  });
  await run("auto-image", () => exercisePicture("自动排班", [auto.center, ...auto.rooms]));
  await run("auto-checklist", () => exerciseChecklist([auto.center, ...auto.rooms]));
  await run("direct-image", async () => {
    const languages = ["zh-CN", "zh-TW", "en"];
    const before = await stored(WORKSPACE), saved = await stored(RESULT);
    for (const lang of languages) {
      // After a picker or process restart the report locales must also load
      // when no other page has been visited in this document.
      await open("/backup?ui_locale=" + lang);
      await page.locator(".rm-picture-trigger").click();
      await page.locator(".rm-picture img").waitFor();
      const sheet = await page.locator(".rm-picture textarea").inputValue();
      assert(sheet.length > 80 && sheet.includes("00:00") && sheet.includes("24:00"));
      assert.doesNotMatch(sheet, /(?:Results|EndfieldGameData|Game)\./);
      assert.equal(await page.locator("html").getAttribute("lang"), lang);
      assert.deepEqual(await stored(WORKSPACE), before);
      assert.deepEqual(await stored(RESULT), saved);
      await back();
      await page.locator(".rm-picture").waitFor({ state: "hidden" });
    }
    await open("/?ui_locale=zh-CN");
    return { languages, verified_result_preserved: true };
  });
  const review = page.locator(".rm-review");
  const importButton = page.locator("[data-rm-import]");
  const choose = value => page.locator('.rm-transfer input[type="file"]').setInputFiles({
    name: "transfer.json", mimeType: "application/json",
    buffer: Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value))
  });
  await run("failed-save-preserves-result", async () => {
    await open("/backup");
    const before = await stored(WORKSPACE), saved = await stored(RESULT);
    assert.deepEqual(saved.result, auto);
    await choose({ ...before, operators: before.operators.slice(0, 2) });
    await page.locator('input[value="restore"]').check();
    // Deny only the workspace write. An unguarded cache invalidation would
    // succeed here and destroy the valid result from the old configuration.
    await page.evaluate(key => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (this === localStorage && name === key) throw new DOMException("Full", "QuotaExceededError");
        write.call(this, name, value);
      };
    }, WORKSPACE);
    await importButton.click();
    await page.locator(".rm-import-result strong").filter({ hasText: "仅在当前页面生效" }).waitFor();
    assert.deepEqual(await stored(WORKSPACE), before);
    assert.deepEqual(await stored(RESULT), saved);
    await open("/");
    await button("详细报告").waitFor();
    assert.deepEqual(await stored(WORKSPACE), before);
    assert.deepEqual(await stored(RESULT), saved);
    return { before: before.operators.length, attempted: 2, previous_result_recovered: true };
  });
  await run("manual-worker", async () => {
    await go("/manual");
    await button("使用当前双班结果").click();
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).manual?.length > 0, WORKSPACE);
    const copied = (await stored(WORKSPACE)).manual;
    assert.equal(copied.length, auto.rooms.length + 1);
    for (const room of copied) {
      const source = room.key === "中枢" ? auto.center : auto.rooms.find(r => r.key === room.key);
      for (const key of ["a", "b", "hour"]) assert.deepEqual(room[key], source[key]);
    }
    const room = copied.find(room => room.key !== "中枢" && room.a.some(Boolean));
    const index = room.a.findIndex(Boolean), slot = room.key + ":a:" + index;
    await page.locator('[data-manual-slot="' + slot + '"]').click();
    const url = await workerAction("solver", () => button("清空工位").click());
    await page.waitForFunction(([k, name, i]) =>
      JSON.parse(localStorage.getItem(k)).manual.find(r => r.key === name).a[i] === "", [WORKSPACE, room.key, index]);
    await button("详细报告").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText(/手动方案评估/).waitFor();
    await dialog.getByText(/人员、工位与产出重算校验通过/).waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    draft = await stored(WORKSPACE);
    assert.deepEqual(draft.operators, roster);
    assert.equal(await stored(RESULT), null, "Stale automatic results must be invalidated");
    return { worker: path.basename(url), verified: true, cleared_slot: slot };
  });
  await run("manual-image", () => exercisePicture("手动排班", draft.manual));
  await run("manual-checklist", () => exerciseChecklist(draft.manual));
  await run("persistence", async () => {
    await page.reload();
    await page.locator("[data-manual-slot]").first().waitFor();
    await button("详细报告").waitFor();
    assert.deepEqual(await stored(WORKSPACE), draft);
    for (const room of draft.manual) {
      for (const shift of ["a", "b"]) {
        for (const [i, name] of room[shift].entries()) {
          const slot = page.locator('[data-manual-slot="' + room.key + ':' + shift + ':' + i + '"]');
          assert((await slot.getAttribute("aria-label")).endsWith(name || "选择干员"));
        }
      }
    }
    return { operators: draft.operators.length, facilities: draft.manual.length };
  });
  await run("simulation-worker", async () => {
    await page.getByRole("tab", { name: "模拟回放" }).click();
    const url = await workerAction("simulation", () => button("展示模拟结果").click());
    const chart = page.locator("#moodCharts");
    await chart.getByText(/总控中枢 · 心情/).waitFor();
    await chart.getByText(/总控中枢 · 产率/).waitFor();
    const timeline = await chart.innerText();
    assert(timeline.includes("24h") && [...draft.manual[0].a, ...draft.manual[0].b].some(name => name && timeline.includes(name)));
    assert.equal(new URL(page.url()).searchParams.get("view"), "simulation");
    assert.deepEqual(await stored(WORKSPACE), draft);
    return { worker: path.basename(url), hours: 24 };
  });
  const replay = page.locator(".rm-replay-bar");
  const showTime = async value => {
    await page.waitForFunction(when =>
      document.querySelector(".rm-replay-bar output")?.textContent.endsWith(" " + when + " / 24h") &&
      document.querySelector("#showResultBtn:enabled") !== null, value);
  };
  const simulations = () => workers.filter(url => url.includes("/simulation.worker-")).length;
  await run("replay-controls", async () => {
    await showTime("24h");
    assert(await button("跳到结束").isDisabled());
    await button("后退一小时").click();
    await showTime("23h");
    await button("跳到开始").click();
    await showTime("0s");
    assert(await button("后退一小时").isDisabled());
    await button("前进一小时").click();
    await showTime("1h");
    await button("跳到结束").click();
    await showTime("24h");
    await button("后退一小时").click();
    await showTime("23h");
    assert.equal(simulations(), 1, "Seeking must reuse the original worker");
    assert.deepEqual(await stored(WORKSPACE), draft);
    return { jumps: 5 };
  });
  await run("replay-resume", async () => {
    await go("/skills");
    await page.locator(".ef-roster-grid--skills article").first().waitFor();
    await go("/manual");
    await page.getByRole("tab", { name: "模拟回放" }).click();
    const resume = button("继续回放 · 23h");
    await resume.waitFor();
    assert.equal(simulations(), 1, "Navigation must not restart the worker");
    assert.equal(await replay.count(), 0);
    await workerAction("simulation", () => resume.click());
    await showTime("23h");
    assert.equal(simulations(), 2);
    assert.deepEqual(await stored(WORKSPACE), draft);
    return { restored: "23h", worker_started_by_user: true };
  });
  await run("replay-reset", async () => {
    await button("重置模拟").click();
    await replay.waitFor({ state: "hidden" });
    await page.getByRole("tab", { name: "编辑排班" }).click();
    await page.locator("[data-manual-slot]").first().waitFor();
    await page.getByRole("tab", { name: "模拟回放" }).click();
    await page.waitForSelector("#showResultBtn:enabled");
    assert.equal(await button("展示模拟结果").count(), 1);
    assert.equal(simulations(), 2);
    assert.deepEqual(await stored(WORKSPACE), draft);
  });
  await run("skills", async () => {
    await go("/skills");
    const cards = page.locator(".ef-roster-grid--skills article");
    await cards.first().waitFor();
    const count = await cards.count();
    assert(count >= roster.length);
    const search = page.getByLabel("搜索干员或技能", { exact: true });
    await search.fill(roster[0].name);
    await page.waitForFunction(n => document.querySelectorAll(".ef-roster-grid--skills article").length < n, count);
    assert((await cards.first().innerText()).includes(roster[0].name));
    await search.fill("");
    await cards.nth(count - 1).waitFor({ state: "attached" });
    return { operators: count };
  });
  await run("skills-reading", async () => {
    const initial = page.viewportSize();
    const cards = page.locator(".ef-roster-grid--skills article[data-operator-id]");
    const target = cards.nth(19); // right-hand card when the grid is two columns
    await target.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const key = await target.evaluate(node => {
      const area = node.closest("[data-app-scroll-area]");
      area.scrollTop += node.getBoundingClientRect().top - area.getBoundingClientRect().top - 8;
      return node.dataset.operatorId;
    });
    const check = async () => {
      await page.waitForFunction(id => {
        const node = [...document.querySelectorAll(".ef-roster-grid--skills article")]
          .find(n => n.dataset.operatorId === id && n.getClientRects().length);
        if (!node) return false;
        const top = node.closest("[data-app-scroll-area]").getBoundingClientRect().top;
        return Math.abs(node.getBoundingClientRect().top - top - 8) < 3;
      }, key);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const error = await target.evaluate(node => Math.abs(node.getBoundingClientRect().top -
        node.closest("[data-app-scroll-area]").getBoundingClientRect().top - 8));
      assert(error < 3, "The original Wiki card lost its reading position");
      return +error.toFixed(2);
    };
    await check();
    try {
      await go("/manual");
      await page.setViewportSize({ width: initial.height, height: initial.width });
      await go("/skills");
      const landscape = await check();
      await page.setViewportSize(initial);
      const portrait = await check();
      await go("/manual");
      await page.evaluate(() => {
        document.documentElement.dataset.efText = "extra";
        document.documentElement.style.setProperty("-webkit-text-size-adjust", "200%", "important");
      });
      await go("/skills");
      const large = await check();
      return { landscape_error_px: landscape, portrait_error_px: portrait, large_text_error_px: large };
    } finally {
      await page.setViewportSize(initial);
      await page.evaluate(() => {
        delete document.documentElement.dataset.efText;
        document.documentElement.style.removeProperty("-webkit-text-size-adjust");
      });
    }
  });
  await run("navigation", async () => {
    await go("/skland");
    await page.getByText("登录森空岛", { exact: true }).first().waitFor();
    await go("/");
    await button("生成排班").waitFor();
    await open("/roster");
    await page.getByRole("dialog", { name: "我的干员" }).waitFor();
    await button("完成").click();
    await open("/step");
    await button("展示模拟结果").waitFor();
    assert.equal(new URL(page.url()).pathname, "/manual");
    assert.equal(new URL(page.url()).searchParams.get("view"), "simulation");
    assert.deepEqual(await stored(WORKSPACE), draft);
  });
  await run("locales", async () => {
    for (const [lang, route, action] of [["en", "/", "Generate schedule"], ["zh-TW", "/manual", "編輯名單"], ["zh-CN", "/", "生成排班"]]) {
      await open(route + "?ui_locale=" + lang);
      await button(action).waitFor();
      assert.equal(await page.locator("html").getAttribute("lang"), lang);
      assert.deepEqual(await stored(WORKSPACE), draft);
    }
    return { languages: ["en", "zh-TW", "zh-CN"] };
  });
  const verifyDraft = async () => assert.deepEqual(await stored(WORKSPACE), draft);
  async function download(row, expected) {
    const [file] = await Promise.all([
      page.waitForEvent("download"), page.locator(".rm-transfer-list button").nth(row).click()
    ]);
    assert.equal(file.suggestedFilename(), "endfield-" + expected + ".json");
    const data = fs.readFileSync(await file.path());
    await file.delete();
    return JSON.parse(data.toString("utf8"));
  }
  await run("offline-access", async () => {
    const shell = await page.locator("#rm-ef-head").elementHandle();
    await go("/skland");
    await page.locator(".rm-access-offline").waitFor();
    assert.equal(await page.locator('input[type="password"]').count(), 0);
    await page.locator(".rm-access-local button").click();
    await page.getByRole("dialog", { name: "我的干员" }).waitFor();
    await back();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await verifyDraft();
    await go("/manual");
    await page.locator("[data-manual-slot]").first().waitFor();
    assert(await shell.evaluate(node => node === document.querySelector("#rm-ef-head")),
      "Changing tabs must not reset account and storage providers");
    await shell.dispose();
    await verifyDraft();
    return { offline: true, editor_opened: true, same_shell: true };
  });
  await run("roster-vacancy", async () => {
    const name = draft.manual.flatMap(room => [...room.a, ...room.b]).find(Boolean);
    assert(name, "Expected one assigned operator");
    await go("/manual");
    await button("编辑名单").click();
    const editor = page.getByRole("dialog", { name: "我的干员" });
    await editor.locator(".ef-roster-own").first().waitFor();
    const toggle = editor.locator(".ef-roster-own").and(editor.locator('[aria-label*="' + name + '"]'));
    await toggle.click();
    await page.locator(".rm-roster-review").waitFor();
    assert((await review.innerText()).includes(name));
    await back();
    await review.waitFor({ state: "hidden" });
    assert(await editor.isVisible(), "Back must only close the confirmation");
    await button("完成").click();
    await editor.waitFor({ state: "hidden" });
    await page.reload();
    await page.locator("[data-manual-slot]").first().waitFor();
    await verifyDraft();
    return { assigned_operator_preserved: true };
  });
  let setup;
  await run("transfer-export", async () => {
    await open("/backup");
    setup = await download(0, "workspace");
    assert.deepEqual(setup, draft);
    assert(!("rosterSource" in setup || "sklandRoster" in setup));
    assert.deepEqual(await download(1, "roster"), { operators: draft.operators });
    assert(await page.locator(".rm-transfer-list button").last().isDisabled());
    await verifyDraft();
    return { operators: setup.operators.length, manual_facilities: setup.manual.length };
  });
  await run("transfer-rejection", async () => {
    const cases = [
      [Buffer.from([255,254]), "读取文件失败"], [Buffer.from('{"version":'), "无法读取 JSON"],
      [auto, "仅供查看"], [{ operators: [] }, "没有干员"],
      [{ ...setup, options: {} }, "无法保留"], [{ ...setup, unknown: true }, "无法保留"],
      [Buffer.alloc(8 * 1024 * 1024 + 1), "不超过 8 MB"]
    ];
    for (const [file, expected] of cases) {
      await choose(file);
      await page.locator(".rm-transfer [role=alert]").filter({ hasText: expected }).waitFor();
      assert.equal(await review.count(), 0);
      await verifyDraft();
    }
    assert.equal(await stored(RESULT), null);
    return { rejected: cases.length, saved_copy_unchanged: true };
  });
  await run("transfer-restore", async () => {
    const small = { version: setup.version, operators: setup.operators.slice(0, 2), options: setup.options };
    await choose(small);
    assert(await page.locator('input[value="add"]').isChecked());
    assert(await importButton.isDisabled(), "Adding existing people must not alter training");
    await page.locator('input[value="restore"]').check();
    await back();
    await review.waitFor({ state: "hidden" });
    await verifyDraft();
    await choose(small);
    await page.locator('input[value="restore"]').check();
    await importButton.click();
    await page.locator(".rm-import-result strong").filter({ hasText: "已应用配置 · 已保存到本机" }).waitFor();
    assert.deepEqual(await stored(WORKSPACE), small);
    await page.locator(".rm-import-result button").click();
    await page.locator(".rm-import-result strong").filter({ hasText: "已撤销导入 · 已保存到本机" }).waitFor();
    await verifyDraft();
    assert.equal(await stored(RESULT), null);
    await page.reload();
    await page.locator(".rm-transfer").waitFor();
    await verifyDraft();
    return { confirmed_replace: true, undo_survived_reload: true };
  });
  await run("mobile-history", async () => {
    await page.locator("[data-endfield-mobile-navigation]").click();
    await page.locator('.rm-drawer a[href="/mobile"]').click();
    const notes = page.locator(".rm-view-notes");
    await notes.waitFor();
    assert.equal(await page.locator(".rm-notes").count(), 0);
    const position = await page.evaluate(() => history.state.__TSR_index);
    assert(Number.isInteger(position));
    const source = page.locator("#rm-ef-source");
    assert.equal(await source.inputValue(), "auto");
    for (let i = 0; i < 3; i++) {
      const selected = ["github", "site", "auto"][i];
      await source.selectOption(selected);
      await notes.click();
      await page.locator(".rm-notes details[open]").first().waitFor();
      assert.equal(new URL(page.url()).searchParams.get("notes"), "true");
      if (i === 1) await page.goBack();
      else await page.locator(".rm-update-back").click();
      await notes.waitFor();
      assert.equal(await source.inputValue(), selected);
      assert.equal(await page.locator(".rm-check a").getAttribute("href"),
        "riic-mobile://updates/check" + (selected === "auto" ? "" : "/" + selected));
      assert.equal(await page.evaluate(() => history.state.__TSR_index), position);
    }
    await page.goBack();
    await page.locator(".rm-transfer").waitFor();
    await verifyDraft();
    return { manual_opens: 3, selected_sources_retained: 3, returned_to: new URL(page.url()).pathname };
  });
  await run("offline-switch", async () => {
    const url = page.url();
    await page.locator("#rm-ef-head a").click();
    await page.locator(".rm-switch [data-rm-cancel]").waitFor();
    await back();
    await page.locator(".rm-switch").waitFor({ state: "hidden" });
    assert.equal(page.url(), url);
    await page.locator("[data-endfield-mobile-navigation]").click();
    await page.locator('.rm-drawer a[href^="https://riic.autos/"]').click();
    await page.locator(".rm-switch [data-rm-cancel]").waitFor();
    await back();
    await page.locator(".rm-switch").waitFor({ state: "hidden" });
    assert(await page.locator(".rm-drawer").isVisible());
    await back();
    await page.locator(".rm-drawer").waitFor({ state: "hidden" });
    assert.equal(page.url(), url);
    await verifyDraft();
    return { entry_points: 2, unchanged_route: new URL(url).pathname };
  });
  const oldResult = { version: 1, key: "old", result: { revision: "expired" } };
  await run("stale-cache", async () => {
    await page.evaluate(([key, data]) => localStorage.setItem(key, JSON.stringify(data)), [RESULT, oldResult]);
    await open("/");
    const notice = page.locator(".rm-archive").filter({ hasText: "排班结果已失效" });
    await notice.waitFor();
    assert.equal(await stored(RESULT), null);
    await verifyDraft();
    await go("/skills");
    await go("/");
    await notice.locator("button").click();
    await notice.waitFor({ state: "hidden" });
    await verifyDraft();
    return { removed: "stale cache only", draft_preserved: true };
  });
  await run("archive-recovery", async () => {
    const original = JSON.stringify({ ...draft, extra: "unsupported field" });
    await page.addInitScript(([key, data]) => {
      if (location.pathname !== "/settings" || sessionStorage.getItem("fixture:recovery")) return;
      localStorage.setItem(key, data);
      sessionStorage.setItem("fixture:recovery", "1");
    }, [WORKSPACE, original]);
    const raw = () => page.evaluate(key => localStorage.getItem(key), WORKSPACE);
    await page.goto(ORIGIN + "/settings");
    const screen = page.locator('body[data-app-hydrated="true"] #rm-ef-recovery');
    await screen.waitFor();
    assert.equal(await nav.count(), 0);
    assert.equal(await raw(), original);
    const [file] = await Promise.all([page.waitForEvent("download"), screen.locator(".rm-original").click()]);
    const bytes = fs.readFileSync(await file.path());
    assert.equal(file.suggestedFilename(), "endfield-storage-backup.json");
    assert.deepEqual(JSON.parse(bytes), { raw: original });
    await file.delete();
    await screen.locator('a[href="/backup"]').click();
    const upload = buffer => screen.locator('input[type="file"]').setInputFiles({
      name: "original.json", mimeType: "application/json", buffer
    });
    for (const wrong of [{ raw: "mismatch" }, { raw: original, extra: true }]) {
      await upload(Buffer.from(JSON.stringify(wrong)));
      await screen.locator("[role=alert]").waitFor();
      assert.equal(await screen.locator(".rm-restore").count(), 0);
      assert.equal(await raw(), original);
    }
    await upload(bytes);
    const restore = screen.locator(".rm-restore");
    await restore.waitFor();
    assert(await restore.isDisabled());
    await screen.locator('input[type="checkbox"]').check();
    assert.equal(await raw(), original);
    await page.goBack();
    await screen.locator('a[href="/backup"]').click();
    assert.equal(await restore.count(), 0, "Returning to recovery requires a new check");
    await upload(bytes);
    await restore.waitFor();
    assert(await restore.isDisabled());
    await screen.locator('input[type="checkbox"]').check();
    await restore.click();
    await nav.waitFor();
    await verifyDraft();
    await open("/manual");
    await page.locator("[data-manual-slot]").first().waitFor();
    await verifyDraft();
    return { raw_exported: true, mismatches_rejected: 2, consent_reset: true, verified_after_restart: true };
  });
  await run("archive-conflict", async () => {
    const newer = JSON.stringify({ ...draft, extra: "updated externally" });
    // Force transient denial and changes during the provider's second read,
    // before storage listeners would normally see an external change.
    await page.addInitScript(([key, result, initial, saved, other]) => {
      const mode = new URL(location.href).searchParams.get("storage-test");
      if (!mode) return;
      localStorage.setItem(key, mode === "denied" ? other : initial);
      localStorage.setItem(result, saved);
      const get = Storage.prototype.getItem;
      let reads = 0;
      Storage.prototype.getItem = function (name) {
        if (this === localStorage && name === key) {
          reads++;
          if (mode === "denied" && reads === 1) throw new DOMException("Read denied", "SecurityError");
          if (reads === Number(mode)) localStorage.setItem(key, other);
        }
        return get.call(this, name);
      };
    }, [WORKSPACE, RESULT, JSON.stringify(draft), JSON.stringify(oldResult), newer]);
    for (const mode of ["denied", "2", "3"]) {
      await page.goto(ORIGIN + "/settings?storage-test=" + mode);
      await page.locator('body[data-app-hydrated="true"] #rm-ef-conflict').waitFor();
      assert.equal(await nav.count(), 0);
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
      assert.equal(await page.evaluate(key => localStorage.getItem(key), WORKSPACE), newer);
      assert.deepEqual(await stored(RESULT), oldResult);
    }
    return { denied_and_concurrent_reads: 3, original_and_cache_preserved: true };
  });
  await run("offline-isolation", async () => {
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    assert.deepEqual(errors, []);
    return { offline_requests_blocked: offlineApi, workers_started: workers.length };
  });
}

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    report: { type: "string" }, "candidate-sha": { type: "string" }, "web-root": { type: "string" }
  } });
  assert.equal(positionals.length, 1, "Supply an APK or unpacked assets/endfield directory");
  const report = { status: "FAILED", candidate_sha: null, cases: REQUIRED.map(id => ({ id, status: "unexecuted" })) };
  const expected = values["candidate-sha"]?.toLowerCase();
  const run = async (id, test) => {
    const item = report.cases.find(c => c.id === id);
    assert.equal(item?.status, "unexecuted", "Unexpected or duplicate test " + id);
    const start = Date.now();
    try {
      item.evidence = await test();
      item.status = "passed";
    } catch (error) {
      item.status = "failed";
      item.error = error.message.slice(0, 1200);
      throw error;
    } finally { item.elapsed_ms = Date.now() - start; }
  };
  let browser, checker;
  try {
    const root = path.resolve(__dirname, "..");
    const web = [values["web-root"] || process.env.RIIC_WEB_ROOT].filter(Boolean);
    if (!web.length) web.push(path.resolve(root, "../.."), path.resolve(root, "../RIIC-Web"));
    const webRoot = web.find(dir => fs.existsSync(path.join(dir, "scripts/check-required-results.mjs")));
    assert(webRoot, "Provide --web-root or RIIC_WEB_ROOT for check-required-results.mjs");
    checker = await import(pathToFileURL(path.resolve(webRoot, "scripts/check-required-results.mjs")).href);
    const input = candidate(positionals[0]);
    report.candidate_sha = input.sha;
    report.candidate_type = input.kind;
    report.client_sha256 = input.clientSha;
    if (expected !== undefined) assert.equal(input.sha, expected, "Wrong candidate SHA-256");
    assert(input.entries.has("index.html"), "Missing packaged Endfield index.html");
    const { chromium } = require(process.env.RIIC_PLAYWRIGHT || require.resolve("playwright", { paths: [webRoot, root] }));
    browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL, headless: true });
    report.browser = { chromium: browser.version(), offline: true, legacy_js_probes: true };
    await exercise(browser, input.entries, run);
    assert(REQUIRED.length > 0 && report.cases.every(c => c.status === "passed"), "Incomplete regression run");
    report.status = "PASSED";
  } catch (error) {
    report.error = error.message.slice(0, 1200);
  } finally {
    await browser?.close();
  }
  const count = status => report.cases.filter(c => c.status === status).length;
  report.passed = count("passed");
  report.failed = count("failed");
  report.skipped = count("skipped");
  report.unexecuted = count("unexecuted");
  report.executed = report.passed + report.failed;
  if (checker) {
    report.gate = checker.verifyRequiredResults({ report: checker.parseTestReport(JSON.stringify(report)),
      requiredIds: REQUIRED, expectedCandidateSha: expected || report.candidate_sha });
    if (!report.gate.ok) report.status = "FAILED";
  }
  if (report.status !== "PASSED") process.exitCode = 1;
  const json = JSON.stringify(report, null, 2) + "\n";
  if (values.report) {
    assert(/\.json$/i.test(values.report), "Report must be a JSON file");
    fs.mkdirSync(path.dirname(values.report), { recursive: true });
    fs.writeFileSync(values.report, json);
  }
  process.stdout.write(json);
}

module.exports = { candidate, bundledPath, legacyJs, ORIGIN, WORKSPACE, RESULT, MIME, CSP };
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
