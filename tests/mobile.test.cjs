const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync, readdirSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const mobileSource = readFileSync(join(__dirname, "../assets/mobile.js"), "utf8");
const mobileScript = new vm.Script("(" + mobileSource + ")");

function parseAttrs(raw) {
  const attrs = {};
  const re = /([a-zA-Z0-9:-]+)(?:="([^"]*)")?/g;
  let m;
  while ((m = re.exec(raw))) attrs[m[1]] = m[2] ?? "";
  return attrs;
}

function createDomHarness(t, { pathname = "/", search = "", hash = "", lang = "zh-CN", workbenchArea = "", settings = null, preloadPref = null, savedIcons = null, saveData = false, offlineStatus = "off", popupPref = null, storageReadOnly = false, arrange = null, localGuide = false, documentUrl = "", canSaveToAlbum, wifi = true, navigationType = "navigate", historyState = {}, fetchImpl } = {}) {
  const listeners = new Map();
  const addListener = (target, type, fn) => {
    let map = listeners.get(target);
    if (!map) listeners.set(target, (map = new Map()));
    let list = map.get(type);
    if (!list) map.set(type, (list = []));
    list.push(fn);
  };
  const removeListener = (target, type, fn) => {
    const list = listeners.get(target)?.get(type);
    if (!list) return;
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  };
  const dispatch = (target, event) => {
    const list = listeners.get(target)?.get(event.type) ?? [];
    for (const fn of [...list]) fn(event);
  };

  function matchSingle(el, sel) {
    if (!el || el.nodeType !== 1) return false;
    sel = sel.trim();
    if (!sel) return false;
    if (sel.startsWith(":scope")) sel = sel.slice(6).trim();
    if (sel.startsWith(":is(") && sel.endsWith(")")) {
      return splitTop(sel.slice(4, -1), ",").some(part => matchSingle(el, part));
    }
    let rest = sel;
    const tagMatch = rest.match(/^[a-zA-Z0-9_-]+/);
    if (tagMatch) {
      if (el.tagName !== tagMatch[0].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    while (rest.length) {
      if (rest[0] === "#") {
        const m = rest.slice(1).match(/^[a-zA-Z0-9_-]+/);
        if (!m || el.id !== m[0]) return false;
        rest = rest.slice(1 + m[0].length);
      } else if (rest[0] === ".") {
        const m = rest.slice(1).match(/^[a-zA-Z0-9_-]+/);
        if (!m || !el.classList.contains(m[0])) return false;
        rest = rest.slice(1 + m[0].length);
      } else if (rest[0] === "[") {
        const end = rest.indexOf("]");
        if (end < 0) return false;
        const inner = rest.slice(1, end);
        const eq = inner.indexOf("=");
        if (eq < 0) {
          if (!el.hasAttribute(inner)) return false;
        } else {
          const name = inner.slice(0, eq).replace(/[\*\^$]$/, "");
          const op = inner[eq - 1];
          const val = inner.slice(eq + 1).replace(/^["']|["']$/g, "");
          const actual = el.getAttribute(name);
          if (actual === null) return false;
          if (op === "*" ? !actual.includes(val) : op === "^" ? !actual.startsWith(val) : actual !== val) return false;
        }
        rest = rest.slice(end + 1);
      } else if (rest.startsWith(":not(")) {
        let depth = 0, end = -1;
        for (let i = 4; i < rest.length; i++) {
          if (rest[i] === "(") depth++;
          else if (rest[i] === ")" && --depth === 0) { end = i; break; }
        }
        if (end < 0) return false;
        if (matchSelector(el, rest.slice(5, end))) return false;
        rest = rest.slice(end + 1);
      } else if (rest.startsWith(":has(")) {
        return false;
      } else {
        return false;
      }
    }
    return true;
  }

  function splitTop(str, sep) {
    const out = [];
    let cur = "", depth = 0, quote = "";
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (quote) {
        if (ch === quote) quote = "";
        cur += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        cur += ch;
      } else if (ch === "(" || ch === "[") {
        depth++;
        cur += ch;
      } else if (ch === ")" || ch === "]") {
        depth--;
        cur += ch;
      } else if (depth === 0 && ch === sep) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function matchSelector(el, selector, scope = el) {
    for (const part of splitTop(selector, ",")) {
      const tokens = [];
      let cur = "", depth = 0;
      for (let i = 0; i < part.length; i++) {
        const ch = part[i];
        if (ch === "(" || ch === "[") depth++;
        else if (ch === ")" || ch === "]") depth--;
        if (depth === 0 && ch === ">") {
          if (cur.trim()) tokens.push(cur.trim());
          tokens.push(">");
          cur = "";
        } else if (depth === 0 && /\s/.test(ch)) {
          if (cur.trim()) { tokens.push(cur.trim()); cur = ""; }
        } else {
          cur += ch;
        }
      }
      if (cur.trim()) tokens.push(cur.trim());
      if (!tokens.length) continue;
      if (!matchSingle(el, tokens[tokens.length - 1])) continue;
      let ok = true, cursor = el;
      for (let i = tokens.length - 2; i >= 0; i--) {
        if (tokens[i] === ">") {
          cursor = cursor.parentElement;
          const parent = tokens[--i];
          if (!cursor || (parent === ":scope" ? cursor !== scope : !matchSingle(cursor, parent))) { ok = false; break; }
        } else {
          let p = cursor.parentElement;
          while (p && !matchSingle(p, tokens[i])) p = p.parentElement;
          if (!p) { ok = false; break; }
          cursor = p;
        }
      }
      if (ok) return true;
    }
    return false;
  }

  const toAttrName = prop => prop.replace(/[A-Z]/g, m => "-" + m.toLowerCase());

  class Element {
    constructor(tag) {
      this.nodeType = 1;
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.attrs = new Map();
      this.style = { setProperty() {}, removeProperty() {} };
      this._text = "";
      this.value = "";
      this.scrollTop = 0;
      this.clientHeight = 800;
      this.scrollHeight = 800;
      this.dataset = new Proxy({}, {
        get: (_, p) => this.getAttribute("data-" + toAttrName(String(p))) ?? undefined,
        set: (_, p, v) => { this.setAttribute("data-" + toAttrName(String(p)), String(v)); return true; },
        deleteProperty: (_, p) => { this.removeAttribute("data-" + toAttrName(String(p))); return true; }
      });
      this.classList = {
        add: (...names) => {
          const cur = new Set((this.getAttribute("class") || "").split(/\s+/).filter(Boolean));
          names.forEach(n => cur.add(n));
          this.setAttribute("class", [...cur].join(" "));
        },
        remove: (...names) => {
          const cur = new Set((this.getAttribute("class") || "").split(/\s+/).filter(Boolean));
          names.forEach(n => cur.delete(n));
          this.setAttribute("class", [...cur].join(" "));
        },
        toggle: (name, force) => {
          const has = this.classList.contains(name);
          const next = force === undefined ? !has : !!force;
          if (next) this.classList.add(name);
          else this.classList.remove(name);
          return next;
        },
        contains: name => (this.getAttribute("class") || "").split(/\s+/).includes(name)
      };
    }
    get parentElement() { return this.parentNode; }
    get isConnected() {
      let cur = this;
      while (cur.parentNode) cur = cur.parentNode;
      return cur === docEl;
    }
    get childElementCount() { return this.children.length; }
    get firstElementChild() { return this.children[0] ?? null; }
    get firstChild() { return this.children[0] ?? null; }
    get lastElementChild() { return this.children[this.children.length - 1] ?? null; }
    get nextElementSibling() {
      const siblings = this.parentNode?.children;
      if (!siblings) return null;
      return siblings[siblings.indexOf(this) + 1] ?? null;
    }
    get previousElementSibling() {
      const siblings = this.parentNode?.children;
      if (!siblings) return null;
      return siblings[siblings.indexOf(this) - 1] ?? null;
    }
    get id() { return this.getAttribute("id") || ""; }
    set id(v) { this.setAttribute("id", v); }
    get lang() { return this.getAttribute("lang") || ""; }
    set lang(v) { this.setAttribute("lang", v); }
    get hidden() { return this.hasAttribute("hidden"); }
    set hidden(v) { if (v) this.setAttribute("hidden", ""); else this.removeAttribute("hidden"); }
    get href() { return this.getAttribute("href") || ""; }
    set href(v) { this.setAttribute("href", v); }
    get src() { return this.getAttribute("src") || ""; }
    set src(v) { this.setAttribute("src", v); }
    get className() { return this.getAttribute("class") || ""; }
    set className(v) { this.setAttribute("class", v); }
    get textContent() {
      if (!this.children.length) return this._text;
      return this._text + this.children.map(c => c.textContent).join("");
    }
    set textContent(v) {
      this.children.length = 0;
      this._text = String(v ?? "");
    }
    get innerHTML() { return ""; }
    set innerHTML(html) {
      this.children.length = 0;
      this._text = "";
      if (!html) return;
      const stack = [this];
      const tokenRe = /<(\/?)([a-zA-Z0-9-]+)([^>]*?)(\/?)>/g;
      let last = 0, m;
      const voidTags = new Set(["input", "img", "br", "hr", "path", "circle", "rect"]);
      while ((m = tokenRe.exec(html))) {
        const text = html.slice(last, m.index);
        if (text) stack[stack.length - 1]._text += text;
        last = tokenRe.lastIndex;
        const closing = m[1] === "/";
        const tag = m[2].toLowerCase();
        const selfClose = m[4] === "/" || voidTags.has(tag);
        if (closing) {
          if (stack.length > 1) stack.pop();
        } else {
          const el = createElement(tag);
          for (const [k, v] of Object.entries(parseAttrs(m[3]))) el.setAttribute(k, v);
          stack[stack.length - 1].append(el);
          if (!selfClose) stack.push(el);
        }
      }
      if (last < html.length) stack[stack.length - 1]._text += html.slice(last);
    }
    setAttribute(k, v) { this.attrs.set(String(k), String(v)); }
    getAttribute(k) { return this.attrs.has(String(k)) ? this.attrs.get(String(k)) : null; }
    hasAttribute(k) { return this.attrs.has(String(k)); }
    removeAttribute(k) { this.attrs.delete(String(k)); }
    toggleAttribute(k, force) {
      const next = force === undefined ? !this.hasAttribute(k) : !!force;
      if (next) this.setAttribute(k, "");
      else this.removeAttribute(k);
      return next;
    }
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === "string") { this._text += n; continue; }
        n.remove();
        n.parentNode = this;
        this.children.push(n);
      }
    }
    prepend(...nodes) {
      const els = [];
      for (const n of nodes) {
        if (typeof n === "string") { this._text = n + this._text; continue; }
        n.remove();
        n.parentNode = this;
        els.push(n);
      }
      this.children.unshift(...els);
    }
    before(...nodes) {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      const els = nodes.filter(n => typeof n !== "string");
      els.forEach(n => { n.remove(); n.parentNode = this.parentNode; });
      this.parentNode.children.splice(idx, 0, ...els);
    }
    after(...nodes) {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      const els = nodes.filter(n => typeof n !== "string");
      els.forEach(n => { n.remove(); n.parentNode = this.parentNode; });
      this.parentNode.children.splice(idx + 1, 0, ...els);
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
    replaceWith(node) {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      node.remove();
      node.parentNode = this.parentNode;
      this.parentNode.children[idx] = node;
      this.parentNode = null;
    }
    replaceChildren(...nodes) {
      this.children.forEach(c => { c.parentNode = null; });
      this.children.length = 0;
      this._text = "";
      this.append(...nodes);
    }
    insertAdjacentHTML(pos, html) {
      const box = createElement("div");
      box.innerHTML = html;
      const items = [...box.children];
      if (pos === "afterbegin") this.prepend(...items);
      else if (pos === "beforeend") this.append(...items);
    }
    querySelectorAll(selector) {
      if (selector.includes(":has(")) throw new SyntaxError("Unsupported selector in WebView 101: " + selector);
      const adjacent = selector.match(/^:scope > (\w+) \+ (\w+)$/);
      if (adjacent) return this.children.filter(child =>
        matchSingle(child, adjacent[2]) && matchSingle(child.previousElementSibling, adjacent[1]));
      const out = [];
      const walk = root => {
        for (const child of root.children) {
          if (matchSelector(child, selector, this)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
    contains(node) {
      for (let cur = node; cur; cur = cur.parentNode) if (cur === this) return true;
      return false;
    }
    matches(selector) { return matchSelector(this, selector); }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (matchSelector(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    addEventListener(type, fn) { addListener(this, type, fn); }
    removeEventListener(type, fn) { removeListener(this, type, fn); }
    dispatchEvent(event) { dispatch(this, event); }
    focus() {}
    showModal() { this.setAttribute("open", ""); }
    close() { this.removeAttribute("open"); }
    scrollIntoView() {}
    scrollTo(opts) { if (opts && typeof opts.top === "number") this.scrollTop = opts.top; }
    getClientRects() { return this.hidden ? [] : [{ top: 0, bottom: 20 }]; }
    getBoundingClientRect() { return { top: 0, bottom: 20, height: 20 }; }
    click() { this.onclick?.({ target: this, currentTarget: this, isTrusted: true, preventDefault() {} }); }
  }

  const createElement = tag => new Element(tag);
  const docEl = createElement("html");
  docEl.lang = lang;
  const head = createElement("head");
  const titleEl = createElement("title");
  titleEl.textContent = "RIIC";
  head.append(titleEl);
  const body = createElement("body");
  body.dataset.appHydrated = "true";
  docEl.append(head, body);

  if (workbenchArea) {
    const shell = createElement("div");
    shell.setAttribute("data-workbench-shell", "");
    shell.setAttribute("data-workbench-hydrated", "true");
    const area = createElement("div");
    area.setAttribute("data-app-scroll-area", workbenchArea);
    const topbar = createElement("header");
    topbar.setAttribute("data-app-topbar", "");
    const track = createElement("div");
    track.className = "app-content-track";
    topbar.append(track);
    area.append(topbar);
    shell.append(area);
    body.append(shell);
  } else if (pathname.startsWith("/docs")) {
    const shell = createElement("div");
    shell.setAttribute("data-docs-shell", "");
    shell.setAttribute("data-workbench-shell", "");
    const area = createElement("div");
    area.setAttribute("data-app-scroll-area", "docs");
    shell.append(area);
    body.append(shell);
  }

  const storageData = new Map();
  if (popupPref !== null) storageData.set("riic-mobile-schedule-popup", popupPref);
  if (arrange) arrange({ body, createElement, area: body.querySelector("[data-app-scroll-area]") });
  if (settings) storageData.set("riic-web-user-settings", JSON.stringify(settings));
  if (preloadPref) storageData.set("riic-mobile-icon-preload", preloadPref);
  if (savedIcons) storageData.set("riic-mobile-icon-cache-v1", JSON.stringify(savedIcons));

  const loadedImages = [];
  let failNextImage = null;
  class FakeImage {
    constructor() { this.decoding = ""; this.fetchPriority = ""; this.referrerPolicy = ""; }
    set src(url) {
      this._src = url;
      loadedImages.push({ url, decoding: this.decoding, fetchPriority: this.fetchPriority });
      queueMicrotask(() => {
        if (failNextImage && failNextImage(url)) {
          this.onerror?.();
          return;
        }
        this.complete = true;
        this.naturalWidth = 64;
        this.onload?.();
      });
    }
    get src() { return this._src; }
    decode() { return Promise.resolve(); }
  }

  const historyCalls = [];
  const locationCalls = [];
  const loc = {
    href: documentUrl || "https://riic.autos" + pathname + search + hash,
    origin: documentUrl ? new URL(documentUrl).origin : "https://riic.autos",
    pathname,
    search,
    hash,
    reload() { locationCalls.push(["reload"]); },
    assign(url) { locationCalls.push(["assign", url]); },
    replace(url) { locationCalls.push(["replace", url]); }
  };
  const history = {
    state: historyState,
    length: 2,
    replaceState(state, _t, url) {
      this.state = state;
      if (url) {
        const parsed = new URL(url, loc.origin);
        loc.pathname = parsed.pathname;
        loc.search = parsed.search;
        loc.hash = parsed.hash;
      }
      historyCalls.push(["replaceState", url]);
    },
    back() { historyCalls.push(["back"]); }
  };

  const observers = [];
  class MutationObserver {
    constructor(cb) { this.cb = cb; observers.push(this); }
    observe(target, options) { this.target = target; this.options = options; }
    disconnect() {}
  }

  const activeTimers = new Set();
  const safeSetTimeout = (cb, ms, ...args) => {
    const id = setTimeout((...a) => { activeTimers.delete(id); cb(...a); }, ms, ...args);
    id.unref?.();
    activeTimers.add(id);
    return id;
  };
  const safeClearTimeout = id => { activeTimers.delete(id); clearTimeout(id); };
  t?.after?.(() => { for (const id of activeTimers) clearTimeout(id); activeTimers.clear(); });

  let reportResources;
  const windowObj = {
    PerformanceObserver: class {
      constructor(callback) { reportResources = callback; }
      observe() {}
    },
    document: null,
    location: loc,
    history,
    navigator: { onLine: true, connection: {
      saveData, type: "wifi", effectiveType: "4g",
      addEventListener(type, fn) { addListener(this, type, fn); }
    } },
    addEventListener: (t, fn) => addListener(windowObj, t, fn),
    dispatchEvent: ev => dispatch(windowObj, ev),
    matchMedia: () => ({ matches: true }),
    // No frame is pending once this synchronous callback has completed.
    requestAnimationFrame: cb => { cb(); return 0; },
    cancelAnimationFrame() {},
    setTimeout: safeSetTimeout,
    clearTimeout: safeClearTimeout,
    Image: FakeImage,
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    KeyboardEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } }
  };
  windowObj.top = windowObj;

  const documentObj = {
    documentElement: docEl,
    head,
    body,
    title: "RIIC",
    hidden: false,
    referrer: "https://riic.autos/",
    createElement,
    querySelector: sel => docEl.querySelector(sel),
    querySelectorAll: sel => docEl.querySelectorAll(sel),
    addEventListener: (t, fn) => addListener(documentObj, t, fn),
    dispatchEvent: ev => dispatch(documentObj, ev)
  };
  windowObj.document = documentObj;

  const localStorage = {
    getItem: k => storageData.has(k) ? storageData.get(k) : null,
    setItem: (k, v) => {
      if (storageReadOnly) throw new Error("Read-only storage");
      storageData.set(k, String(v));
    },
    removeItem: k => { storageData.delete(k); }
  };

  const sizes = new Map();
  const ctx = vm.createContext({
    ...windowObj,
    window: windowObj,
    document: documentObj,
    localStorage,
    MutationObserver,
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; }
      observe(el) { sizes.set(el, this.callback); }
      disconnect() { for (const [el, cb] of sizes) if (cb === this.callback) sizes.delete(el); }
    },
    URL,
    URLSearchParams,
    AbortController,
    fetch: fetchImpl ?? (() => Promise.resolve({ ok: false, status: 401, json: async () => null })),
    Event: windowObj.Event,
    CustomEvent: windowObj.CustomEvent,
    KeyboardEvent: windowObj.KeyboardEvent,
    performance: { getEntriesByType: type => type === "navigation" ? [{ type: navigationType }] : [] }
  });

  const fn = mobileScript.runInContext(ctx);
  fn("/* css */", false, "1.5.1", "1.5.1", "off", offlineStatus, localGuide, canSaveToAlbum, wifi);
  const api = windowObj[Symbol.for("riic.mobile.ui")];
  return {
    api, docEl, body, loc, history, storageData, loadedImages, historyCalls, locationCalls, observers, sizes,
    imageLoaded(src) { dispatch(documentObj, { type: "load", target: { tagName: "IMG", currentSrc: src } }); },
    resourceLoaded(name, responseStatus) { reportResources({ getEntries: () => [{ name, responseStatus }] }); },
    siteImages(showImages) {
      storageData.set("riic-web-user-settings", JSON.stringify({ showImages }));
      dispatch(windowObj, { type: "riic-user-settings-change" });
    },
    popstate() { dispatch(windowObj, { type: "popstate" }); },
    click(target, type = "click") {
      const event = { type, target, isTrusted: true,
        preventDefault() { this.defaultPrevented = true; },
        stopImmediatePropagation() { this.stopped = true; } };
      dispatch(documentObj, event);
      return event;
    },
    preloadError() { dispatch(windowObj, { type: "vite:preloadError" }); },
    resizeWithFocus(field) {
      documentObj.activeElement = field;
      dispatch(windowObj, { type: "resize" });
    },
    network(online, saveData) {
      windowObj.navigator.onLine = online;
      windowObj.navigator.connection.saveData = saveData;
      dispatch(windowObj.navigator.connection, { type: "change" });
      dispatch(windowObj, { type: online ? "online" : "offline" });
    },
    setFailImage(pred) { failNextImage = pred; },
    flushTimers: (ms = 260) => new Promise(r => setTimeout(r, ms))
  };
}

test("schedule labels adapt to measured text without changing their accessible names or active mode", t => {
  const h = createDomHarness(t, { workbenchArea: "calculator" });
  const group = h.body.querySelector("#rm-mode");
  const resize = h.sizes.get(group);
  const { firstElementChild: auto, lastElementChild: manual } = group;
  group.clientWidth = 196;
  auto.clientWidth = manual.clientWidth = 95;
  auto.scrollWidth = manual.scrollWidth = 116;
  resize();
  assert.deepEqual([auto.textContent, manual.textContent], ["自动", "手动"]);
  assert.deepEqual([auto.ariaLabel, manual.ariaLabel], ["自动排班", "手动排班"]);
  assert.equal(auto.getAttribute("aria-current"), "page");
  auto.scrollWidth = manual.scrollWidth = 95;
  resize();
  assert.deepEqual([auto.textContent, manual.textContent], ["自动排班", "手动排班"]);
});

test("offline guide only runs in its own document without a workbench or external navigation", t => {
  const documentUrl = "file:///android_asset/offline-guide.html";
  for (const [url, localGuide] of [[documentUrl, false], ["file:///android_asset/other.html", true],
    ["https://riic.autos/docs", true], ["https://example.org/docs", false], ["https://example.org/docs", true]]) {
    const h = createDomHarness(t, { documentUrl: url, localGuide });
    assert.equal(h.api, undefined, url);
    assert.equal(h.body.querySelector("#rm"), null);
  }
  const h = createDomHarness(t, { documentUrl, localGuide: true, storageReadOnly: true });
  const root = h.body.querySelector("#rm-docs");
  assert.equal(root.hidden, false);
  assert.equal(root.querySelector("#rm-docs-title").textContent, "离线指南");
  assert.equal(h.body.querySelector("#rm-nav"), null);
  assert.equal(h.body.querySelector("#rm-profile"), null);
  assert.deepEqual(Object.keys(h.api), ["back"]);
  assert.equal(root.querySelector("a"), null);
  root.querySelector(".rm-doc-hero").click();
  assert.match(root.querySelector(".rm-doc-steps").textContent, /连接帮助/);
  assert.equal(h.api.back(), true);
  for (const dark of [false, true]) {
    h.docEl.classList.toggle("dark", dark);
    const items = () => root.querySelectorAll(".rm-doc-acc .rm-doc-item");
    assert.equal(items().length, 22);
    for (let i = 0; i < items().length; i++) {
      items()[i].click();
      const shots = root.querySelectorAll(".rm-guide-image img");
      assert.ok(shots.length > 0);
      for (const shot of shots) {
        assert.ok(shot.src.startsWith("file:///android_asset/guide/"));
        const name = shot.src.split("/").pop();
        assert.match(name, /^[a-z][a-z0-9-]+\.png$/);
        assert.ok(readFileSync(join(__dirname, "../assets/guide", name)).length > 0);
      }
      assert.equal(root.querySelector("a"), null);
      assert.equal(h.api.back(), true);
    }
  }
  const input = root.querySelector(".rm-doc-search input");
  input.value = "作战记录";
  input.dispatchEvent({ type: "input" });
  root.querySelector(".rm-doc-item").click();
  const image = root.querySelector(".rm-guide-image img");
  image.naturalWidth = 720;
  image.parentElement.click();
  assert.ok(h.body.querySelector("dialog.rm-guide-viewer[open]"));
  assert.equal(h.api.back(), true);
  assert.equal(h.api.back(), true);
  assert.equal(root.querySelector(".rm-doc-search input").value, "作战记录");
  assert.equal(h.api.back(), true);
  assert.equal(h.api.back(), false);
  assert.equal(h.historyCalls.length, 0);
  assert.equal(h.locationCalls.length, 0);
  assert.equal(h.loadedImages.length, 0);
});

test("standalone /docs renders collapsed accordions, symptom picker, search, i18n, and layered back", t => {
  const h = createDomHarness(t, { pathname: "/docs" });
  assert.equal(h.docEl.getAttribute("data-rm-page"), "docs");
  assert.equal(h.docEl.hasAttribute("data-rm-reader"), false);

  const docsView = h.body.querySelector("#rm-docs");
  assert.equal(docsView.hidden, false);
  assert.equal(h.body.querySelector("#rm-docs-title").textContent, "使用指南");
  assert.equal(h.body.querySelector("#rm-docs-home").hidden, true);
  assert.ok(h.body.querySelector("#rm-docs header #rm-previous"));

  // Category accordions start collapsed; tapping one expands its articles.
  const accHeads = h.body.querySelectorAll(".rm-doc-acc-head");
  assert.equal(accHeads.length, 4);
  assert.ok(accHeads.every(b => b.getAttribute("aria-expanded") === "false"));
  assert.ok(h.body.querySelectorAll(".rm-doc-acc .rm-doc-list").every(p => p.hidden === true));
  accHeads[0].click();
  assert.equal(accHeads[0].getAttribute("aria-expanded"), "true");
  assert.equal(h.body.querySelector("#rm-doc-panel-start").hidden, false);

  // Symptom picker expands solution inline and collapses via layered Back.
  assert.equal(h.body.querySelector(".rm-doc-solution"), null);
  const issueBtns = h.body.querySelectorAll(".rm-doc-issue-btn");
  assert.equal(issueBtns.length, 6);
  issueBtns[1].click();
  assert.equal(h.body.querySelectorAll(".rm-doc-issue-btn")[1].getAttribute("aria-pressed"), "true");
  assert.ok(h.body.querySelector(".rm-doc-solution .rm-doc-cta"));
  assert.equal(h.api.back(), true);
  assert.equal(h.body.querySelector(".rm-doc-solution"), null);

  const hero = h.body.querySelector(".rm-doc-hero");
  hero.click();
  assert.equal(h.loc.pathname, "/docs/first-import");
  assert.equal(h.body.querySelector("#rm-docs-home").hidden, false);
  assert.ok(h.body.querySelectorAll(".rm-doc-steps li").length >= 3);
  assert.ok(h.body.querySelector(".rm-doc-tip"));

  h.docEl.lang = "en";
  h.observers[h.observers.length - 1].cb([]);
  assert.equal(h.body.querySelector("#rm-docs-home").textContent, "All");

  // First back returns from article to guide index; search auto-expands matching accordions.
  assert.equal(h.api.back(), true);
  assert.equal(h.loc.pathname, "/docs");
  assert.equal(h.body.querySelector("#rm-docs-home").hidden, true);

  const input = h.body.querySelector(".rm-doc-search input");
  input.value = "Fiammetta";
  input.dispatchEvent({ type: "input" });
  assert.equal(h.body.querySelectorAll(".rm-doc-item").length, 1);
  assert.equal(h.body.querySelector(".rm-doc-acc-head").getAttribute("aria-expanded"), "true");
  assert.equal(h.api.back(), true);
  assert.equal(h.body.querySelector(".rm-doc-search input").value, "");

  assert.equal(h.api.back(), true);
  assert.deepEqual(h.historyCalls.at(-1), ["back"]);
});

test("deep-link /docs/faq?issue=saved-box and /docs/faq-sync preselect matching symptom", t => {
  const h1 = createDomHarness(t, { pathname: "/docs/faq", search: "?issue=saved-box", lang: "zh-TW" });
  assert.equal(h1.body.querySelector("#rm-docs-home").hidden, true);
  assert.ok(h1.body.querySelector(".rm-doc-solution"));
  const active1 = h1.body.querySelector('.rm-doc-issue-btn[aria-pressed="true"]');
  assert.match(active1.textContent, /第 2 步/);
  assert.equal(h1.api.back(), true);
  assert.deepEqual(h1.historyCalls.at(-1), ["back"]);

  const h2 = createDomHarness(t, { pathname: "/docs/faq-sync" });
  const active2 = h2.body.querySelector('.rm-doc-issue-btn[aria-pressed="true"]');
  assert.match(active2.textContent, /森空岛同步/);
  assert.ok(h2.body.querySelector('.rm-doc-solution a[href="/skland"]'));
});

test("illustrated guides use bundled screenshots, restore scroll and keep the Android-only URL reloadable", t => {
  const h = createDomHarness(t, { pathname: "/docs", offlineStatus: "off" });
  const root = h.body.querySelector("#rm-docs");
  const articles = root.querySelectorAll(".rm-doc-acc .rm-doc-item");
  assert.equal(articles.length, 22);
  const images = new Set();
  const slugs = new Set();
  for (let i = 0; i < articles.length; i++) {
    root.scrollTop = 142;
    root.querySelectorAll(".rm-doc-acc .rm-doc-item")[i].click();
    slugs.add(h.loc.pathname + h.loc.search);
    assert.ok(root.querySelector(".rm-doc-head h2").textContent);
    assert.ok(root.querySelectorAll(".rm-doc-steps li").length >= 3);
    for (const img of root.querySelectorAll(".rm-guide-image img")) {
      assert.match(img.src, /^\/\.riic-mobile\/guide\/[a-z][a-z0-9-]{0,39}\.png$/);
      const name = img.src.split("/").pop();
      const png = readFileSync(join(__dirname, "../assets/guide", name));
      assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [720, 1560]);
      images.add(name);
    }
    assert.equal(h.api.back(), true);
    assert.equal(root.scrollTop, 142);
  }
  assert.equal(slugs.size, articles.length);
  assert.ok(images.size >= articles.length);
  root.querySelector(".rm-doc-shortcuts button").click();
  assert.equal(h.loc.pathname + h.loc.search, "/docs?guide=schedule-popup");
  const reload = createDomHarness(t, { pathname: h.loc.pathname, search: h.loc.search, lang: "en" });
  assert.match(reload.body.querySelector(".rm-doc-head h2").textContent, /Schedule generated/);
  const image = root.querySelector(".rm-guide-image img");
  image.naturalWidth = 720;
  root.scrollTop = 206;
  image.parentElement.click();
  assert.ok(h.body.querySelector("dialog.rm-guide-viewer[open]"));
  assert.equal(h.api.back(), true);
  assert.equal(h.body.querySelector("dialog.rm-guide-viewer"), null);
  assert.equal(root.scrollTop, 206);
  assert.ok(root.querySelector(".rm-doc-head"));
  image.onerror();
  assert.equal(root.querySelectorAll(".rm-guide-image").length, 2);
  assert.ok(root.querySelector(".rm-doc-steps li p").textContent);
});

test("day and night instructions cover every bundled screenshot, including offline troubleshooting", t => {
  const h = createDomHarness(t, { pathname: "/docs", offlineStatus: "off" });
  const root = h.body.querySelector("#rm-docs");
  const dir = join(__dirname, "../assets/guide");
  const seen = new Set();
  for (const dark of [false, true]) {
    h.docEl.classList.toggle("dark", dark);
    const n = root.querySelectorAll(".rm-doc-acc .rm-doc-item").length;
    for (let i = 0; i < n; i++) {
      root.querySelectorAll(".rm-doc-acc .rm-doc-item")[i].click();
      const files = Array.from(root.querySelectorAll(".rm-guide-image img"), img => img.src.split("/").pop());
      assert.ok(files.length, h.loc.search);
      if (h.loc.search === "?guide=connection") {
        assert.deepEqual(files, ["loading", "offline", "connect-help"].map(name => name + (dark ? "-night" : "") + ".png"));
        assert.match(root.querySelector(".rm-doc-steps").textContent, /连接帮助/);
      }
      if (h.loc.search === "?guide=room-products") {
        assert.deepEqual(files, ["rooms", "recipe", "orders"].map(name => name + (dark ? "-night" : "") + ".png"));
        assert.match(root.querySelector(".rm-doc-steps").textContent, /作战记录.*龙门商法/);
      }
      if (h.loc.search === "?guide=dorm-beds") {
        assert.deepEqual(files, ["bed-room", "bed-open", "bed-locked"].map(name => name + (dark ? "-night" : "") + ".png"));
        assert.match(root.querySelector(".rm-doc-steps").textContent, /排班编辑.*宿舍 1.*第三张床.*解锁/);
      }
      for (const name of files) {
        if (seen.has(name)) continue;
        const png = readFileSync(join(dir, name));
        assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", name);
        assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [720, 1560], name);
        seen.add(name);
      }
      assert.equal(h.api.back(), true);
    }
  }
  assert.deepEqual([...seen].sort(), readdirSync(dir).filter(name => name.endsWith(".png")).sort());
});

test("image guide starts with the shift and keeps optional instructions collapsed", t => {
  const h = createDomHarness(t, { pathname: "/docs", search: "?guide=save-image" });
  const guide = h.body.querySelector(".rm-doc-article");
  assert.match(guide.querySelector("h2").textContent, /保存到相册/);
  assert.equal(guide.querySelector(".rm-doc-head p").textContent, "每班存一张长图。");
  const steps = guide.querySelectorAll(".rm-doc-steps li");
  assert.equal(steps.length, 3);
  assert.equal(steps[0].querySelector("p").textContent, "在「自动排班」里选好班次。");
  assert.equal(steps[1].querySelector("p").textContent, "点「导出图片」。");
  assert.ok(steps[0].querySelector(".rm-guide-choose img"));
  assert.ok(steps[1].querySelector(".rm-guide-export img"));
  assert.equal(steps[2].querySelector("p").textContent, "点「保存到相册」，就能在手机相册里看到排班图。");
  assert.equal(steps[2].querySelector("img").src, "/.riic-mobile/guide/album.png");
  const [folder, range] = guide.querySelectorAll("details.rm-doc-extra");
  assert.equal(guide.querySelector("details[open]"), null);
  assert.match(folder.textContent, /另存到文件夹.*选择文件夹.*保存/);
  assert.equal(folder.querySelector("img").src, "/.riic-mobile/guide/save-image.png");
  assert.doesNotMatch(folder.querySelector("button").ariaLabel, /第 4 步/);
  assert.match(range.textContent, /维护中.*导出图片范围.*一班/);
  assert.equal(range.querySelector("img").src, "/.riic-mobile/guide/settings.png");
  assert.equal(range.querySelector(".rm-doc-cta").href, "/settings#riic-mobile-scheduling");
});

test("only direct searches open the matching save instructions, including offline", t => {
  for (const localGuide of [true, false]) {
    const h = createDomHarness(t, localGuide
      ? { localGuide, documentUrl: "file:///android_asset/offline-guide.html" } : { pathname: "/docs" });
    const root = h.body.querySelector("#rm-docs");
    for (const [query, expected] of [["维护中", /导出图片范围/], ["重命名", /选择文件夹/], ["导出图片", null]]) {
      const input = root.querySelector(".rm-doc-search input");
      input.value = query;
      input.dispatchEvent({ type: "input" });
      root.querySelector(".rm-doc-item").click();
      assert.match(root.querySelector(".rm-doc-head h2").textContent, /保存到相册/);
      const open = root.querySelectorAll("details[open]");
      assert.equal(open.length, expected ? 1 : 0);
      if (expected) assert.match(open[0].textContent, expected);
      if (localGuide) assert.equal(root.querySelector("a"), null);
      root.querySelector("details").setAttribute("open", "");
      root.scrollTop = 408;
      root.querySelector(".rm-doc-rel .rm-doc-item").click();
      assert.equal(h.api.back(), true);
      assert.equal(root.querySelector("details").hasAttribute("open"), true);
      assert.equal(root.scrollTop, 408);
      assert.equal(h.api.back(), true);
      assert.equal(root.querySelector(".rm-doc-search input").value, query);
    }
  }
});

test("folder-only devices get an accurate last step for both automatic and manual images", t => {
  for (const localGuide of [true, false]) {
    const h = createDomHarness(t, { canSaveToAlbum: false, localGuide,
      ...(localGuide ? { documentUrl: "file:///android_asset/offline-guide.html" } : { pathname: "/docs" }) });
    const root = h.body.querySelector("#rm-docs");
    const input = root.querySelector(".rm-doc-search input");
    input.value = "保存到相册";
    input.dispatchEvent({ type: "input" });
    root.querySelector(".rm-doc-item").click();
    const guide = root.querySelector(".rm-doc-article");
    assert.equal(guide.querySelector("h2").textContent, "保存排班图");
    const last = guide.querySelectorAll(".rm-doc-steps li")[2];
    assert.equal(last.querySelector("p").textContent, "选好文件夹，点「保存」。");
    assert.match(last.querySelector("img").src, /\/save-image\.png$/);
    assert.equal(guide.querySelectorAll("details").length, 1);
    assert.doesNotMatch(guide.textContent, /保存到相册|另存到文件夹/);
    guide.querySelectorAll(".rm-doc-rel .rm-doc-item")[1].click();
    assert.match(root.querySelector(".rm-doc-steps").textContent, /作业图.*选好文件夹后点「保存」/);
    assert.doesNotMatch(root.querySelector(".rm-doc-steps").textContent, /保存到相册/);
  }
});

test("specific folder searches lead to the image instructions even when other guides mention folders", t => {
  for (const [lang, query, label] of [["en", "folder", /Save to a folder/],
    ["en", "under maintenance", /Under maintenance/], ["zh-TW", "維護中", /按鈕顯示/]]) {
    const h = createDomHarness(t, { pathname: "/docs", lang });
    const guide = h.body.querySelector("#rm-docs");
    const field = guide.querySelector(".rm-doc-search input");
    field.value = query;
    field.dispatchEvent({ type: "input" });
    guide.querySelector(".rm-doc-item").click();
    assert.equal(h.loc.search, "?guide=save-image");
    assert.match(guide.querySelector(".rm-doc-extra[open] summary").textContent, label);
  }
});

test("theme changes swap album screenshots without resetting the guide, search or magnification", t => {
  for (const [localGuide, format, extension] of [
    [true, "", ".png"], [false, "", ".png"], [true, "webp", ".webp"],
    [false, "webp", ".png"], [true, "unknown", ".png"]
  ]) {
    const h = createDomHarness(t, {
      ...(localGuide ? { documentUrl: "file:///android_asset/offline-guide.html", localGuide, storageReadOnly: true }
        : { pathname: "/docs" }),
      arrange({ body }) { if (format) body.parentElement.dataset.guideFormat = format; }
    });
    const root = h.body.querySelector("#rm-docs");
    const search = root.querySelector(".rm-doc-search input");
    search.value = "第 2 班排班图 (1).png";
    search.dispatchEvent({ type: "input" });
    root.querySelector(".rm-doc-item").click();
    const shot = root.querySelectorAll(".rm-doc-steps li")[2].querySelector("img");
    root.scrollTop = 532;
    shot.naturalWidth = 720;
    shot.parentElement.click();
    const dialog = h.body.querySelector("dialog.rm-guide-viewer[open]");
    const pan = dialog.querySelector(".rm-guide-pan");
    const image = pan.querySelector("img");
    const zoom = dialog.querySelector("[aria-pressed]");
    const heading = dialog.querySelector("strong");
    const resize = h.sizes.get(dialog);
    dialog.clientWidth = pan.clientWidth = 320;
    dialog.clientHeight = 615;
    pan.clientHeight = 563;
    heading.offsetHeight = 190;
    image.naturalWidth = 720;
    image.getBoundingClientRect = () => ({ width: 260, height: 563 });
    pan.getBoundingClientRect = () => ({ width: pan.clientWidth, height: pan.clientHeight });
    image.onload();
    assert.equal(heading.textContent, "第 3 步");
    assert.match(dialog.getAttribute("aria-label"), /保存到相册/);
    zoom.click();
    pan.scrollTop = 143;
    pan.scrollLeft = 45;
    for (const dark of [true, false]) {
      h.docEl.classList.toggle("dark", dark);
      for (const obs of h.observers) {
        if (obs.target === h.docEl && obs.options.attributeFilter?.includes("class")) {
          obs.cb([{ target: h.docEl, type: "attributes", attributeName: "class" }]);
        }
      }
      image.onload?.();
      resize();
      const base = localGuide ? "file:///android_asset/guide/" : "/.riic-mobile/guide/";
      assert.equal(shot.src, base + (dark ? "album-night" : "album") + extension);
      assert.equal(image.src, shot.src);
      assert.equal(image.isConnected, true);
      assert.equal(zoom.getAttribute("aria-pressed"), "true");
      assert.deepEqual([pan.scrollTop, pan.scrollLeft, root.scrollTop], [143, 45, 532]);
    }
    dialog.clientWidth = pan.clientWidth = 615;
    dialog.clientHeight = 320;
    pan.clientHeight = 268;
    heading.offsetHeight = 40;
    resize();
    assert.match(heading.textContent, /保存到相册/);
    assert.equal(image.style.width, "615px");
    assert.equal(h.api.back(), true);
    assert.equal(h.sizes.has(dialog), false);
    assert.equal(h.api.back(), true);
    assert.equal(root.querySelector(".rm-doc-search input").value, search.value);
  }
});

test("opening help from Me leaves the current draft, history and profile scroll in place", t => {
  const h = createDomHarness(t, { pathname: "/manual", workbenchArea: "manual", search: "?draft=local" });
  const profile = h.body.querySelector("#rm-profile");
  const guide = h.body.querySelector("#rm-docs");
  const area = h.body.querySelector("[data-app-scroll-area]");
  h.body.querySelector("#rm-me").click();
  profile.scrollTop = 320;
  h.body.querySelector("#rm-open-guide").click();
  assert.equal(profile.hasAttribute("inert"), true);
  assert.equal(guide.hidden, false);
  guide.querySelector(".rm-doc-hero").click();
  assert.match(guide.querySelector(".rm-doc-head h2").textContent, /3 步/);
  assert.equal(h.api.back(), true);
  assert.equal(guide.hidden, false);
  assert.equal(h.api.back(), true);
  assert.equal(guide.hidden, true);
  assert.equal(profile.hasAttribute("inert"), false);
  assert.equal(profile.scrollTop, 320);
  assert.equal(profile.hidden, false);
  assert.equal(h.loc.pathname + h.loc.search, "/manual?draft=local");
  assert.equal(h.locationCalls.length, 0);
  assert.equal(h.historyCalls.length, 0);
  h.body.querySelector("#rm-open-guide").click();
  h.body.querySelector("#rm-plan").click();
  assert.equal(guide.hidden, true);
  assert.equal(profile.hidden, true);
  assert.equal(h.body.querySelector("[data-app-scroll-area]"), area);
});

test("multi-shift headers have a sticky target on older WebViews and keep the IME opt-out", t => {
  for (const [workbenchArea, shifts, marked] of [
    ["calculator", 2, true], ["manual", 3, true], ["manual", 1, false], ["mower", 2, false]
  ]) {
    const h = createDomHarness(t, { workbenchArea, arrange({area}) {
      area.insertAdjacentHTML("beforeend", '<div data-schedule-toolbar><div data-schedule-view-controls>' +
        '<div data-slot="tabs"><div data-shift-tabs>' + '<button role="tab"></button>'.repeat(shifts) +
        '</div></div></div></div>');
    } });
    const toolbar = h.body.querySelector("[data-schedule-toolbar]");
    assert.equal(toolbar.hasAttribute("data-rm-shifts"), marked);
    h.api.keyboard(true);
    assert.equal(h.docEl.hasAttribute("data-rm-ime"), true);
    h.api.keyboard(false);
    assert.equal(h.docEl.hasAttribute("data-rm-ime"), false);
  }
});

test("partially visible shift labels reveal only the selected tab and preserve the board position", t => {
  for (const workbenchArea of ["calculator", "manual"]) {
    const h = createDomHarness(t, { workbenchArea, arrange({area}) {
      area.insertAdjacentHTML("beforeend", '<div data-shift-tabs><button role="tab" aria-selected="true"><span>第三班</span></button></div>');
    } });
    const area = h.body.querySelector("[data-app-scroll-area]");
    const row = area.querySelector("[data-shift-tabs]");
    const tab = row.firstElementChild;
    area.scrollTop = 437;
    row.scrollWidth = 248;
    row.clientWidth = 216;
    row.scrollLeft = 0;
    row.getBoundingClientRect = () => ({left:14,right:230});
    tab.getBoundingClientRect = () => ({left:177,right:256.2});
    tab.scrollIntoView = () => assert.fail("must not reposition the workbench");
    h.click(tab.firstElementChild);
    assert.equal(row.scrollLeft, 27);
    tab.getBoundingClientRect = () => ({left:50,right:118});
    h.click(tab);
    assert.equal(row.scrollLeft, 27);
    tab.getBoundingClientRect = () => ({left:-12.2,right:70});
    tab.setAttribute("aria-selected", "false");
    h.click(tab);
    assert.equal(row.scrollLeft, 27);
    tab.setAttribute("aria-selected", "true");
    h.click(tab);
    assert.equal(row.scrollLeft, 0);
    assert.equal(area.scrollTop, 437);
  }
});

test("reflow and explicit mode returns preserve the visible facility without fighting user scroll", async t => {
  const req = require("../tools/stage-mobile-css.mjs").webRequire();
  const { chromium } = req(process.env.RIIC_PLAYWRIGHT || "playwright");
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width:390, height:844 } });
  const rooms = ["control","manufacture","dormitory","recycle"].map(group =>
    '<section data-list-room-group="' + group + '"><div><button aria-expanded="true"><h3>' + group + '</h3></button></div>' +
    (group === "recycle" ? [1] : [1,2,3,4]).map(i => '<div data-schedule-room="' + group + i + '">' + group + i + '</div>').join("") + '</section>').join("");
  const body = '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<div data-workbench-shell data-workbench-hydrated="true"><div data-app-scroll-area="calculator">' +
    '<header data-app-topbar><div class="app-content-track"></div></header>' +
    '<button hidden data-primary-navigation-page="manual"></button><button hidden data-primary-navigation-page="calculator"></button>' +
    '<div data-manual-editor-board data-board-mode="edit"><div data-schedule-toolbar><div data-schedule-view-controls>' +
    '<div data-slot="tabs"><div data-shift-tabs><button role="tab">1</button><button role="tab">2</button></div></div>' +
    '</div></div><div data-plan-board>' + rooms + '</div></div></div></div>';
  await page.route("**/*", route => route.request().isNavigationRequest() && route.request().url() === "https://riic.autos/"
    ? route.fulfill({ contentType: "text/html", body }) : route.abort());
  await page.goto("https://riic.autos/");
  await page.evaluate(() => {
    const area = document.querySelector("[data-app-scroll-area]");
    for (const link of area.querySelectorAll("[data-primary-navigation-page]")) {
      link.onclick = () => {
        area.dataset.appScrollArea = link.dataset.primaryNavigationPage;
        area.scrollTop = 0;
      };
    }
  });
  await page.addScriptTag({ content: "(" + mobileSource + ")(" +
    JSON.stringify(readFileSync(join(__dirname, "../assets/mobile.css"), "utf8")) +
    ',false,"test","test","off","on",false,true,false)' });
  await page.addStyleTag({ content:
    "body{margin:0}[data-app-scroll-area]{height:100vh!important;overflow:auto!important;overflow-anchor:none}" +
    "[data-app-topbar]{height:57px;position:sticky;top:0}[data-schedule-room]{height:226px!important}" +
    "@media(min-width:768px){[data-app-topbar]{display:none!important}[data-schedule-room]{height:121px!important}}" });
  const area = page.locator("[data-app-scroll-area]");
  const read = () => page.locator('[data-schedule-room="dormitory2"]').evaluate(n => n.getBoundingClientRect().top);
  const settle = () => page.evaluate(() => new Promise(done =>
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())))));
  await page.locator(".rm-room-jump select").waitFor();
  await area.evaluate(n => { n.scrollTop += n.querySelector('[data-schedule-room="dormitory2"]').getBoundingClientRect().top - 132; });
  await settle();
  assert.ok(Math.abs(await read() - 132) < 2);
  await area.evaluate(n => {
    n.style.setProperty("overflow-anchor", "auto", "important");
    window.addEventListener("resize", () => {
      n.dataset.anchorDuringResize = getComputedStyle(n).overflowAnchor;
    }, { once: true });
  });
  await page.setViewportSize({width:844,height:390});
  await settle();
  assert.equal(await area.getAttribute("data-anchor-during-resize"), "none");
  const landscape = await read();
  assert.ok(landscape >= 0 && landscape < 70, "room was lost in landscape at " + landscape);
  await page.setViewportSize({width:390,height:844});
  await settle();
  assert.ok(Math.abs(await read() - 132) < 2);
  await page.locator("#rm-mode [data-mode=manual]").tap();
  await settle();
  assert.equal(await area.evaluate(n => n.scrollTop), 0);
  await page.locator("#rm-mode [data-mode=calculator]").tap();
  await settle();
  assert.ok(Math.abs(await read() - 132) < 2);
  // A short landscape card can clamp the visible portion of a tall room.
  // Turning back without touching the page should recover the original offset.
  await area.evaluate(n => {
    n.dispatchEvent(new WheelEvent("wheel", {bubbles:true}));
    n.scrollTop += n.querySelector('[data-schedule-room="dormitory2"]').getBoundingClientRect().top + 39;
  });
  await settle();
  await page.setViewportSize({width:844,height:390});
  await settle();
  await page.setViewportSize({width:390,height:844});
  await settle();
  assert.ok(Math.abs(await read() + 39) < 2);
  await area.evaluate(n => { n.dispatchEvent(new WheelEvent("wheel", {bubbles:true})); n.scrollTop = 0; });
  await page.waitForTimeout(400);
  assert.equal(await area.evaluate(n => n.scrollTop), 0);
  assert.deepEqual(await area.evaluate(n => [n.style.overflowAnchor, n.style.getPropertyPriority("overflow-anchor")]),
    ["auto", "important"]);
  // At the bottom the selected group cannot be aligned below the sticky tabs.
  const select = page.locator(".rm-room-jump select");
  const caption = page.locator(".rm-room-jump span");
  const textNode = await caption.evaluateHandle(n => n.firstChild);
  await select.selectOption("recycle");
  await settle();
  assert.equal(await caption.innerText(), "recycle");
  // Replacing a node makes the site's scrollbars measure the complete board.
  assert.ok(await caption.evaluate((n, original) => n.firstChild === original, textNode));
  assert.match(await select.getAttribute("aria-label"), /recycle/);
  await area.evaluate(n => { n.dispatchEvent(new WheelEvent("wheel", {bubbles:true})); n.scrollTop -= 160; });
  await settle();
  assert.doesNotMatch(await select.getAttribute("aria-label"), /recycle/);
  // A search result or accessibility action can scroll without a wheel,
  // keydown or pointer event, including during the resize itself.
  await page.evaluate(() => window.addEventListener("resize", () => {
    document.querySelector('[data-schedule-room="manufacture2"]').scrollIntoView({ block: "center", behavior: "instant" });
  }, { once: true }));
  await page.setViewportSize({width:844,height:390});
  await page.waitForTimeout(400);
  const result = page.locator('[data-schedule-room="manufacture2"]');
  const shown = await result.boundingBox();
  assert.ok(shown.y >= 0 && shown.y + shown.height <= 390, "a requested jump was overridden");
  await page.setViewportSize({width:390,height:844});
  await settle();
  const resumed = await result.boundingBox();
  assert.ok(resumed.y < 844 && resumed.y + resumed.height > 0, "a stale offset returned");
});

