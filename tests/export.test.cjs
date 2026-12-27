const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const script = new vm.Script(readFileSync(join(__dirname, "../assets/export.js"), "utf8"));
const origin = "https://riic.autos";
const endfield = "https://dj.riic.autos";
const schedule = "endfield-schedule.png";
// A single opaque grey pixel.
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGOor6//DwAFewJ94ITM6gAAAABJRU5ErkJggg==", "base64");

function page(site = origin, frame = false, active = false) {
  const events = {};
  const reads = [];
  const sent = [];
  const themes = [];
  const classes = new Set();
  const documentElement = { classList: { contains: name => classes.has(name) } };
  class MutationObserver {
    constructor(callback) { this.callback = callback; }
    observe(element, options) {
      assert.equal(element, documentElement);
      assert.deepEqual([...options.attributeFilter], ["class"]);
      listen("class", this.callback);
    }
  }
  const urls = new Set();
  const listen = (key, fn) => { (events[key] ??= []).push(fn); };
  const emit = (key, event) => events[key]?.forEach(fn => fn(event));
  const URL = {
    createObjectURL() {
      const url = "blob:" + site + "/" + urls.size;
      urls.add(url);
      return url;
    },
    revokeObjectURL(url) { urls.delete(url); }
  };
  class Anchor {
    constructor(download, href) {
      this.download = download;
      this.href = href;
      this.clicks = 0;
    }
    click() { this.clicks++; }
  }
  class FileReader {
    readAsDataURL(blob) {
      reads.push(blob.arrayBuffer().then(bytes => {
        this.result = "data:" + blob.type + ";base64," + Buffer.from(bytes).toString("base64");
        this.onload();
      }, () => this.onerror()));
    }
  }
  const window = { addEventListener: listen };
  window.top = frame ? {} : window;
  const context = vm.createContext({
    window, location: { origin: site }, document: { addEventListener: listen, documentElement }, MutationObserver,
    URL, Blob, HTMLAnchorElement: Anchor, FileReader, navigator: { userActivation: { isActive: active } }
  });
  const inject = () => script.runInContext(context);
  const connect = (overrides = {}) => emit("message", {
    data: "riic:export", source: null, isTrusted: true,
    ports: [{ postMessage: value => (value.startsWith("riic:theme:") ? themes : sent).push(value), close() {} }], ...overrides
  });
  const link = (name, blob) => new Anchor(name, URL.createObjectURL(blob));
  return { Anchor, URL, link, connect, inject, sent, reads, emit, events, urls, classes, themes };
}

test("system bars sync on connection, theme changes and port replacement only", () => {
  const p = page();
  p.inject();
  p.inject();
  assert.equal(p.events.class.length, 1);
  p.connect({ isTrusted: false });
  p.classes.add("dark");
  p.emit("class");
  assert.deepEqual(p.themes, []);
  p.connect();
  p.classes.add("hydrated");
  p.emit("class");
  p.classes.delete("dark");
  p.emit("class");
  const next = [];
  p.connect({ ports: [{ postMessage: value => next.push(value) }] });
  p.classes.add("dark");
  p.emit("class");
  assert.deepEqual(p.themes, ["riic:theme:dark", "riic:theme:light"]);
  assert.deepEqual(next, ["riic:theme:light", "riic:theme:dark"]);
  assert.deepEqual(p.sent, []);
});

test("only installs in the top-level production document", () => {
  for (const p of [page(origin + ".example"), page("http://riic.autos"), page(origin, true),
    page(endfield, true), page(endfield + ".example"), page("http://dj.riic.autos")]) {
    assert.equal(p.inject(), false);
    assert.deepEqual(p.events, {});
  }
});

test("detached cycle exports survive immediate revocation and repeat injection", async () => {
  const p = page();
  assert.equal(p.inject(), true);
  assert.equal(p.inject(), true);
  assert.equal(p.events.message.length, 1);
  assert.equal(p.events.click.length, 1);
  p.connect();
  for (const n of [1, 2]) {
    const content = JSON.stringify({ operators: ["可露希尔"], cycle: n });
    const a = p.link(n + ".json", new Blob([content], { type: "application/json;charset=utf-8" }));
    a.click();
    assert.equal(a.clicks, 0);
    p.URL.revokeObjectURL(a.href);
    a.click();
    assert.equal(a.clicks, 1);
  }
  assert.equal(p.urls.size, 0);
  await Promise.all(p.reads);
  assert.equal(p.sent.length, 2);
  for (const item of p.sent) {
    const [name, data] = item.split("\n");
    const json = JSON.parse(Buffer.from(data, "base64").toString());
    assert.deepEqual(json.operators, ["可露希尔"]);
    assert.equal(name, json.cycle + ".json");
  }
});

test("user click on screenshot link preserves bytes and makes the name one line", async () => {
  const p = page();
  p.inject();
  p.connect();
  const bytes = Buffer.from([137, 80, 78, 71, 0, 255]);
  const a = p.link("图片\r\n/x\\y.png", new Blob([bytes], { type: "image/png" }));
  let prevented = false;
  const event = { button: 0, target: { closest: () => a }, preventDefault() { prevented = true; } };
  p.emit("click", { ...event, defaultPrevented: true });
  assert.equal(prevented, false);
  p.emit("click", event);
  assert.equal(prevented, true);
  await Promise.all(p.reads);
  assert.deepEqual(p.sent, ["图片___x_y.png\n" + bytes.toString("base64")]);
});

