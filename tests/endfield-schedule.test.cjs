const test = require("node:test");
const assert = require("node:assert/strict");
const installSchedule = require("../endfield/schedule.js").default;

// Only model the DOM operations that the mobile controls own. The real SPA,
// its Worker and the WebView are exercised separately by endfield.e2e.cjs.
function element(fields) {
  const attributes = new Map(), listeners = new Map();
  return Object.assign({
    children: [], isConnected: true,
    append(...items) {
      for (const item of items) {
        item.remove?.();
        item.parentElement = this;
        this.children.push(item);
      }
    },
    remove() {
      if (this.parentElement) this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1);
      this.parentElement = null;
    },
    replaceChildren(...items) { this.children = items; },
    setAttribute(key, value) { attributes.set(key, value); },
    getAttribute(key) { return attributes.get(key); },
    hasAttribute(key) { return attributes.has(key); },
    removeAttribute(key) { attributes.delete(key); },
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type); },
    emit(type, value) { listeners.get(type)?.(value); },
    showModal() { this.open = true; },
    close() { this.open = false; }
  }, fields);
}

function mount(t) {
  let frameId = 0, scroll = 0;
  const frames = new Map();
  const fixture = { view: "edit", copyCount: 0 };
  const flush = () => {
    for (let i = 0; frames.size && i < 10; i++) {
      const pending = [...frames.values()];
      frames.clear();
      pending.forEach(fn => fn());
    }
    assert.equal(frames.size, 0, "no perpetual frame loop");
  };
  const document = {
    body: element(), documentElement: element(), createElement: tag => element({ tag }),
    querySelector: () => null, querySelectorAll: () => []
  };
  const globals = {
    document, window: element(),
    Option: class { constructor(label, value) { Object.assign(this, { label, value }); } },
    MutationObserver: class {
      constructor(notify) { this.notify = notify; }
      observe(target) { if (target === area) fixture.notify = this.notify; }
      disconnect() { fixture.notify = null; }
    },
    requestAnimationFrame(fn) { frames.set(++frameId, fn); return frameId; },
    cancelAnimationFrame(id) { frames.delete(id); }
  };
  const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  t.after(() => {
    fixture.controls?.destroy();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });

  const main = element();
  const area = element({
    clientWidth: 390, clientHeight: 730,
    getBoundingClientRect: () => ({ top: 52, bottom: 782 }),
    querySelector: key => key === ".ef-schedule-page" && fixture.view !== "away" ? page : null
  });
  Object.defineProperty(area, "scrollTop", {
    get: () => scroll, set: value => { scroll = Math.max(0, Math.min(1250, value)); }
  });
  const tabs = element({
    getBoundingClientRect: () => ({ top: 52, bottom: 110, height: 58 })
  });
  const tile = (key, label, offsetTop) => element({
    dataset: { facility: key }, offsetTop, offsetLeft: 0,
    querySelector: selector => selector === "h3" ? { textContent: label } : null,
    getBoundingClientRect() {
      const top = 110 + this.offsetTop - scroll;
      return { top, bottom: top + 325, height: 325 };
    }
  });
  // Render order and visual order differ. The final room is lower than the
  // maximum scroll position and can never be the first visible panel.
  const rooms = [tile("center", "中枢", 100), tile("mfg1", "制造舱 Ⅰ", 900),
    tile("mfg2", "制造舱 Ⅱ", 1300), tile("grow", "培养舱", 500)];
  const board = element({ querySelectorAll: () => rooms });
  board.setAttribute("data-manual-board", "");
  const heading = element(), empty = element();
  const details = element({
    open: false, contains: () => false,
    getBoundingClientRect: () => ({ top: 120, bottom: 830 }),
    querySelector: () => ({ focus: () => { fixture.focused = true; } })
  });
  const page = element({
    classList: { contains: key => key === "ef-manual-page" },
    querySelector(selector) {
      switch (selector) {
        case '.ef-manual-page > [data-slot="tabs"]': return tabs;
        case '.ef-manual-page > [data-slot="tabs"] [role="tab"]': return { click: () => { fixture.view = "edit"; } };
        case "fieldset[data-manual-assignments][hidden]": return fixture.view === "replay" ? {} : null;
        case "[data-manual-board], [data-schedule-board]": return fixture.view === "edit" ? board : null;
        case ".ef-title-copy": return heading;
        case "#manual-simulation .ef-empty": return empty;
        default: return null;
      }
    },
    querySelectorAll: selector => selector.endsWith("details[open]") && details.open ? [details] : []
  });
  const action = element({
    closest() { return this; },
    matches() { return !this.disabled; },
    click() {
      let stopped = false;
      document.body.emit("click", { target: this, preventDefault() {}, stopPropagation() { stopped = true; } });
      if (!stopped) fixture.copyCount++;
    }
  });
  const controls = fixture.controls = installSchedule(main, area, zh => zh);
  flush();
  const [caption, select] = tabs.children[0].children;
  return Object.assign(fixture, {
    main, area, tabs, rooms, heading, empty, details, action, document, caption, select, flush,
    jump(value) { select.value = value; select.onchange(); flush(); },
    show(view) { fixture.view = view; controls.refresh(); flush(); }
  });
}

