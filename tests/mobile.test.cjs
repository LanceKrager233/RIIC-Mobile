const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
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

function createDomHarness(t, { pathname = "/", search = "", hash = "", lang = "zh-CN", workbenchArea = "", settings = null, preloadPref = null, savedIcons = null, saveData = false, offlineStatus = "off" } = {}) {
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

  function matchSelector(el, selector) {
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
      if (tokens[0] === ":scope" && tokens[1] === ">") {
        if (matchSingle(el, tokens[2])) return true;
        continue;
      }
      if (!matchSingle(el, tokens[tokens.length - 1])) continue;
      let ok = true, cursor = el;
      for (let i = tokens.length - 2; i >= 0; i--) {
        if (tokens[i] === ">") {
          cursor = cursor.parentElement;
          if (!cursor || !matchSingle(cursor, tokens[--i])) { ok = false; break; }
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
      const out = [];
      const walk = root => {
        for (const child of root.children) {
          if (matchSelector(child, selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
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
    origin: "https://riic.autos",
    pathname,
    search,
    hash,
    assign(url) { locationCalls.push(["assign", url]); },
    replace(url) { locationCalls.push(["replace", url]); }
  };
  const history = {
    state: {},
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
    observe() {}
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

  const windowObj = {
    document: null,
    location: loc,
    history,
    navigator: { connection: { saveData, effectiveType: "4g" } },
    addEventListener: (t, fn) => addListener(windowObj, t, fn),
    dispatchEvent: ev => dispatch(windowObj, ev),
    matchMedia: () => ({ matches: true }),
    requestAnimationFrame: cb => { cb(); return 1; },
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
    setItem: (k, v) => { storageData.set(k, String(v)); },
    removeItem: k => { storageData.delete(k); }
  };

  const ctx = vm.createContext({
    ...windowObj,
    window: windowObj,
    document: documentObj,
    localStorage,
    MutationObserver,
    URL,
    URLSearchParams,
    AbortController,
    fetch: () => Promise.resolve({ ok: false, status: 401, json: async () => null }),
    Event: windowObj.Event,
    CustomEvent: windowObj.CustomEvent,
    KeyboardEvent: windowObj.KeyboardEvent,
    performance: { getEntriesByType: () => [] }
  });

  const fn = mobileScript.runInContext(ctx);
  fn("/* css */", false, "1.5.0", "1.5.0", "off", offlineStatus);
  const api = windowObj[Symbol.for("riic.mobile.ui")];
  return {
    api, docEl, body, loc, history, storageData, loadedImages, historyCalls, locationCalls, observers,
    setFailImage(pred) { failNextImage = pred; },
    flushTimers: (ms = 260) => new Promise(r => setTimeout(r, ms))
  };
}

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
  h.api.offlineIcons("off");
  assert.equal(h.body.querySelector("#rm-offline-state").textContent, "已关闭");
  await h.flushTimers(300);
  assert.ok(h.loadedImages.some(x => x.url.includes("/images/profession/")));
});