test("ordinary links, absent channel and untrusted senders leave default clicks intact", () => {
  const p = page();
  p.inject();
  const a = p.link("test.json", new Blob(["{}"]));
  a.click();
  p.connect({ source: {} });
  p.connect({ isTrusted: false });
  p.connect({ data: "other" });
  a.click();
  assert.equal(a.clicks, 2);
  p.connect();
  for (const link of [new p.Anchor("file", origin), p.link("", new Blob()), new p.Anchor("x", "blob:https://example.org/id")]) {
    link.click();
    assert.equal(link.clicks, 1);
  }
  assert.equal(p.reads.length, 0);
});

test("rejects blobs over 8 MiB before reading, and reports read failures", async () => {
  const p = page();
  p.inject();
  p.connect();
  p.link("too-big.png", new Blob([new Uint8Array(8 * 1024 * 1024 + 1)])).click();
  assert.equal(p.reads.length, 0);
  const bad = new Blob();
  bad.arrayBuffer = () => Promise.reject(new Error("read failed"));
  p.link("bad.png", bad).click();
  await Promise.all(p.reads);
  assert.deepEqual(p.sent, ["!size", "!error"]);
});

test("Endfield forwards only the four supported JSON files with active user input", async () => {
  const p = page(endfield, false, true);
  assert.equal(p.inject(), true);
  p.classes.add("dark");
  p.connect();
  assert.deepEqual(p.themes, ["riic:theme:dark"]);
  const expected = [];
  for (const key of ["roster", "workspace", "schedule", "storage-backup"]) {
    const name = "endfield-" + key + ".json";
    const content = JSON.stringify({ key, operators: [{ name: "黎风", elite: 3 }] }, null, 2);
    const a = p.link(name, new Blob([content], { type: "application/json;charset=utf-8" }));
    a.click();
    assert.equal(a.clicks, 0);
    p.URL.revokeObjectURL(a.href);
    expected.push(name + "\n" + Buffer.from(content).toString("base64"));
  }
  await Promise.all(p.reads);
  assert.deepEqual(p.sent, expected);
  assert.equal(p.urls.size, 0);
});

test("Endfield preserves the schedule PNG for both download buttons and links", async () => {
  const p = page(endfield, false, true);
  p.inject();
  p.connect();
  const file = new Blob([png], { type: "image/png" });
  const button = p.link(schedule, file);
  const link = p.link(schedule, file);
  button.click();
  assert.equal(button.clicks, 0);
  p.URL.revokeObjectURL(button.href);
  let prevented = false;
  p.emit("click", { button: 0, target: { closest: () => link }, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  p.URL.revokeObjectURL(link.href);
  await Promise.all(p.reads);
  assert.equal(p.urls.size, 0);
  assert.deepEqual(p.sent, Array(2).fill(schedule + "\n" + png.toString("base64")));
});

test("Endfield rejects unrelated images, MIME swaps and invalid sizes before reading", () => {
  const p = page(endfield, false, true);
  p.inject();
  p.connect();
  const names = ["../" + schedule, schedule + "\n", "endfield-schedule.PNG", "endfield-roster.png",
    "endfield-schedule.json", "endfield-schedule-1.png", "endfield-workspace.png", "endfield-schedule.jpg"];
  const types = ["", "application/json", "text/plain", "image/jpeg", "image/pngx", "image/png;charset=utf-8"];
  for (const name of names) p.link(name, new Blob([png], { type: "image/png" })).click();
  for (const type of types) p.link(schedule, new Blob([png], { type })).click();
  p.link(schedule, new Blob([], { type: "image/png" })).click();
  p.link(schedule, new Blob([new Uint8Array(8 * 1024 * 1024 + 1)], { type: "image/png" })).click();
  assert.equal(p.reads.length, 0);
  assert.deepEqual(p.sent, [...Array(names.length + types.length + 1).fill("!error"), "!size"]);
});

test("Endfield reports a mislabeled PNG instead of silently dropping it at the native gate", async () => {
  const p = page(endfield, false, true);
  p.inject();
  p.connect();
  p.link(schedule, new Blob(["{}"], { type: "image/png" })).click();
  await Promise.all(p.reads);
  assert.deepEqual(p.sent, ["!error"]);
});

test("Endfield rejects unsupported names, MIME types, empty files and oversize before reading", () => {
  const p = page(endfield, false, true);
  p.inject();
  p.connect();
  const json = new Blob(["{}"], { type: "application/json" });
  for (const name of ["../endfield-roster.json", "endfield-roster.json\n", "endfield-workspace.png",
    "arknights-infra-schedule-maa.json", "endfield-secret.json"]) p.link(name, json).click();
  for (const type of ["text/plain", "image/png", "application/jsonp", ""]) {
    p.link("endfield-roster.json", new Blob(["{}"], { type })).click();
  }
  p.link("endfield-roster.json", new Blob([], { type: "application/json" })).click();
  p.link("endfield-roster.json", new Blob([new Uint8Array(8 * 1024 * 1024 + 1)], { type: "application/json" })).click();
  assert.deepEqual(p.sent, [...Array(10).fill("!error"), "!size"]);
  assert.equal(p.reads.length, 0);
});

test("a background Endfield click or an expired activation cannot open the file picker", () => {
  const p = page(endfield);
  p.inject();
  p.connect();
  const link = p.link("endfield-roster.json", new Blob(["{}"], { type: "application/json" }));
  link.click();
  assert.equal(link.clicks, 0);
  const picture = p.link(schedule, new Blob([png], { type: "image/png" }));
  picture.click();
  assert.equal(picture.clicks, 0);
  assert.deepEqual(p.sent, []);
  assert.equal(p.reads.length, 0);
});