test("image export locks shifts, facilities and board until completion and releases only its own controls", t => {
  const h = createDomHarness(t, { workbenchArea: "calculator", arrange({area}) {
    area.insertAdjacentHTML("beforeend", '<div data-schedule-toolbar><div data-schedule-view-controls>' +
      '<div><div data-shift-tabs role="tablist"></div><label class="rm-room-jump"><select></select></label></div>' +
      '<label><select id="shift"></select></label><div role="tablist" inert></div>' +
      '<button aria-busy="true"></button><div data-calculator-export-actions="mobile">' +
      '<button aria-busy="false" disabled></button></div><button id="fold"></button></div></div>' +
      '<div data-plan-board><button aria-expanded="true"></button></div>');
  } });
  const toolbar = h.body.querySelector("[data-schedule-toolbar]");
  const watcher = h.observers.find(obs => obs.target === toolbar);
  assert.ok(watcher.options.attributeFilter.includes("aria-busy"));
  const tabs = toolbar.querySelector("[data-shift-tabs]");
  const original = toolbar.querySelector("[inert]");
  const select = toolbar.querySelector("#shift");
  const roomJump = toolbar.querySelector(".rm-room-jump select");
  const button = toolbar.querySelector("[data-calculator-export-actions] button");
  const board = h.body.querySelector("[data-plan-board]");
  const fold = toolbar.querySelector("#fold");
  assert.equal(tabs.hasAttribute("inert"), false);
  button.setAttribute("aria-busy", "true");
  watcher.cb([]);
  assert.ok(tabs.hasAttribute("inert") && select.hasAttribute("inert"));
  assert.ok(roomJump.hasAttribute("inert") && roomJump.disabled);
  assert.ok(board.hasAttribute("inert") && fold.hasAttribute("inert"));
  assert.equal(button.hasAttribute("inert"), false);
  assert.equal(h.api.back(), true);
  assert.match(h.body.querySelector("#rm-feedback").textContent, /正在导出/);
  assert.equal(h.historyCalls.length, 0);
  tabs.remove();
  const views = toolbar.querySelector("[data-schedule-view-controls]");
  views.insertAdjacentHTML("beforeend", '<div data-shift-tabs></div>');
  const next = views.querySelector("[data-shift-tabs]");
  watcher.cb([]);
  assert.equal(tabs.hasAttribute("inert"), false);
  assert.equal(next.hasAttribute("inert"), true);
  button.setAttribute("aria-busy", "false");
  watcher.cb([]);
  assert.equal(next.hasAttribute("inert") || select.hasAttribute("inert"), false);
  assert.equal(roomJump.disabled || roomJump.hasAttribute("inert") || board.hasAttribute("inert") || fold.hasAttribute("inert"), false);
  assert.ok(original.hasAttribute("inert") && button.hasAttribute("disabled"));
  button.setAttribute("aria-busy", "true");
  watcher.cb([]);
  button.remove();
  watcher.cb([]);
  assert.equal(next.hasAttribute("inert"), false);
  assert.equal(roomJump.disabled || board.hasAttribute("inert"), false);
  assert.equal(h.api.back(), false);
});

