const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const script = new vm.Script(readFileSync(join(__dirname, "../assets/export.js"), "utf8"));
const origin = "https://riic.autos";

function page(site = origin, frame = false) {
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
    URL, Blob, HTMLAnchorElement: Anchor, FileReader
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
  for (const p of [page(origin + ".example"), page("http://riic.autos"), page(origin, true)]) {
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
