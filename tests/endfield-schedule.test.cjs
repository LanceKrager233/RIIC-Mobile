const test = require("node:test");
const assert = require("node:assert/strict");
const installSchedule = require("../endfield/schedule.js").default;

// Only model the DOM operations that the mobile controls own. The packaged
// SPA and its Worker are exercised separately by endfield.e2e.cjs.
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
    document, window: element({ navigator: { onLine: true } }),
    Option: class { constructor(label, value) { Object.assign(this, { label, value }); } },
    MutationObserver: class {
      constructor(notify) { this.notify = notify; }
      observe(target) {
        if (target === area) fixture.notify = this.notify;
        if (target === document.body) fixture.portal = this.notify;
      }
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
  const heading = element(), empty = element(), home = element();
  const details = element({
    open: false, contains: () => false,
    getBoundingClientRect: () => ({ top: 120, bottom: 830 }),
    querySelector: () => ({ focus: () => { fixture.focused = true; } })
  });
  const page = element({
    classList: { contains: key => fixture.view !== "home" && key === "ef-manual-page" },
    querySelector(selector) {
      switch (selector) {
        case '.ef-manual-page > [data-slot="tabs"]': return tabs;
        case '.ef-manual-page > [data-slot="tabs"] [role="tab"]': return { click: () => { fixture.view = "edit"; } };
        case "fieldset[data-manual-assignments][hidden]": return fixture.view === "replay" ? {} : null;
        case "[data-manual-board], [data-schedule-board]": return fixture.view === "edit" ? board : null;
        case ".ef-title-copy": return heading;
        case ".ef-schedule-empty": return fixture.view === "home" ? home : null;
        case ".ef-title [data-roster-edit]:enabled": return { click: () => { fixture.editingRoster = true; } };
        case "#manual-simulation": return fixture.panel;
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
  const controls = fixture.controls = installSchedule(main, area, zh => zh, () => { fixture.importRoster = true; });
  flush();
  const [caption, select] = tabs.children[0].children;
  return Object.assign(fixture, {
    main, area, tabs, rooms, heading, empty, home, details, action, document, caption, select, flush,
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

test("the first-run guide follows connection state and opens the existing roster editor", t => {
  const f = mount(t);
  f.document.documentElement.setAttribute("data-ef-empty", "");
  f.show("home");
  assert.equal(f.home.getAttribute("data-rm-guide"), "online");
  window.navigator.onLine = false;
  window.emit("offline");
  assert.equal(f.home.getAttribute("data-rm-guide"), "offline");
  assert.match(f.home.children[0].textContent, /无需登录/);
  f.home.children[1].onclick();
  assert(f.editingRoster);
  const link = f.home.children[2];
  assert.equal(link.href, "/backup");
  assert.equal(link.textContent, "导入名单");
  link.onclick({ ctrlKey: true });
  assert.equal(f.importRoster, undefined);
  let prevented = false;
  link.onclick({ preventDefault() { prevented = true; } });
  assert(prevented && f.importRoster);
  window.navigator.onLine = true;
  window.emit("online");
  assert.equal(f.home.getAttribute("data-rm-guide"), "online");
  f.document.documentElement.removeAttribute("data-ef-empty");
  f.controls.refresh();
  assert.equal(f.home.children.length, 0);
  assert.equal(f.home.hasAttribute("data-rm-guide"), false);
});

test("soft keyboard keeps time controls visible and restores the room unless the user scrolls", t => {
  const f = mount(t);
  f.jump("mfg2");
  let reveals = 0;
  const input = element({
    matches: () => true,
    scrollIntoView: options => {
      assert.equal(options.block, "nearest");
      reveals++;
    }
  });
  f.document.activeElement = input;
  const keyboard = open => {
    if (open) f.document.documentElement.setAttribute("data-ef-ime", "");
    else f.document.documentElement.removeAttribute("data-ef-ime");
    f.portal([{ attributeName: "data-ef-ime" }]);
    f.flush();
  };
  f.document.body.emit("focusin", { target: input });
  keyboard(true);
  window.emit("resize");
  assert.equal(reveals, 2, "the WebView may resize after the keyboard callback");
  f.area.scrollTop = 1189;
  f.area.emit("scroll");
  f.flush();
  keyboard(false);
  assert.equal(f.area.scrollTop, 1250);
  assert.equal(f.caption.textContent, "制造舱 Ⅱ");
  f.document.body.emit("pointerdown", { target: input });
  keyboard(true);
  f.area.emit("touchmove");
  f.area.scrollTop = 920;
  f.area.emit("scroll");
  f.flush();
  keyboard(false);
  assert.equal(f.area.scrollTop, 920);
  assert.equal(f.caption.textContent, "制造舱 Ⅰ");
});

test("rotation brings a pinned facility back into the short viewport", t => {
  const f = mount(t);
  f.jump("mfg2");
  f.area.clientWidth = 844;
  f.area.clientHeight = 300;
  f.rooms[2].offsetTop = 780;
  window.emit("resize");
  f.flush();
  assert.equal(f.rooms[2].getBoundingClientRect().top, 115);
  assert.equal(f.caption.textContent, "制造舱 Ⅱ");
});

test("replay shortcuts expose only existing content and do not start the simulation", t => {
  const f = mount(t);
  let charts = null;
  const settings = element({
    matches: key => key === "details",
    querySelector: () => ({ textContent: "模拟设置", focus() {} }),
    getBoundingClientRect: () => ({ top: 600 })
  });
  f.panel = element({
    querySelector: key => key === "#moodCharts" ? charts : null,
    querySelectorAll: () => [settings]
  });
  f.show("replay");
  const select = f.tabs.children[0].children[1];
  const keys = () => select.children.map(option => option.value);
  assert.deepEqual(keys(), ["", "controls", "模拟设置"]);
  select.value = "模拟设置";
  select.onchange();
  f.flush();
  assert.equal(settings.open, true);
  assert.equal(f.area.scrollTop, 484);
  assert(!charts);
  charts = element();
  f.controls.refresh();
  assert.deepEqual(keys(), ["", "controls", "charts", "模拟设置"]);
  f.show("edit");
  assert.equal(f.tabs.children.length, 1);
  assert.equal(f.tabs.children[0].className, "rm-ef-jump");
});

test("report navigation scrolls inside its dialog and leaves the board untouched", t => {
  const f = mount(t);
  f.jump("mfg1");
  const before = f.area.scrollTop;
  const header = element({ querySelector: () => null });
  const room = element({
    querySelector: () => ({ textContent: "制造舱 Ⅰ" }),
    getBoundingClientRect: () => ({ top: 540 })
  });
  const report = element({
    parentElement: { querySelector: () => header },
    querySelector: () => room, querySelectorAll: () => [room],
    scrollTop: 0, getBoundingClientRect: () => ({ top: 60 })
  });
  f.document.querySelector = key => key === ".ef-report-body" ? report : null;
  f.portal();
  const select = header.children[0].children[1];
  select.value = "1";
  select.onchange();
  assert(room.hasAttribute("data-rm-report-room"));
  assert.equal(report.scrollTop, 474);
  select.value = "top";
  select.onchange();
  assert(!room.hasAttribute("data-rm-report-room"));
  assert.equal(report.scrollTop, 0);
  assert.equal(f.area.scrollTop, before);
  f.document.querySelector = () => null;
  f.portal();
  assert.equal(header.children.length, 0);
});