test("export reserves only the space used by hidden room feedback controls and releases it on failure", t => {
  const h = createDomHarness(t, { workbenchArea: "calculator", arrange({area}) {
    area.insertAdjacentHTML("beforeend", '<div data-schedule-toolbar><div data-calculator-export-actions="mobile"><button></button></div></div>' +
      '<div data-plan-board data-hide-images><section data-list-room-group>' +
      '<div data-schedule-room="control"><span class="absolute" data-html2canvas-ignore></span></div>' +
      '<div data-schedule-room="meeting"><span class="absolute"></span></div>' +
      '<div data-schedule-room="recycle"></div></section></div>');
  } });
  const toolbar = h.body.querySelector("[data-schedule-toolbar]");
  const watcher = h.observers.find(obs => obs.target === toolbar);
  const board = h.body.querySelector("[data-plan-board]");
  const flagged = () => Array.from(board.querySelectorAll("[data-rm-export-feedback]"), n => n.getAttribute("data-schedule-room"));
  assert.deepEqual(flagged(), []);
  const button = toolbar.querySelector("button");
  button.setAttribute("aria-busy", "true");
  watcher.cb([]);
  assert.deepEqual(flagged(), ["control"]);
  watcher.cb([]);
  assert.deepEqual(flagged(), ["control"]);
  button.setAttribute("aria-busy", "false");
  watcher.cb([]);
  assert.deepEqual(flagged(), []);
  button.setAttribute("aria-busy", "true");
  watcher.cb([]);
  button.remove();
  watcher.cb([]);
  assert.deepEqual(flagged(), []);
});