test("facility navigation follows live room names and visual order, including the last partially scrolled room", t => {
  const f = mount(t);
  const values = () => f.select.children.map(o => o.value);
  assert.deepEqual(values(), ["", "top", "center", "grow", "mfg1", "mfg2"]);
  f.jump("mfg2");
  assert.equal(f.caption.textContent, "制造舱 Ⅱ");
  assert.equal(f.area.scrollTop, 1250);
  f.area.scrollTop = 905;
  f.area.emit("scroll");
  f.flush();
  assert.equal(f.caption.textContent, "制造舱 Ⅰ");
  f.rooms.pop();
  f.notify([{ target: { matches: () => true } }]);
  f.flush();
  assert.deepEqual(values(), ["", "top", "center", "mfg1", "mfg2"]);
  f.jump("top");
  assert.equal(f.area.scrollTop, 0);
});

test("replay starts at its controls and returns to the same room after the editor changes height", t => {
  const f = mount(t);
  f.jump("mfg2");
  const before = f.rooms[2].getBoundingClientRect().top;
  f.show("replay");
  assert.equal(f.area.scrollTop, 0);
  assert.equal(f.tabs.children.length, 0);
  f.rooms[2].offsetTop -= 80;
  f.empty.children[0].onclick();
  assert.equal(f.view, "edit");
  f.controls.refresh();
  f.flush();
  assert.equal(f.rooms[2].getBoundingClientRect().top, before);
  assert.equal(f.caption.textContent, "制造舱 Ⅱ");
  assert.equal(f.empty.children.length, 0);
});

test("new gestures interrupt restoration, and Back collapses an open replay detail only once", t => {
  const f = mount(t);
  f.jump("grow");
  f.show("replay");
  f.details.open = true;
  assert.equal(f.controls.back(), true);
  assert.equal(f.focused, true);
  assert.equal(f.controls.back(), false);
  f.view = "edit";
  f.controls.refresh();
  f.main.emit("pointerdown");
  f.area.scrollTop = 42;
  f.flush();
  assert.equal(f.area.scrollTop, 42);
  f.controls.destroy();
  assert.equal(f.notify, null);
  assert.equal(f.tabs.children.length + f.heading.children.length, 0);
});

test("a draft requires deliberate confirmation for each copy, including from replay", t => {
  const f = mount(t);
  const { document, action } = f;
  const dialog = () => document.body.children[0];
  action.click();
  assert.equal(f.copyCount, 1, "an unused editor accepts the first result directly");
  document.documentElement.setAttribute("data-ef-manual-draft", "");
  f.show("replay");
  action.click();
  assert.equal(dialog().open, true);
  assert.equal(dialog().children[2].children[0].autofocus, true);
  assert.equal(f.controls.back(), true);
  assert.equal(dialog(), undefined);
  assert.equal(f.copyCount, 1);
  action.click();
  dialog().children[2].children[0].onclick();
  assert.equal(f.copyCount, 1);
  action.click();
  dialog().children[2].children[1].onclick();
  assert.equal(f.copyCount, 2);
  action.click();
  action.disabled = true;
  dialog().children[2].children[1].onclick();
  assert.equal(f.copyCount, 2, "a stale action must not run");
  action.disabled = false;
  action.click();
  f.show("away");
  assert.equal(dialog(), undefined);
  assert.equal(f.copyCount, 2);
});


test("restoring account settings confirms inside the production dialog before any action", t => {
  const f = mount(t);
  const host = element();
  f.action.closest = selector => selector.startsWith(".ef-production-dialog ")
    ? f.action : selector === ".ef-production-dialog" ? host : null;
  f.action.click();
  assert.equal(f.copyCount, 0);
  assert.equal(host.children[0].open, true);
  f.controls.back();
  assert.equal(f.copyCount, 0);
  assert.equal(host.children.length, 0);
  f.action.click();
  let stopped = false;
  window.emit("keydown", { key: "Escape", preventDefault() {}, stopPropagation() { stopped = true; } });
  assert(stopped, "Escape must not reach the parent dialog");
  assert.equal(host.children.length, 0);
  f.document.documentElement.setAttribute("data-ef-manual-draft", "");
  f.action.click();
  const confirm = host.children[0].children[2].children[1];
  assert.match(confirm.textContent, /清除草稿/);
  confirm.onclick();
  assert.equal(f.copyCount, 1);
  assert.equal(host.children.length, 0);
});
