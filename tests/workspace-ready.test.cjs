const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const source = readFileSync(join(__dirname, "../assets/workspace-ready.js"), "utf8");
const probe = new vm.Script(source);

function make(pathname = "/", origin = "https://riic.autos") {
  const window = {};
  window.top = window;
  const state = { window, location: { pathname, origin }, loaded: false };
  state.document = {
    body: { dataset: {} },
    querySelector(selector) {
      assert.equal(selector, '[data-workbench-hydrated="true"] [data-app-scroll-area]');
      return state.loaded ? {} : null;
    }
  };
  const context = vm.createContext(state);
  return { state, ready: () => probe.runInContext(context) };
}

test("a loading workbench does not start the cached UI trial, even after a long wait", () => {
  const { state, ready } = make();
  state.document.body.dataset.appHydrated = "true";
  for (let elapsed = 0; elapsed <= 16000; elapsed += 250) assert.equal(ready(), false);
  state.loaded = true;
  assert.equal(ready(), true);
  state.document.body = null;
  assert.equal(ready(), false);
});

test("public pages require their own app hydration and an exact route", () => {
  for (const path of ["/about", "/docs", "/privacy", "/terms", "/wishes", "/wishes2", "/plush", "/plan/xyz"]) {
    const { state, ready } = make(path);
    assert.equal(ready(), false);
    state.document.body.dataset.appHydrated = "true";
    assert.equal(ready(), true);
  }
  const other = make("/planner");
  other.state.document.body.dataset.appHydrated = "true";
  assert.equal(other.ready(), false);
});

test("only the Arknights top-level document can enter an interface trial", () => {
  for (const origin of ["https://riic.autos.example", "http://riic.autos", "https://dj.riic.autos"]) {
    const { state, ready } = make("/", origin);
    state.loaded = true;
    assert.equal(ready(), false);
  }
  const { state, ready } = make();
  state.loaded = true;
  state.window.top = {};
  assert.equal(ready(), false);
});