test("export protects the live board from navigation and clears only its own feedback", t => {
  const h = createDomHarness(t, { workbenchArea: "calculator", arrange({area}) {
    area.insertAdjacentHTML("beforeend", '<button data-skland-account-control><span></span></button>' +
      '<div data-schedule-toolbar><div data-calculator-export-actions="mobile"><button></button></div></div>' +
      '<div data-plan-board></div>');
  } });
  const toolbar = h.body.querySelector("[data-schedule-toolbar]");
  const watch = h.observers.find(obs => obs.target === toolbar);
  const exporting = busy => {
    toolbar.querySelector("button").setAttribute("aria-busy", String(busy));
    watch.cb([]);
  };
  exporting(true);
  // A drawer can mount after the export starts. Links nested inside it must
  // not unmount the board or switch games while its images are still loading.
  h.body.insertAdjacentHTML("beforeend", '<a data-primary-navigation-page="manual"><span></span></a>' +
    '<button data-game-switcher></button><a data-docs-link></a><button data-sidebar-account-trigger></button>');
  const targets = ["#rm-me b", "#rm-mode [data-mode=manual]", "[data-skland-account-control] span",
    "[data-primary-navigation-page] span", "[data-game-switcher]", "[data-docs-link]", "[data-sidebar-account-trigger]"]
    .map(selector => h.body.querySelector(selector));
  for (const node of targets) {
    assert.ok(node);
    const event = h.click(node);
    assert.ok(event.defaultPrevented && event.stopped);
  }
  // Base UI opens the game switcher on pointerdown, before a click can cancel navigation.
  assert.ok(h.click(h.body.querySelector("[data-game-switcher]"), "pointerdown").stopped);
  assert.equal(h.body.querySelector("#rm-me").getAttribute("aria-disabled"), "true");
  assert.equal(targets[1].getAttribute("aria-disabled"), "true");
  assert.ok(!h.click(h.body.querySelector("#rm-plan")).defaultPrevented);
  assert.match(h.body.querySelector("#rm-feedback").textContent, /正在导出/);
  exporting(false);
  assert.equal(h.body.querySelector("#rm-feedback"), null);
  assert.ok(!targets[1].hasAttribute("aria-disabled"));
  for (const node of targets) assert.ok(!h.click(node).defaultPrevented);
  assert.ok(!h.click(h.body.querySelector("[data-game-switcher]"), "pointerdown").defaultPrevented);
  exporting(true);
  h.api.back();
  h.network(false, false);
  exporting(false);
  assert.match(h.body.querySelector("#rm-feedback").textContent, /网络已断开/);
});

test("export prepares offscreen portraits on the active board only and respects data preferences", t => {
  for (const [options, enabled] of [
    [{}, true], [{ preloadPref: "off" }, false], [{ saveData: true }, false],
    [{ settings: { showImages: false } }, false], [{ hide: true }, false], [{ offline: true }, false]
  ]) {
    const portrait = '<img data-operator-portrait loading="lazy" src="/images/operator-portraits/002_amiya.webp">';
    const h = createDomHarness(t, { workbenchArea: "calculator", ...options, arrange({area}) {
      area.insertAdjacentHTML("beforeend", '<div data-schedule-toolbar><div data-calculator-export-actions="desktop">' +
        '<button aria-busy="false"></button></div></div><div data-plan-board>' + portrait + portrait +
        '<div hidden>' + portrait + '</div><img loading="lazy" src="/icon.png">' +
        '<img data-operator-portrait loading="lazy" src="https://other.example/avatar.png"></div>' + portrait);
      if (options.hide) area.querySelector("[data-plan-board]").setAttribute("data-hide-images", "");
    } });
    const toolbar = h.body.querySelector("[data-schedule-toolbar]");
    const watcher = h.observers.find(obs => obs.target === toolbar);
    const images = toolbar.parentElement.querySelectorAll('img[loading="lazy"]');
    assert.equal(images.length, 6);
    if (options.offline) h.network(false, false);
    images[1].complete = true;
    toolbar.querySelector("button").setAttribute("aria-busy", "true");
    watcher.cb([]);
    assert.equal(images[0].getAttribute("loading"), enabled ? "eager" : "lazy");
    assert.ok(images.slice(1).every(img => img.getAttribute("loading") === "lazy"));
    toolbar.querySelector("button").setAttribute("aria-busy", "false");
    watcher.cb([]);
    assert.ok(images.every(img => img.getAttribute("loading") === "lazy"));
  }
});

test("Back from settings resumes the original guide and its expanded instructions only when opened there", t => {
  for (const original of ["manual", "settings"]) {
    const pathname = "/" + original;
    const h = createDomHarness(t, { pathname, workbenchArea: original, arrange({area}) {
      area.insertAdjacentHTML("beforeend", '<button data-primary-navigation-page="settings"></button>' +
        '<div data-user-settings-page><section data-settings-group="scheduling"><h3>排班与导出</h3>' +
        '<p>说明</p><div><button>setting</button></div></section></div>');
    } });
    const area = h.body.querySelector("[data-app-scroll-area]");
    const docs = h.body.querySelector("#rm-docs");
    const profile = h.body.querySelector("#rm-profile");
    const link = area.querySelector("[data-primary-navigation-page]");
    link.onclick = () => {
      h.loc.pathname = "/settings";
      area.dataset.appScrollArea = "settings";
      h.observers.find(obs => obs.target === area && obs.options.attributeFilter.includes("data-app-scroll-area")).cb([]);
    };
    function leaveSettings() {
      assert.equal(h.docEl.dataset.rmPage, "settings");
      assert.equal(docs.hidden, true);
      assert.equal(h.api.back(), true);
      if (original !== "settings") {
        assert.deepEqual(h.historyCalls.at(-1), ["back"]);
        h.loc.pathname = pathname;
        area.dataset.appScrollArea = original;
        h.popstate();
      }
    }
    h.body.querySelector("#rm-me").click();
    profile.scrollTop = 546;
    h.body.querySelector("#rm-open-guide").click();
    const input = docs.querySelector(".rm-doc-search input");
    input.value = "第 2 班排班图.png";
    input.dispatchEvent({ type: "input" });
    docs.querySelector(".rm-doc-item").click();
    const details = docs.querySelectorAll("details")[1];
    details.setAttribute("open", "");
    docs.scrollTop = 713;
    // An account refresh may temporarily shorten the list underneath the reader.
    profile.scrollTop = 74;
    details.querySelector(".rm-doc-cta").click();
    leaveSettings();
    assert.equal(profile.hasAttribute("inert"), true);
    assert.equal(docs.hidden, false);
    assert.equal(docs.scrollTop, 713);
    assert.match(docs.querySelector("details[open] summary").textContent, /维护中/);
    profile.scrollTop = 87;
    assert.equal(h.api.back(), true);
    assert.equal(docs.querySelector(".rm-doc-search input").value, input.value);
    assert.equal(h.api.back(), true);
    assert.equal(h.api.back(), true);
    assert.equal(docs.hidden, true);
    assert.equal(profile.hidden, false);
    assert.equal(profile.scrollTop, 546);
    const row = profile.querySelectorAll("button.rm-row").find(el => el.textContent === "排班与导出");
    row.click();
    leaveSettings();
    assert.equal(docs.hidden, true);
    assert.equal(profile.hidden, false);
    assert.equal(profile.hasAttribute("inert"), false);
    assert.equal(h.loc.pathname, pathname);
    assert.doesNotMatch(JSON.stringify([h.historyCalls, ...h.storageData]), /排班图/);
  }
});

test("guide answers follow the selected question, with separate Back steps for answer and search", t => {
  const h = createDomHarness(t, { pathname: "/docs" });
  const root = h.body.querySelector("#rm-docs");
  const input = root.querySelector(".rm-doc-search input");
  input.value = "排班";
  input.dispatchEvent({ type: "input" });
  const buttons = () => root.querySelectorAll(".rm-doc-issue-btn");
  assert.ok(buttons().length > 1);
  root.scrollTop = 126;
  buttons()[0].click();
  const selected = buttons()[0];
  const solution = root.querySelector(".rm-doc-solution");
  assert.equal(selected.nextElementSibling, solution);
  assert.equal(selected.getAttribute("aria-controls"), solution.id);
  assert.equal(solution.getAttribute("aria-labelledby"), selected.id);
  assert.equal(selected.getAttribute("aria-expanded"), "true");
  root.scrollTop = 273;
  buttons()[1].click();
  assert.equal(buttons()[0].getAttribute("aria-expanded"), "false");
  assert.equal(buttons()[1].nextElementSibling, root.querySelector(".rm-doc-solution"));
  assert.equal(h.api.back(), true);
  assert.equal(root.querySelector(".rm-doc-solution"), null);
  assert.equal(root.scrollTop, 126);
  assert.equal(root.querySelector(".rm-doc-search input").value, "排班");
  assert.equal(h.api.back(), true);
  assert.equal(root.querySelector(".rm-doc-search input").value, "");
  assert.equal(root.scrollTop, 0);
  buttons()[4].click();
  root.scrollTop = 187;
  buttons()[4].click();
  assert.equal(root.querySelector(".rm-doc-solution"), null);
  assert.equal(root.scrollTop, 0);
});

test("guide search narrows topics, can collapse a single suggested issue and clears stale links", t => {
  const h = createDomHarness(t, { pathname: "/docs/faq", search: "?issue=busy" });
  const input = h.body.querySelector(".rm-doc-search input");
  input.value = "倒计时";
  input.dispatchEvent({ type: "input" });
  assert.equal(h.loc.pathname + h.loc.search, "/docs");
  assert.equal(h.body.querySelectorAll(".rm-doc-issue-btn").length, 1);
  assert.ok(h.body.querySelector(".rm-doc-solution"));
  h.body.querySelector(".rm-doc-issue-btn").click();
  assert.equal(h.body.querySelector(".rm-doc-solution"), null);
  input.value = "排班 弹窗";
  input.dispatchEvent({ type: "input" });
  assert.match(h.body.querySelector(".rm-doc-count").textContent, /找到/);
  assert.match(h.body.querySelector(".rm-doc-item strong").textContent, /弹窗/);
  h.body.querySelector(".rm-doc-item").click();
  h.body.querySelector("#rm-docs-home").click();
  assert.equal(h.body.querySelector(".rm-doc-search input").value, "");
  assert.equal(h.body.querySelector(".rm-doc-count").textContent, "");
});

test("guide search prioritizes titles, handles phone punctuation and returns to the same results", t => {
  const h = createDomHarness(t, { pathname: "/docs" });
  const root = h.body.querySelector("#rm-docs");
  const search = query => {
    const field = root.querySelector(".rm-doc-search input");
    field.value = query;
    field.dispatchEvent({ type: "input" });
    return root.querySelector(".rm-doc-item");
  };
  for (const [query, slug] of [
    ["ＰＮＧ", "save-image"], ["下载图片", "save-image"], ["保存到相册", "save-image"],
    ["相簿", "save-image"], ["gallery", "save-image"],
    ["图片保存在哪？", "save-image"], ["请问如何保存到相册？", "save-image"],
    ["第 2 班排班图.png", "save-image"], ["第３班排班圖（1）.png", "save-image"],
    ["下载排班图", "save-image"], ["儲存圖片", "save-image"], ["图库里找不到", "save-image"],
    ["日间模式", "appearance"], ["换班", "shifts"], ["关闭提醒", "schedule-popup"],
    ["制造站配方", "room-products"], ["等待排班", "room-products"], ["开采协力", "room-products"],
    ["recipe", "room-products"], ["製造站配方", "room-products"], ["离线指南", "connection"],
    ["床位锁", "dorm-beds"], ["自動補位", "dorm-beds"], ["unlock a dorm bed", "dorm-beds"],
    ["关闭排班已生成弹窗", "schedule-popup"], ["排班弹窗", "schedule-popup"],
    ["HTTP 429", "connection"], ["99％", "connection"]
  ]) {
    const hit = search(query);
    assert.ok(hit, query);
    if (query === "ＰＮＧ") assert.equal(hit.querySelector("mark").textContent, "PNG");
    hit.click();
    // Shared web articles have their own route. Android-only articles use /docs?guide=…
    assert.equal(h.loc.pathname + h.loc.search, slug === "shifts" ? "/docs/shifts" : "/docs?guide=" + slug, query);
    assert.equal(h.api.back(), true);
    assert.equal(root.querySelector(".rm-doc-search input").value, query);
  }
  assert.equal(search("<img>"), null);
  assert.ok(root.querySelector(".rm-doc-empty"));
  assert.equal(root.querySelector(".rm-doc-catalog img"), null);
  assert.ok(search(""));
  assert.equal(root.querySelector(".rm-doc-acc-head").getAttribute("aria-expanded"), "false");
});

test("guide search accepts everyday descriptions and variant step numbers in troubleshooting", t => {
  const h = createDomHarness(t, { pathname: "/docs" });
  const root = h.body.querySelector("#rm-docs");
  for (const [query, expected] of [
    ["没有的干员", "出现未拥有干员"],
    ["第２步", "从第 2 步开始"],
    ["第 2 步", "从第 2 步开始"],
    ["导入后结果没变", "修改后结果没变"]
  ]) {
    const input = root.querySelector(".rm-doc-search input");
    input.value = query;
    input.dispatchEvent({ type: "input" });
    assert.equal(root.querySelector(".rm-doc-issue-btn").textContent, expected);
    assert.ok(root.querySelector(".rm-doc-solution"));
    assert.equal(input.value, query);
  }
});

test("terms start collapsed, expand without replacing links, and do not touch consent forms", t => {
  for (const options of [{ pathname: "/docs" }, { workbenchArea: "calculator" }]) {
    const links = '<a href="/privacy">privacy</a><a href="/terms">terms</a>';
    const h = createDomHarness(t, {
      ...options, arrange({ body, area }) {
        if (options.workbenchArea) area.insertAdjacentHTML("beforeend", '<footer class="workbench-footer">' + links + '</footer>');
        body.insertAdjacentHTML("beforeend", "<form><footer>" + links + "</footer></form>");
      }
    });
    const button = h.body.querySelector(".rm-site-toggle");
    const original = button.parentElement.querySelector('a[href="/terms"]');
    assert.equal(button.getAttribute("aria-expanded"), "false");
    button.click();
    assert.equal(button.getAttribute("aria-expanded"), "true");
    assert.equal(button.parentElement.querySelector('a[href="/terms"]'), original);
    button.click();
    assert.equal(button.getAttribute("aria-expanded"), "false");
    assert.equal(h.body.querySelector("form .rm-site-toggle"), null);
  }
});

function settingsHarness(t, extra = {}) {
  return createDomHarness(t, {
    workbenchArea: "settings", pathname: "/settings", ...extra,
    arrange({ area }) {
      area.insertAdjacentHTML("beforeend", '<div data-user-settings-page><section data-settings-group="scheduling">' +
        '<h3>排班与导出</h3><p>说明</p><div><button>website setting</button></div></section></div>');
    }
  });
}

test("schedule dialog switch defaults to on, persists locally and reports a failed write", t => {
  const h = settingsHarness(t);
  const row = h.body.querySelector('[data-settings-group] .rm-list #rm-schedule-popup');
  assert.equal(row.getAttribute("aria-checked"), "true");
  assert.equal(h.docEl.hasAttribute("data-rm-silent-schedule"), false);
  assert.equal(row.getAttribute("role"), "switch");
  row.click();
  const saved = h.storageData.get("riic-mobile-schedule-popup");
  assert.equal(saved, "off");
  assert.equal(h.docEl.hasAttribute("data-rm-silent-schedule"), true);
  assert.equal(h.storageData.has("riic-web-user-settings"), false);
  const restarted = settingsHarness(t, { popupPref: saved, lang: "en" });
  const other = restarted.body.querySelector("#rm-schedule-popup");
  assert.equal(other.getAttribute("aria-checked"), "false");
  assert.equal(restarted.docEl.hasAttribute("data-rm-silent-schedule"), true);
  assert.match(other.textContent, /Schedule generated/);
  other.click();
  assert.equal(restarted.storageData.get("riic-mobile-schedule-popup"), "on");
  assert.equal(restarted.docEl.hasAttribute("data-rm-silent-schedule"), false);
  const restricted = settingsHarness(t, { storageReadOnly: true, popupPref: "invalid" });
  const fallback = restricted.body.querySelector("#rm-schedule-popup");
  assert.equal(fallback.getAttribute("aria-checked"), "true");
  fallback.click();
  assert.equal(fallback.querySelector('[role="status"]').hidden, false);
  assert.match(fallback.textContent, /仅本次生效/);
});

test("only a pending generated schedule notice may be dismissed by the local preference", t => {
  for (const [popupPref, pending, title, extra, expected] of [
    [null, true, "排班已生成", "", 0],
    ["on", true, "排班已生成", "", 0],
    ["off", true, "排班已生成", "", 1],
    ["off", true, "Schedule generated", "", 1],
    ["off", false, "排班已生成", "", 0],
    ["off", true, "排班失败", "", 0],
    ["off", true, "清除数据", "", 0],
    ["off", true, "排班已生成", "<form></form>", 0],
    ["off", true, "排班已生成", '<div role="alert">失败</div>', 0],
  ]) {
    let clicks = 0;
    const h = createDomHarness(t, {
      workbenchArea: "calculator", popupPref,
      arrange({ body, area }) {
        if (pending) area.insertAdjacentHTML("beforeend", "<span hidden data-schedule-notice-pending></span>");
        area.insertAdjacentHTML("beforeend", '<div data-activity-phase="success">MAA</div>');
        body.insertAdjacentHTML("beforeend", '<div role="dialog" data-slot="dialog-content">' +
          '<h2 data-slot="dialog-title">' + title + '</h2>' + extra +
          '<div data-slot="dialog-footer"><button data-slot="dialog-close">关闭</button></div></div>');
        body.querySelector('[data-slot="dialog-close"]').onclick = () => { clicks++; };
      }
    });
    assert.equal(clicks, expected, JSON.stringify({ popupPref, pending, title, extra }));
    assert.equal(h.body.querySelector("[data-activity-phase]").textContent, "MAA");
  }
});

test("icon preloader warms core and DOM icons lazily, remembers versioned URLs, and respects settings", async t => {
  const h = createDomHarness(t, {
    pathname: "/",
    workbenchArea: "calculator",
    savedIcons: {
      "/images/operator-portraits/002_amiya.webp": "/images/operator-portraits/002_amiya.webp?v=sha256-old",
      "/images/building-skills/bskill_bad.png": "/images/building-skills/bskill_bad.png?v=stale"
    }
  });
  h.setFailImage(url => url.includes("bskill_bad"));

  const area = h.body.querySelector("[data-app-scroll-area]");
  const slot = area.querySelector(".app-content-track");
  slot.innerHTML =
    '<img src="/images/operator-portraits/002_amiya.webp?v=sha256-new" loading="lazy">' +
    '<img src="/images/wishes/wish-banner.png">' +
    '<img src="https://evil.example/images/operator-portraits/x.webp">';
  // Trigger sync via mutation observer on body.
  h.observers.forEach(o => { try { o.cb([{ target: h.body, type: "childList", addedNodes: [], removedNodes: [] }]); } catch {} });
  await h.flushTimers(750);

  const urls = h.loadedImages.map(x => x.url);
  assert.ok(urls.includes("/icon.png"));
  assert.ok(urls.includes("/images/operator-portraits/002_amiya.webp?v=sha256-new"));
  assert.ok(!urls.some(url => url.endsWith("?v=sha256-old")));
  assert.ok(!urls.some(u => u.includes("/images/wishes/")));
  assert.ok(!urls.some(u => u.includes("evil.example")));
  assert.ok(h.loadedImages.every(x => x.decoding === "async" && x.fetchPriority === "low"));
  assert.equal(slot.querySelector("img").decoding, "async");

  await h.flushTimers(2100);
  const stored = JSON.parse(h.storageData.get("riic-mobile-icon-cache-v1") || "{}");
  assert.equal(stored["/images/operator-portraits/002_amiya.webp"], "/images/operator-portraits/002_amiya.webp?v=sha256-new");
  assert.equal(stored["/images/building-skills/bskill_bad.png"], undefined);
});

test("icon preloader stays inactive when showImages is false, saveData is true, or user turns toggle off", async t => {
  const disabledBySite = createDomHarness(t, { pathname: "/", workbenchArea: "calculator", settings: { showImages: false } });
  await disabledBySite.flushTimers(300);
  assert.equal(disabledBySite.loadedImages.length, 0);

  const disabledBySaveData = createDomHarness(t, { pathname: "/", workbenchArea: "calculator", saveData: true });
  await disabledBySaveData.flushTimers(300);
  assert.equal(disabledBySaveData.loadedImages.length, 0);

  const h = createDomHarness(t, { pathname: "/", workbenchArea: "calculator", preloadPref: "off" });
  await h.flushTimers(300);
  assert.equal(h.loadedImages.length, 0);

  // Dark switch and preload switch in Me drawer stay independent.
  h.body.querySelector("#rm-me").click();
  const darkSwitch = h.body.querySelector("#rm-dark-switch");
  const preloadSwitch = h.body.querySelector("#rm-preload-switch");
  assert.equal(darkSwitch.getAttribute("aria-checked"), "false");
  assert.equal(preloadSwitch.getAttribute("aria-checked"), "false");

  darkSwitch.click();
  assert.equal(darkSwitch.getAttribute("aria-checked"), "true");
  assert.equal(preloadSwitch.getAttribute("aria-checked"), "false");

  preloadSwitch.click();
  assert.equal(preloadSwitch.getAttribute("aria-checked"), "true");
  assert.equal(h.storageData.get("riic-mobile-icon-preload"), "on");
  await h.flushTimers(300);
  assert.ok(h.loadedImages.length > 0);
});

test("tapping preload while operator images are off cannot change the saved preference", t => {
  for (const preloadPref of [null, "off"]) {
    const h = createDomHarness(t, { workbenchArea: "calculator", preloadPref });
    h.body.querySelector("#rm-me").click();
    const toggle = h.body.querySelector("#rm-preload-switch");
    h.siteImages(false);
    const before = [...h.storageData];
    toggle.click();
    assert.deepEqual([...h.storageData], before);
    assert.equal(toggle.getAttribute("aria-disabled"), "true");
    assert.equal(toggle.getAttribute("aria-checked"), "false");
    assert.match(h.body.querySelector("#rm-feedback").textContent, /加载干员图片/);
    h.siteImages(true);
    assert.equal(toggle.getAttribute("aria-disabled"), "false");
    assert.equal(toggle.getAttribute("aria-checked"), String(preloadPref !== "off"));
  }
});

test("unwritable preferences stay active for this page and warn on each switch", t => {
  for (const id of ["#rm-dark-switch", "#rm-preload-switch", "#rm-haptic"]) {
    const h = createDomHarness(t, { workbenchArea: "calculator", storageReadOnly: true });
    h.body.querySelector("#rm-me").click();
    const toggle = h.body.querySelector(id);
    const enabled = toggle.getAttribute("aria-checked") === "true";
    const before = [...h.storageData];
    toggle.click();
    assert.equal(toggle.getAttribute("aria-checked"), String(!enabled));
    assert.match(h.body.querySelector("#rm-feedback")?.textContent || "", /仅本次生效/);
    assert.deepEqual([...h.storageData], before);
  }
});

test("a versioned core icon stays in the first batch even behind the last 48 items", async t => {
  const savedIcons = { "/icon.png": "/icon.png?v=known" };
  for (let i = 0; i < 50; i++) savedIcons["/images/items/" + i + ".png"] = "/images/items/" + i + ".png?v=item";
  const h = createDomHarness(t, { workbenchArea: "calculator", savedIcons });
  await h.flushTimers(650);
  assert.equal(h.loadedImages[0]?.url, savedIcons["/icon.png"]);
  assert.equal(h.loadedImages.filter(img => img.url.startsWith("/icon.png")).length, 1);
});

test("failed and status-less resource entries cannot warm icons on older WebViews", async t => {
  const h = createDomHarness(t, { workbenchArea: "calculator", offlineStatus: "on" });
  const count = () => {
    h.network(true, false);
    return h.body.querySelector("#rm-preload-state").textContent;
  };
  for (const status of [undefined, 0, 404, 503]) h.resourceLoaded("/images/items/" + status + ".png", status);
  assert.equal(count(), "已开启");
  h.resourceLoaded("/images/items/network.png", 200);
  h.resourceLoaded("/images/items/cached.png", 304);
  h.imageLoaded("/images/items/network.png");
  h.imageLoaded("/images/items/undefined.png");
  assert.equal(count(), "已加载 3 张");
  await h.flushTimers(2100);
  const stored = JSON.parse(h.storageData.get("riic-mobile-icon-cache-v1"));
  assert.deepEqual(Object.keys(stored).sort(), [
    "/images/items/cached.png", "/images/items/network.png", "/images/items/undefined.png"
  ]);
});

test("disabling image warmup cancels delayed writes and ignores subsequent load and resource records", async t => {
  const savedIcons = { "/icon.png": "/icon.png?v=old" };
  const key = "riic-mobile-icon-cache-v1";
  const disabled = createDomHarness(t, { workbenchArea: "calculator", preloadPref: "off" });
  const app = createDomHarness(t, { workbenchArea: "calculator", savedIcons });
  const site = createDomHarness(t, { workbenchArea: "calculator", savedIcons });
  for (const h of [app, site]) {
    h.imageLoaded("/images/items/pending.png");
    h.resourceLoaded("/images/items/pending-resource.png", 200);
  }
  app.body.querySelector("#rm-preload-switch").click();
  site.siteImages(false);
  for (const h of [app, site, disabled]) {
    h.imageLoaded("/images/items/visible.png");
    h.resourceLoaded("/images/items/seen.png", 200);
  }
  await app.flushTimers(2100);
  assert.equal(disabled.storageData.has(key), false);
  for (const h of [app, site]) {
    assert.deepEqual(JSON.parse(h.storageData.get(key)), savedIcons);
    assert.equal(h.loadedImages.length, 0);
  }
  app.body.querySelector("#rm-preload-switch").click();
  site.siteImages(true);
  await app.flushTimers(700);
  for (const h of [app, site]) {
    assert.ok(h.loadedImages.some(image => image.url === "/icon.png?v=old"));
    assert.equal(h.loadedImages.some(image => image.url.startsWith("/images/items/")), false);
  }
});

test("room and dorm filters collapse on Back before their dialogs close on old WebViews", t => {
  for (const room of [true, false]) {
    const h = createDomHarness(t, {
      workbenchArea: "manual",
      arrange({ body }) {
        body.insertAdjacentHTML("beforeend",
          '<div data-slot="dialog-content"><div data-slot="scroll-area-viewport">' +
          '<div data-slot="dialog-body" ' + (room ? "data-manual-operator-picker" : "") + '>' +
          '<div><label data-search-control><input></label></div>' +
          '<div><div data-skill-filter-row><div role="tablist"><button role="tab">全部</button>' +
          '<button role="tab" aria-selected="true">控制中枢</button></div></div></div>' +
          (room ? '<div><div data-manual-operator-choice></div></div>' : '<div data-dorm-operator-grid></div>') +
          '</div></div><button data-slot="dialog-close">关闭</button></div>');
      }
    });
    const modal = h.body.querySelector('[data-slot="dialog-content"]');
    const toggle = modal.querySelector(".rm-roster-toggle");
    assert.equal(modal.dataset.rmPicker, room ? "room" : "dorm");
    assert.ok(modal.querySelector(room ? ".rm-pick-grid" : ".rm-pick-row"));
    assert.equal(toggle.getAttribute("aria-controls"), modal.querySelector("[data-skill-filter-row]").id);
    assert.equal(toggle.getAttribute("aria-expanded"), "false");
    assert.equal(modal.querySelector(".rm-pick-summary").textContent, "控制中枢");
    modal.querySelector('[data-slot="dialog-close"]').onclick = () => modal.remove();
    toggle.click();
    assert.equal(toggle.getAttribute("aria-expanded"), "true");
    assert.equal(h.api.back(), true);
    assert.equal(toggle.getAttribute("aria-expanded"), "false");
    assert.equal(modal.isConnected, true);
    assert.equal(h.api.back(), true);
    assert.equal(modal.isConnected, false);
  }
});

test("late room filters join the open picker without losing search, selection or the rarity row", t => {
  const h = createDomHarness(t, { workbenchArea: "manual", arrange({body}) {
    body.insertAdjacentHTML("beforeend", '<div data-slot="dialog-content"><div data-slot="scroll-area-viewport">' +
      '<div data-slot="dialog-body" data-manual-operator-picker><div><label data-search-control><input></label></div>' +
      '<div id="delayed"></div><div><div data-skill-filter-row><div role="tablist"><button role="tab" aria-selected="true">全部</button></div></div></div>' +
      '<div><div data-manual-operator-choice>陈</div></div></div></div></div>');
  } });
  const picker = h.body.querySelector("[data-manual-operator-picker]");
  const toggle = picker.querySelector(".rm-roster-toggle");
  const input = picker.querySelector("input");
  input.value = "陈";
  const original = toggle.getAttribute("aria-controls");
  assert.ok(original);
  toggle.click();
  const group = picker.querySelector("#delayed");
  const notify = (target, addedNodes, removedNodes = []) => {
    for (const obs of h.observers) {
      if (obs.target === picker && obs.options.childList) obs.cb([{type:"childList", target, addedNodes, removedNodes}]);
    }
  };
  group.innerHTML = '<div class="flex"><div><div data-skill-filter-row><div role="tablist">' +
    '<button role="tab">全部</button><button role="tab" aria-selected="true">控制中枢</button></div></div></div>' +
    '<div><button>清空</button></div></div><div data-skill-filter-row id="skill-tag"></div>';
  notify(group, [...group.children]);
  const rows = picker.querySelectorAll("[data-skill-filter-row]");
  assert.equal(rows.length, 3);
  const ids = rows.map(row => row.id);
  assert.ok(ids.every(Boolean));
  assert.equal(new Set(ids).size, 3);
  assert.equal(ids[1], "skill-tag");
  assert.equal(ids[2], original);
  assert.equal(toggle.getAttribute("aria-controls"), ids.join(" "));
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  assert.equal(picker.querySelector(".rm-room-filter .rm-pick-summary").textContent, "控制中枢");
  rows[1].innerHTML = '<div role="tablist"><button role="tab">全部</button><button role="tab" aria-selected="true">效率</button></div>';
  notify(rows[1], [...rows[1].children]);
  assert.equal(picker.querySelector(".rm-pick-summary").textContent, "控制中枢 · 效率");
  assert.equal(picker.querySelectorAll(".rm-roster-toggle").length, 1);
  assert.equal(input.value, "陈");
  const removed = [...group.children];
  group.replaceChildren();
  notify(group, [], removed);
  assert.equal(toggle.getAttribute("aria-controls"), original);
  assert.equal(picker.querySelectorAll(".rm-pick-summary").length, 1);
  assert.equal(picker.querySelector(".rm-pick-summary").textContent, "");
  assert.equal(h.api.back(), true);
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
});

test("schedule PNG keeps room heights and the last facility with or without feedback controls", async t => {
  const req = require("../tools/stage-mobile-css.mjs").webRequire();
  const { chromium } = req(process.env.RIIC_PLAYWRIGHT || "playwright");
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ isMobile: true, viewport: {width:390, height:844} });
  await page.route("**/*", route => route.abort());
  const groups = ["control","meeting","manufacture","trading","power","hire","dormitory","processing","training","recycle"];
  // Match the website's list header, portrait grid and decorative room background.
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>*{box-sizing:border-box}body{margin:0}.infra-room-surface{position:relative}' +
    '.dark .infra-room-surface::before{content:"";position:absolute;inset:0}' +
    '.room-title,.slots{padding:12px;line-height:20px}.slots{background:#ff00cc}</style>' +
    '<div data-plan-board><div data-schedule-view="list">' + groups.map(group =>
      '<section data-list-room-group="' + group + '"><div data-schedule-room="' + group +
      '" class="infra-room-surface"><div><div class="relative room-title"><div>' + group +
      '</div></div></div><div class="slots">1</div></div></section>').join("") + '</div></div>');
  await page.addStyleTag({ content: readFileSync(join(__dirname, "../assets/mobile.css"), "utf8") });
  await page.addScriptTag({ path: join(req.resolve("html2canvas-pro"), "../html2canvas-pro.min.js") });
  for (const dark of [true,false]) for (const feedback of [false,true]) {
    const result = await page.evaluate(async ({dark, feedback}) => {
      const root = document.documentElement;
      root.dataset.rmPage = "calculator";
      root.classList.toggle("dark",dark);
      const board = document.querySelector("[data-plan-board]");
      const heights = node => Array.from(node.querySelectorAll("[data-schedule-room]"), room => room.offsetHeight);
      const rooms = Array.from(board.querySelectorAll("[data-schedule-room]"));
      for (const room of rooms) {
        room.querySelector("[data-html2canvas-ignore]")?.remove();
        room.removeAttribute("data-rm-export-feedback");
        if (feedback) room.insertAdjacentHTML("afterbegin", '<span class="absolute" data-html2canvas-ignore></span>');
      }
      const live = heights(board);
      if (feedback) for (const room of rooms) room.setAttribute("data-rm-export-feedback", "");
      const exporting = heights(board);
      let cloned;
      const canvas = await window.html2canvas(board, {
        logging:false, width:board.scrollWidth, height:board.scrollHeight, scale:1,
        onclone: (_, copy) => {
          if (copy.querySelector("[data-html2canvas-ignore]")) throw Error("Feedback control captured");
          cloned = heights(copy);
        }
      });
      const last = Array.from(canvas.getContext("2d").getImageData(20, canvas.height - 6, 1, 1).data);
      return { live, exporting, cloned, last };
    }, { dark, feedback });
    assert.equal(result.live.length, groups.length);
    assert.deepEqual(result.exporting, result.live);
    assert.deepEqual(result.cloned, result.live);
    assert.deepEqual(result.last, [255,0,204,255]);
  }
});

test("Android text zoom keeps each picker name and assignment inside its own cell", async t => {
  const { webRequire } = require("../tools/stage-mobile-css.mjs");
  const { chromium } = webRequire()(process.env.RIIC_PLAYWRIGHT || "playwright");
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ isMobile: true });
  await page.route("**/*", route => route.abort());
  // The website truncates both the outer label and its nested animated value.
  // Text-size-adjust enlarges glyphs while the CSS viewport stays unchanged.
  const choice = '<div data-manual-operator-choice><span class="truncate">控制中枢</span>' +
    '<div><div class="infra-operator-slot"><div class="aspect-square"></div>' +
    '<span class="truncate"><span class="truncate">焰狐龙梓兰</span></span></div></div></div>';
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>*{box-sizing:border-box}body{margin:0} .grid{display:grid;--manual-picker-portrait-size:56px}' +
    '[data-manual-operator-choice]{display:flex;flex-direction:column;align-items:center}' +
    '[data-manual-operator-choice]>span{font-size:11px;height:16px;line-height:16px;max-width:100%}' +
    '.aspect-square{width:56px;height:56px}.infra-operator-slot{font-size:12px}' +
    '.truncate{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}</style>' +
    '<div data-rm-pick="room"><div class="grid rm-pick-grid">' + choice.repeat(6) + '</div></div>' +
    '<div data-rm-pick="dorm"><div class="grid" data-dorm-operator-grid>' + choice.repeat(6) + '</div></div>');
  await page.addStyleTag({ content: readFileSync(join(__dirname, "../assets/mobile.css"), "utf8") });
  for (const [width, zoom, columns] of [[400,100,5],[320,150,3],[400,150,4],[320,200,2],[400,200,3],[711,200,6]]) {
    await page.setViewportSize({ width, height: width === 711 ? 376 : 687 });
    const result = await page.evaluate(zoom => {
      const root = document.documentElement;
      root.dataset.rmPage = "manual";
      root.style.webkitTextSizeAdjust = zoom + "%";
      if (zoom > 100) root.dataset.rmText = zoom < 170 ? "large" : "extra";
      else delete root.dataset.rmText;
      const clipped = [];
      for (const node of document.querySelectorAll("[data-manual-operator-choice] .truncate")) {
        const rect = node.getBoundingClientRect();
        const cell = node.closest("[data-manual-operator-choice]").getBoundingClientRect();
        if (!rect.height || rect.left < cell.left - 1 || rect.right > cell.right + 1 ||
            node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1) clipped.push(node.textContent);
      }
      return {
        labels: document.querySelectorAll(".infra-operator-slot > span > span").length,
        font: parseFloat(getComputedStyle(document.querySelector(".infra-operator-slot > span > span")).fontSize),
        tracks: Array.from(document.querySelectorAll(".grid"), n => getComputedStyle(n).gridTemplateColumns.split(" ").length),
        clipped
      };
    }, zoom);
    assert.deepEqual(result, { labels: 12, font: 12 * zoom / 100, tracks: [columns,columns], clipped: [] }, width + "/" + zoom);
  }
});

test("Box footer follows the site's disabled state and never submits a stale selection", t => {
  let applied = 0;
  const h = createDomHarness(t, {
    workbenchArea: "calculator",
    arrange({ body }) {
      body.insertAdjacentHTML("beforeend",
        '<div data-slot="dialog-content" data-setup-dialog><div data-slot="scroll-area-viewport">' +
        '<section id="setup-import-options"><div data-manual-operbox-picker data-density="compact">' +
        '<div><label data-search-control><input></label></div>' +
        '<div data-manual-operbox-actions><button></button><button></button><button></button><button></button></div>' +
        '<div><div data-manual-operbox-rarity-filter></div><div data-manual-operbox-profession-filter></div></div>' +
        '<button data-manual-operbox-apply>使用这份 Box</button></div></section></div>' +
        '<div data-setup-footer><button>稍后</button><button>请先应用选择</button></div></div>');
      body.querySelector("[data-setup-footer]").lastElementChild.disabled = true;
      body.querySelector("[data-manual-operbox-apply]").onclick = () => applied++;
    }
  });
  const footer = h.body.querySelector("[data-setup-footer]");
  const next = footer.children[1];
  const original = h.body.querySelector("[data-manual-operbox-apply]");
  const action = footer.querySelector(".rm-box-apply");
  const sync = h.observers.find(obs => obs.target === original);
  assert.equal(action.textContent, "使用这份 Box");
  assert.ok(next.hasAttribute("data-rm-forward") && original.hasAttribute("data-rm-forward"));
  action.click();
  assert.equal(applied, 1);
  original.disabled = true;
  sync.cb([]);
  assert.equal(action.disabled, true);
  action.click();
  original.disabled = false;
  next.disabled = false;
  sync.cb([]);
  assert.equal(original.hasAttribute("data-rm-forward"), false);
  assert.equal(next.hasAttribute("data-rm-forward"), false);
  action.click();
  next.disabled = true;
  original.remove();
  action.click();
  assert.equal(applied, 1);
});

test("profile retries transient failures, restores Skland shortcuts and treats 401 as signed out", async t => {
  let status = 503, checks = 0;
  const h = createDomHarness(t, {
    workbenchArea: "calculator",
    async fetchImpl(path, options) {
      if (path === "/api/readiness") {
        checks++;
        assert.equal(options.credentials, "omit");
        return { ok: status !== 503, json: async () => ({ success: true, data: { skland: { available: true } } }) };
      }
      assert.equal(path, "/api/auth/get-session");
      assert.equal(options.cache, "no-store");
      return { ok: false, status, json: async () => assert.fail("non-2xx payload should not be used") };
    }
  });
  const panel = h.body.querySelector("#rm-content");
  const links = h.body.querySelector("#rm-skland-links").parentElement;
  h.body.querySelector("#rm-me").click();
  await h.flushTimers(0);
  assert.match(panel.textContent, /HTTP 503.*暂不可用.*重试/);
  assert.equal(links.hidden, true);
  status = 429;
  panel.querySelector("button").click();
  await h.flushTimers(0);
  assert.match(panel.textContent, /HTTP 429.*请求频繁.*重试/);
  assert.equal(links.hidden, false);
  status = 401;
  panel.querySelector("button").click();
  await h.flushTimers(0);
  assert.match(panel.textContent, /未登录/);
  assert.doesNotMatch(panel.textContent, /HTTP|重试/);
  assert.equal(checks, 2);
});

test("disconnect cancels pending profile reads and offline retries send no requests", async t => {
  const requests = [];
  const h = createDomHarness(t, {
    workbenchArea: "calculator",
    fetchImpl(path, { signal }) {
      return new Promise(resolve => requests.push({ path, signal, resolve }));
    }
  });
  const panel = h.body.querySelector("#rm-content");
  const links = h.body.querySelector("#rm-skland-links").parentElement;
  h.body.querySelector("#rm-me").click();
  assert.match(panel.textContent, /正在读取/);
  h.network(false, false);
  assert.match(panel.textContent, /网络已断开/);
  panel.querySelector("button").click();
  panel.querySelector("button").click();
  assert.equal(requests.length, 2);
  assert.ok(requests.every(request => request.signal.aborted));
  h.network(true, false);
  assert.equal(requests.length, 4);
  const reply = (request, status) => request.resolve({
    ok: status === 200, status, json: async () => ({ success: true, data: { skland: { available: false } } })
  });
  for (const r of requests.slice(2)) reply(r, r.path === "/api/readiness" ? 200 : 401);
  await h.flushTimers(0);
  for (const r of requests.slice(0, 2)) reply(r, 503);
  await h.flushTimers(0);
  assert.match(panel.textContent, /未登录/);
  assert.equal(links.hidden, false);
});

test("account rotation keeps focus in view and only form changes reset scrolling", t => {
  const h = createDomHarness(t, {
    workbenchArea: "calculator",
    arrange({ body, createElement }) {
      const dialog = createElement("div");
      dialog.setAttribute("data-slot", "dialog-content");
      dialog.setAttribute("data-website-account-dialog", "");
      dialog.innerHTML = '<div data-auth-wizard="" data-auth-step="details"><form>' +
        '<div data-yeye-scroll="auto"><input type="email" placeholder="name@example.com"></div>' +
        '<button data-auth-action="secondary"><span>创建账号</span></button>' +
        '<button data-auth-action="primary">登录</button></form></div>';
      body.append(dialog, createElement("input"));
    }
  });
  const dialog = h.body.querySelector("[data-website-account-dialog]");
  const wizard = dialog.querySelector("[data-auth-wizard]");
  const fields = wizard.querySelector("[data-yeye-scroll]");
  const email = fields.querySelector("input");
  assert.equal(email.getAttribute("placeholder"), "输入邮箱");
  const other = h.body.querySelectorAll("input").find(node => !dialog.contains(node));
  const scrolled = [];
  email.scrollIntoView = options => scrolled.push(options.block);
  other.scrollIntoView = () => scrolled.push("outside");
  h.resizeWithFocus(other);
  h.resizeWithFocus(email);
  assert.deepEqual(scrolled, ["center"]);
  wizard.scrollTop = 42;
  fields.scrollTop = 98;
  const click = target => dialog.dispatchEvent({ type: "click", target });
  click(email);
  click(wizard.querySelector('[data-auth-action="primary"]'));
  assert.deepEqual([wizard.scrollTop, fields.scrollTop], [42, 98]);
  click(wizard.querySelector("span"));
  assert.deepEqual([wizard.scrollTop, fields.scrollTop], [0, 0]);
  wizard.dataset.authStep = "verify";
  fields.scrollTop = 25;
  click(wizard.querySelector('[data-auth-action="secondary"]'));
  assert.equal(fields.scrollTop, 25);
  dialog.remove();
  h.resizeWithFocus(email);
  assert.deepEqual(scrolled, ["center"]);
});

test("account hints adapt to language or form changes without editing the address or other fields", t => {
  const h = createDomHarness(t, {
    workbenchArea: "calculator", lang: "zh-TW",
    arrange({ body, createElement }) {
      const dialog = createElement("div");
      dialog.setAttribute("data-slot", "dialog-content");
      dialog.setAttribute("data-website-account-dialog", "");
      dialog.innerHTML = '<form><input type="email" placeholder="name@example.com" autocomplete="email"></form>';
      body.append(dialog);
    }
  });
  const form = h.body.querySelector("[data-website-account-dialog] form");
  const email = form.querySelector("input");
  assert.equal(email.getAttribute("placeholder"), "輸入電子郵件");
  email.value = "demo@example.com";
  h.docEl.lang = "en";
  const observer = h.observers[h.observers.length - 2];
  observer.cb([{ type: "attributes", target: h.docEl, attributeName: "lang" }]);
  assert.equal(email.getAttribute("placeholder"), "Email address");
  assert.equal(email.value, "demo@example.com");
  assert.equal(email.getAttribute("autocomplete"), "email");
  form.innerHTML = '<input type="email" placeholder="name@example.com">';
  const replace = () => observer.cb([{ type: "childList", target: form, addedNodes: [form.querySelector("input")], removedNodes: [] }]);
  replace();
  assert.equal(form.querySelector("input").getAttribute("placeholder"), "Email address");
  form.innerHTML = '<input type="email" placeholder="Alternate email">';
  replace();
  assert.equal(form.querySelector("input").getAttribute("placeholder"), "Alternate email");
});

test("image warmup pauses during login, typing and data saver, then resumes on the corresponding event", async t => {
  const login = createDomHarness(t, {
    workbenchArea: "calculator",
    arrange({ body, createElement }) {
      const dialog = createElement("div");
      dialog.setAttribute("data-slot", "dialog-content");
      dialog.setAttribute("data-website-account-dialog", "");
      body.append(dialog);
    }
  });
  const typing = createDomHarness(t, { workbenchArea: "calculator" });
  typing.api.keyboard(true);
  const network = createDomHarness(t, { workbenchArea: "calculator", saveData: true });
  const badge = network.body.querySelector("#rm-preload-state");
  assert.equal(badge.textContent, "省流暂停");
  await typing.flushTimers(360);
  for (const h of [login, typing, network]) assert.equal(h.loadedImages.length, 0);
  const dialog = login.body.querySelector("[data-website-account-dialog]");
  dialog.remove();
  for (const observer of login.observers) {
    observer.cb([{ target: login.body, type: "childList", addedNodes: [], removedNodes: [dialog] }]);
  }
  typing.api.keyboard(false);
  network.network(false, false);
  assert.equal(badge.textContent, "离线暂停");
  await network.flushTimers(400);
  assert.equal(network.loadedImages.length, 0);
  assert.ok(login.loadedImages.length > 0);
  assert.ok(typing.loadedImages.length > 0);
  network.network(true, false);
  await network.flushTimers(400);
  assert.ok(network.loadedImages.length > 0);
});

test("offlineStatus on skips bundled boot preloading and reflects live state changes", async t => {
  const h = createDomHarness(t, {
    pathname: "/",
    workbenchArea: "calculator",
    offlineStatus: "on",
    savedIcons: {
      "/images/operator-portraits/002_amiya.webp": "/images/operator-portraits/002_amiya.webp?v=sha256-x",
      "/images/items/2001.png": "/images/items/2001.png"
    }
  });
  await h.flushTimers(300);
  const urlsOn = h.loadedImages.map(x => x.url);
  assert.ok(!urlsOn.some(u => u.includes("/images/profession/")));
  assert.ok(!urlsOn.some(u => u.includes("/images/operator-portraits/")));
  assert.ok(urlsOn.includes("/images/items/2001.png"));

  h.body.querySelector("#rm-me").click();
  assert.equal(h.body.querySelector("#rm-offline-state").textContent, "已开启");
  assert.equal(h.body.querySelector("#rm-preload-state").textContent, "已加载 1 张");
  h.api.offlineIcons("off");
  assert.equal(h.body.querySelector("#rm-offline-state").textContent, "已关闭");
  await h.flushTimers(300);
  assert.ok(h.loadedImages.some(x => x.url.includes("/images/profession/")));
});

test("mobile release history is opt-in, offline and shares its current entry with release notes", t => {
  const manifest = readFileSync(join(__dirname, "../AndroidManifest.xml"), "utf8");
  const version = manifest.match(/versionName="([^"]+)"/)[1];
  const renderNotes = require("../tools/release-notes.cjs");
  const notes = renderNotes(mobileSource, version);
  assert.throws(() => renderNotes(mobileSource, "0.0.0"));
  const h = createDomHarness(t, { localGuide:true, documentUrl:"file:///android_asset/offline-guide.html" });
  assert.equal(h.body.querySelector("#rm-mobile-panel"), null);
  h.body.querySelector(".rm-offline-log").click();
  const panel = h.body.querySelector("#rm-mobile-panel");
  assert.ok(panel);
  assert.equal(panel.querySelectorAll("a").length, 0);
  const entries = panel.querySelectorAll("details");
  assert.ok(entries.length >= 27);
  assert.equal(entries[0].querySelector("strong").textContent, "v" + version);
  assert.equal(entries[entries.length - 1].querySelector("strong").textContent, "v1.0.0");
  for (const line of entries[0].querySelectorAll("p span")) assert.ok(notes.includes(line.textContent));
  assert.equal(h.api.back(), true);
  assert.equal(h.body.querySelector("#rm-mobile-panel"), null);
});

test("only a history return restores the open log versions, reader position and update center", t => {
  const opts = { workbenchArea: "calculator" };
  const h = createDomHarness(t, { ...opts, historyState: { unrelated: 19 } });
  h.body.querySelector("#rm-me").click();
  h.body.querySelector("#rm-open-updates").click();
  h.body.querySelector(".rm-mobile-body > button").click();
  const panel = h.body.querySelector("#rm-mobile-panel");
  panel.querySelectorAll("details").forEach((entry, index) => { entry.open = index === 2 || index === 6; });
  panel.querySelector(".rm-mobile-body").scrollTop = 86;
  assert.equal(panel.querySelector(".rm-log-tabs").parentElement, panel);
  panel.querySelector(".rm-log-tabs a").click();
  const historyState = h.history.state;
  assert.equal(historyState.riicMobileLog.versions.length, 2);
  const restored = createDomHarness(t, { ...opts, historyState, navigationType: "back_forward" });
  const log = restored.body.querySelector("#rm-mobile-panel");
  assert.equal(log.querySelector(".rm-mobile-body").scrollTop, 86);
  log.querySelectorAll("details").forEach((entry, i) => assert.equal(entry.open, i === 2 || i === 6));
  assert.equal(restored.history.state.riicMobileLog, undefined);
  assert.equal(restored.history.state.unrelated, 19);
  assert.equal(restored.api.back(), true);
  assert.equal(restored.body.querySelector("#rm-mobile-panel").dataset.mode, "updates");
  assert.equal(restored.api.back(), true);
  assert.equal(restored.body.querySelector("#rm-profile").hidden, false);
  const fresh = createDomHarness(t, { ...opts, historyState, navigationType: "reload" });
  assert.equal(fresh.body.querySelector("#rm-mobile-panel"), null);
});

test("Back keeps busy dialogs intact and never submits or confirms a destructive action", t => {
  const h = createDomHarness(t, { workbenchArea: "calculator" });
  for (const [attributes, action, canDismiss] of [
    ['data-website-account-dialog', '', true],
    ['role="alertdialog"', 'type="submit"', false],
    ['role="alertdialog"', 'data-hold-to-confirm', false],
    ['aria-busy="true"', '', false],
    ['aria-busy="true" data-website-account-dialog-loading', '', false],
    ['data-skland-force-rebind-dialog', 'aria-disabled="true"', false],
    ['data-product-change-confirm', '', true]
  ]) {
    h.body.insertAdjacentHTML("beforeend", '<div data-slot="dialog-content" ' + attributes + '>' +
      '<form><button data-slot="dialog-close" type="submit">确认</button></form>' +
      '<button data-slot="dialog-close" ' + action + '>关闭</button></div>');
    const modal = h.body.lastElementChild;
    const [submit, close] = modal.querySelectorAll("button");
    let clicked = false;
    submit.onclick = () => assert.fail("Back submitted a form");
    close.onclick = () => { clicked = true; };
    assert.equal(h.api.back(), true);
    assert.equal(clicked, canDismiss, attributes);
    modal.remove();
  }
  assert.equal(h.historyCalls.length, 0);
});

test("Back can leave the website sign-in loading placeholder before its script arrives", t => {
  const h = createDomHarness(t, { workbenchArea: "calculator" });
  for (const [state, expected] of [
    ["data-website-account-dialog-loading", 1],
    ["data-website-account-dialog-loading data-ending-style", 0],
    ["", 0]
  ]) {
    h.body.insertAdjacentHTML("beforeend", '<div data-slot="dialog-content" data-website-account-dialog aria-busy="true" ' +
      state + '><div aria-busy="true" data-website-account-loading></div><button data-slot="dialog-close">关闭</button></div>');
    const modal = h.body.lastElementChild;
    let clicks = 0;
    modal.querySelector("button").onclick = () => { clicks++; };
    assert.equal(h.api.back(), true);
    assert.equal(clicks, expected, state);
    modal.remove();
  }
});

test("reload requires both a failed chunk and the site's fatal fallback, plus an online user action", t => {
  for (const [failed, shell, heading, visible] of [
    [true, true, "Something went wrong!", false],
    [false, false, "Something went wrong!", false],
    [true, false, "Existing recovery", false],
    [true, false, "Something went wrong!", true]
  ]) {
    const h = createDomHarness(t, { workbenchArea: "calculator" });
    const observer = h.observers.find(obs => obs.target === h.docEl && obs.options.attributeFilter.includes("lang"));
    if (failed) h.preloadError();
    if (!shell) h.body.querySelector("[data-workbench-shell]").remove();
    h.body.insertAdjacentHTML("beforeend", '<div><div><strong>' + heading + '</strong><button>Show Error</button></div></div>');
    const sync = () => observer.cb([{ target: h.body, type:"childList", addedNodes:[], removedNodes:[] }]);
    sync();
    sync();
    assert.equal(h.body.querySelectorAll("#rm-reload").length, Number(visible));
    assert.equal(h.locationCalls.length, 0);
    if (!visible) continue;
    const retry = h.body.querySelector("#rm-reload");
    h.network(false, false);
    retry.click();
    assert.match(retry.textContent, /请联网/);
    h.network(true, false);
    assert.equal(h.locationCalls.length, 0);
    retry.click();
    assert.deepEqual(h.locationCalls, [["reload"]]);
  }
});

test("update center uses fixed native sources and handles verified results without navigating", t => {
  const h = createDomHarness(t,{workbenchArea:"calculator"});
  h.body.querySelector("#rm-me").click();
  h.body.querySelector("#rm-open-updates").click();
  const panel = h.body.querySelector("#rm-mobile-panel");
  const link = panel.querySelector("#rm-check-link"), select = panel.querySelector("select");
  assert.equal(link.href, "riic-mobile://updates/check");
  select.value = "site";
  select.onchange();
  assert.equal(link.href, "riic-mobile://updates/check/site");
  link.click();
  assert.equal(select.disabled, true);
  h.api.updateResult("发现新版本","1.5.7","GITHUB");
  assert.match(panel.querySelector("#rm-check-result").textContent,/1\.5\.7.*GitHub/);
  assert.equal(select.disabled, false);
  panel.querySelector(".rm-mobile-body > button").click();
  assert.equal(h.body.querySelector(".rm-log-tabs a").href, "/changelog");
  assert.equal(h.api.back(), true);
  assert.equal(h.body.querySelector("#rm-check-link").href, "riic-mobile://updates/check/site");
  assert.equal(h.api.back(), true);
  assert.equal(h.body.querySelector("#rm-mobile-panel"), null);
});

test("native network gate waits for Wi-Fi and clearing icon history preserves user data", async t => {
  const savedIcons = Object.fromEntries(Array.from({length:90}, (_,i) => {
    const path = "/images/items/" + i + ".png";
    return [path, path];
  }));
  const h = createDomHarness(t, {workbenchArea:"calculator", wifi:false, savedIcons, offlineStatus:"on"});
  h.storageData.set("draft", "keep");
  h.body.querySelector("#rm-haptic").click();
  await h.flushTimers(300);
  assert.equal(h.loadedImages.length, 0);
  h.api.network(true);
  await h.flushTimers(1200);
  assert.equal(h.loadedImages.length, 48);
  h.api.clearIconHistory();
  assert.equal(h.storageData.has("riic-mobile-icon-cache-v1"), false);
  assert.equal(h.storageData.get("draft"), "keep");
  assert.equal(h.storageData.get("riic-mobile-haptic"), "off");
});

test("WebView 101 installs the workbench and opens Endfield without a linked account", t => {
  const h = createDomHarness(t, {workbenchArea:"calculator"});
  assert.ok(h.api.uiVersion && h.body.querySelector("#rm-nav"));
  h.body.querySelector("#rm-me").click();
  const links = Array.from(h.body.querySelector("#rm-options").querySelectorAll("a"));
  const games = links.filter(a => a.href === "https://dj.riic.autos/");
  assert.equal(games.length, 1);
  assert.equal(games[0].querySelector(".rm-caption").textContent, "明日方舟：终末地");
});
