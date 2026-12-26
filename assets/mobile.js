// Invoked by MainActivity on trusted RIIC pages.
(function installMobile(css, keyboardOpen, appVersion, uiVersion, usageStatus, offlineStatus) {
  if (window !== window.top || location.origin !== 'https://riic.autos') return;
  const key = Symbol.for('riic.mobile.ui');
  if (window[key]) { window[key].keyboard(keyboardOpen); return; }

  // The app hydrates the entire document. Wait before adding siblings or
  // children to the server-rendered markup, even if WebView finished loading.
  const publicPages = ['about', 'docs', 'privacy', 'terms', 'wishes', 'wishes2', 'plush', 'plan'];
  function publicPage() {
    const name = location.pathname.split('/')[1];
    return publicPages.includes(name) ? name : '';
  }
  const hydrated = () => (publicPage() && document.body.dataset.appHydrated === 'true') ||
    document.querySelector('[data-workbench-hydrated="true"] [data-app-scroll-area]');
  if (!hydrated()) {
    const pending = {keyboard(open) { keyboardOpen = open; }, back() { return false; }};
    window[key] = pending;
    const ready = new MutationObserver(() => {
      if (!hydrated()) return;
      ready.disconnect();
      delete window[key];
      installMobile(css, keyboardOpen, appVersion, uiVersion, usageStatus, offlineStatus);
    });
    ready.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['data-workbench-hydrated','data-app-hydrated']});
    return;
  }

  const root = document.documentElement;
  const find = (selector, scope = document) => scope.querySelector(selector);
  const lang = () => /^en/i.test(root.lang) ? 2 : /TW|Hant|HK/i.test(root.lang) ? 1 : 0;
  const t = (cn, tw, en) => [cn, tw, en][lang()];
  const glyph = {
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4M16.5 3v4M3 10.5h18M7.5 15h3M14 15h2.5M7.5 18h3"/>',
    overview: '<rect x="3" y="3" width="7" height="10" rx="1.5"/><rect x="14" y="3" width="7" height="6" rx="1.5"/><rect x="3" y="17" width="7" height="4" rx="1.5"/><rect x="14" y="13" width="7" height="8" rx="1.5"/>',
    inventory: '<path d="M9 5V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1"/><rect x="4" y="5" width="16" height="17" rx="5"/><path d="M8 21v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6M9 9h6M8 16h8"/>',
    infrastructure: '<path d="M3 21h18M5 21V5l9-3v19m0-13h5v13M9 7v1m0 3v1m0 3v1m8-4v1m0 3v1"/>',
    person: '<circle cx="12" cy="7.5" r="4.2"/><path d="M4.5 21v-1.5a5.5 5.5 0 0 1 5.5-5.4h4a5.5 5.5 0 0 1 5.5 5.4V21"/>',
    menu: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    eye: '<path d="M2 12s3.4-7 10-7 10 7 10 7-3.4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    hide: '<path d="m3 3 18 18M9.5 5.3Q11 5 12 5c6.6 0 10 7 10 7s-.9 2-2.9 3.9M5.3 7C3.2 9 2 12 2 12s3.4 7 10 7c1.7 0 3.2-.4 4.5-1M10 10a3 3 0 0 0 4 4"/>',
    copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    settings: '<path d="m9.6 2.5-.8 2.4-2 1.1-2.4-.4-2.1 3.6 1.6 1.9v2l-1.6 1.8 2.1 3.6 2.4-.4 2 1.1.8 2.3h4.8l.8-2.3 2-1.1 2.4.4 2.1-3.6-1.6-1.8v-2l1.6-1.9-2.1-3.6-2.4.4-2-1.1-.8-2.4Z"/><circle cx="12" cy="12" r="3.4"/>',
    sliders: '<path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>',
    moon: '<path d="M20.8 14.5A9.2 9.2 0 0 1 9.5 3.2 9.2 9.2 0 1 0 20.8 14.5Z"/><path d="M16 3v5m-2.5-2.5h5"/>',
    guide: '<path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14"/>',
    history: '<path d="M3 5v5h5M3.4 10a9 9 0 1 1 .7 6M12 7v5l3 2"/>',
    order: '<path d="M10 6h11M10 12h8M10 18h5M3 6h2v3m-2 0h4m-4 5h3v2l-3 3h4"/>',
    swap: '<path d="M3 7h17l-4-4M21 17H4l4 4"/>',
    picture: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 19 6-6 3 3 4-5 4 4"/>',
    language: '<path d="M3 5h12M9 3v2m3 0c-1 6-5 10-9 12m2-9c1 3 3 5 6 7m1 6 5-12 5 12m-8-4h6"/>',
    list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/>',
    edit: '<path d="M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M17 3l4 4-10 10-5 1 1-5Z"/>',
    message: '<path d="M4 3h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6 4V4a1 1 0 0 1 1-1ZM8 8h8m-8 4h5"/>',
    levels: '<path d="M4 19v-4m5 4v-8m5 8V7m5 12V3"/>',
    update: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>'
  };
  function icon(name) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + glyph[name] + '</svg>';
  }
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  const surface = document.createElement('div');
  surface.id = 'rm';
  surface.setAttribute('data-html2canvas-ignore', '');
  surface.hidden = true;
  surface.innerHTML =
    '<section id="rm-profile" aria-labelledby="rm-title" hidden>' +
      '<header><button type="button" id="rm-menu">' + icon('menu') + '</button><h1 id="rm-title" tabindex="-1"></h1></header>' +
      '<div id="rm-layout"><div id="rm-content" aria-live="polite"></div>' +
      '<div id="rm-options"></div></div>' +
    '</section><section id="rm-docs" aria-labelledby="rm-docs-title" hidden>' +
      '<header><h1 id="rm-docs-title" tabindex="-1"></h1><button type="button" id="rm-docs-home" hidden></button></header>' +
      '<div id="rm-docs-body"></div>' +
    '</section><nav id="rm-nav">' +
      '<button type="button" id="rm-plan"><span>' + icon('calendar') + '</span><b></b></button>' +
      '<button type="button" id="rm-me" aria-controls="rm-profile"><span>' + icon('person') + '</span><b></b></button>' +
    '</nav>';
  document.body.append(surface);
  const profile = find('#rm-profile', surface);
  const info = find('#rm-content', surface);
  const options = find('#rm-options', surface);
  const docsView = find('#rm-docs', surface);
  const docsHeader = find('header', docsView);
  const docsTitle = find('#rm-docs-title', docsView);
  const docsHomeBtn = find('#rm-docs-home', docsView);
  const docsBody = find('#rm-docs-body', docsView);
  const plan = find('#rm-plan', surface);
  const me = find('#rm-me', surface);
  const menu = find('#rm-menu', surface);
  const title = find('#rm-title', surface);
  const switcher = document.createElement('div');
  switcher.id = 'rm-mode';
  switcher.setAttribute('role', 'group');
  switcher.innerHTML = '<button type="button" data-mode="calculator"></button><button type="button" data-mode="manual"></button>';
  const drawer = '[data-sidebar="sidebar"][data-mobile="true"]';
  const dialogs = '[data-slot="dialog-content"],[data-slot="sheet-content"],[data-slot="drawer-root"],[role="alertdialog"],' + drawer;
  const pageElement = () => find('[data-workbench-shell] [data-app-scroll-area]');
  const originalMenu = () => find('[data-app-topbar] [data-sidebar="trigger"]') ||
    find('[data-agent-chat] [data-sidebar="trigger"]') || find('[data-sidebar="trigger"]');
  const isSchedule = page => ['calculator', 'manual', 'mower'].includes(page);
  const isTool = page => ['account-health', 'training', 'training-planner', 'mastery', 'recruitment', 'skill-query', 'agent', 'mower'].includes(page);
  const isPersonalPage = page => ['skland', 'gacha', 'inventory', 'account', 'billing', 'referral'].includes(page);
  const isMine = page => ['settings', 'changelog'].includes(page) || isPersonalPage(page) || publicPages.includes(page);
  let sklandAvailable, checkingSkland = false, pendingSkland = '', profileTab = '';
  let page = '', locale = -1, modalOpen = false, request, jump, frame, observedPage;
  let settingsTarget = '', originPage = '', restoring = false;
  let lastSchedule = 'calculator', profileScroll = 0, pendingScroll = 0;
  function keyboard(open) {
    root.toggleAttribute('data-rm-ime', open);
    if (page === 'manual') requestAnimationFrame(fitManualMenu);
  }
  function usage(status) {
    usageStatus = status;
    const badge = find('#rm-usage-state', options);
    if (badge) badge.textContent = status === 'on' ? t('已开启','已開啟','On') :
      status === 'off' ? t('已关闭','已關閉','Off') : t('未配置','未設定','Unavailable');
  }
  function current(button, active) {
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  function labels() {
    find('b', plan).textContent = t('排班', '排班', 'Schedule');
    find('b', me).textContent = t('我的', '我的', 'Me');
    find('#rm-nav', surface).ariaLabel = t('主导航', '主導覽', 'Main navigation');
    title.textContent = t('我的', '我的', 'Me');
    menu.ariaLabel = t('打开侧边栏', '開啟側邊欄', 'Open sidebar');
    switcher.ariaLabel = t('排班方式', '排班方式', 'Schedule mode');
    switcher.firstElementChild.textContent = t('自动排班', '自動排班', 'Auto');
    switcher.lastElementChild.textContent = t('手动排班', '手動排班', 'Manual');
    renderOptions();
  }

  function renderOptions() {
    options.replaceChildren();
    function group(heading) {
      const section = document.createElement('section');
      const label = document.createElement('h2');
      label.textContent = heading;
      const rows = document.createElement('div');
      section.append(label, rows);
      options.append(section);
      return rows;
    }
    function row(parent, symbol, label, action) {
      const link = typeof action === 'string';
      const item = document.createElement(link ? 'a' : 'button');
      item.className = 'rm-row';
      item.innerHTML = '<span class="rm-symbol">' + icon(symbol) + '</span><span class="rm-caption"></span>' +
        (symbol === 'moon' || symbol === 'zap' ? '<span class="rm-toggle" aria-hidden="true"></span>' : icon('chevron'));
      find('.rm-caption', item).textContent = label;
      if (link) {
        item.href = action;
        item.onclick = () => {
          // Keep this marker on the originating entry, not in shared tab storage.
          try {
            history.replaceState({...history.state, riicMobileProfile: page, riicMobileScroll: profile.scrollTop}, '');
          } catch {}
        };
      } else {
        item.type = 'button';
        item.onclick = action;
      }
      parent.append(item);
      return item;
    }
    const skland = group(t('森空岛','森空島','Skland'));
    skland.id = 'rm-skland-links';
    skland.parentElement.hidden = !sklandAvailable;
    for (const [symbol, label, path] of [
      ['overview', t('概览','概覽','Overview'), '/skland'],
      ['inventory', t('背包','背包','Backpack'), '/skland/inventory'],
      ['infrastructure', t('基建','基建','Base'), '/skland/infrastructure']
    ]) {
      skland.append(toolButton('rm-skland-link', symbol, label, () => openSkland(path)));
    }
    skland.append(toolButton('rm-skland-link', 'history', t('抽卡','抽卡','Pulls'), () => {
      if (page === 'gacha') {
        profileTab = location.pathname;
        return setProfile(false);
      }
      originPage = page;
      navigate('gacha');
    }));
    const prefs = group(t('常用功能', '常用功能', 'Shortcuts'));
    row(prefs, 'settings', t('账号与设置','帳號與設定','Account & settings'), () => openSettings('top'));
    row(prefs, 'sliders', t('排班与导出','排班與匯出','Schedule & export'), () => openSettings('scheduling'));
    const night = row(prefs, 'moon', t('夜间模式','夜間模式','Dark mode'), () => {
      const dark = !root.classList.contains('dark');
      const mode = dark ? 'dark' : 'light';
      // Same preference and change event as the site's ColorModeController.
      try { localStorage.setItem('riic-color-mode', mode); } catch {}
      root.classList.toggle('dark', dark);
      root.style.colorScheme = mode;
      window.dispatchEvent(new Event('riic-color-mode-change'));
      reflectTheme();
    });
    night.id = 'rm-dark-switch';
    night.setAttribute('role', 'switch');
    reflectTheme();
    const preloadRow = row(prefs, 'zap', t('图标预加载','圖示預載入','Preload icons'), () => {
      setPreloadEnabled(!preloadEnabled);
    });
    preloadRow.id = 'rm-preload-switch';
    preloadRow.setAttribute('role', 'switch');
    const preloadBadge = document.createElement('small');
    preloadBadge.id = 'rm-preload-state';
    preloadBadge.setAttribute('aria-live', 'polite');
    preloadRow.lastElementChild.before(preloadBadge);
    reflectPreload();
    if (offlineStatus === 'on' || offlineStatus === 'off') {
      const offlineRow = row(prefs, 'picture', t('离线图标包','離線圖示包','Offline icon pack'), 'riic-mobile://icons/settings');
      offlineRow.onclick = null;
      const offlineBadge = document.createElement('small');
      offlineBadge.id = 'rm-offline-state';
      offlineBadge.setAttribute('aria-live', 'polite');
      offlineRow.lastElementChild.before(offlineBadge);
      offlineIcons(offlineStatus);
    }
    if (usageStatus) {
      const link = row(prefs, 'levels', t('使用统计','使用統計','Usage statistics'), 'riic-mobile://usage/settings');
      link.onclick = null;
      const state = document.createElement('small');
      state.id = 'rm-usage-state';
      state.setAttribute('aria-live', 'polite');
      link.lastElementChild.before(state);
      usage(usageStatus);
    }
    const help = group(t('帮助与关于', '說明與關於', 'Help & information'));
    row(help, 'guide', t('使用指南','使用指南','User guide'), '/docs');
    row(help, 'history', t('更新日志','更新日誌','Changelog'), '/changelog');
    const update = row(help, 'update', t('检查更新','檢查更新','Check for updates'), 'riic-mobile://updates/check');
    // Native code handles this fixed, user-initiated link. No page navigation.
    update.onclick = null;
    const badge = document.createElement('small');
    badge.textContent = 'v' + (uiVersion || appVersion || '');
    update.lastElementChild.before(badge);
    row(help, 'about', t('关于我们','關於我們','About us'), '/about');
  }

  function reflectTheme() {
    find('#rm-dark-switch', options)?.setAttribute('aria-checked', String(root.classList.contains('dark')));
  }
  new MutationObserver(reflectTheme).observe(root, {attributes:true, attributeFilter:['class']});

  function offlineIcons(status) {
    offlineStatus = status;
    const badge = find('#rm-offline-state', options);
    if (badge) badge.textContent = status === 'on' ? t('已开启','已開啟','On') :
      status === 'off' ? t('已关闭','已關閉','Off') : t('未内置','未內建','Unavailable');
    if (status === 'on') {
      coreQueued = false;
      highIconQueue.length = 0;
      lowIconQueue.length = 0;
      queuedIcons.clear();
    } else if (preloadEnabled && siteImagesEnabled()) {
      coreQueued = false;
      queueBaseIcons();
      collectDomImages(document, true);
    }
    reflectPreload();
  }

  // Preload core UI icons and previously observed versioned operator/skill
  // icons during idle frames without competing with active scrolling or input.
  const PRELOAD_KEY = 'riic-mobile-icon-preload';
  const ICON_CACHE_KEY = 'riic-mobile-icon-cache-v1';
  const SITE_SETTINGS_KEY = 'riic-web-user-settings';
  const ICON_PATH = /^\/(?:icon\.png|images\/(?:operator-portraits|building-skills|products|items|profession|elite|building-room-emblems|building-room-backgrounds|ui|agent)\/[^?#\s]+)$/;
  const BUNDLED_ICON = /^\/(?:icon\.png|images\/(?:operator-portraits|building-skills|products|profession|elite|building-room-emblems|building-room-backgrounds|ui)\/[^?#\s]+)$/;
  const CORE_ICONS = [
    '/icon.png',
    '/images/ui/facility-grid.svg',
    '/images/elite/elite_0.png', '/images/elite/elite_1.png', '/images/elite/elite_2.png',
    ...['先锋','近卫','重装','狙击','术师','医疗','辅助','特种'].map(p => '/images/profession/' + p + '.webp'),
    ...['control','dormitory','hire','manufacture','meeting','none','power','trading','training','workshop']
      .flatMap(k => ['/images/building-room-backgrounds/bk_' + k + '.webp', '/images/building-room-emblems/emblem_' + k + '.png'])
  ];
  let preloadEnabled = true;
  try { preloadEnabled = localStorage.getItem(PRELOAD_KEY) !== 'off'; } catch {}
  const rememberedIcons = new Map();
  try {
    const saved = JSON.parse(localStorage.getItem(ICON_CACHE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      for (const [k, v] of Object.entries(saved)) {
        if (typeof k === 'string' && typeof v === 'string' && ICON_PATH.test(k)) rememberedIcons.set(k, v);
      }
    }
  } catch {}
  const warmedIcons = new Set();
  const queuedIcons = new Set();
  const highIconQueue = [];
  const lowIconQueue = [];
  let activePreloads = 0, preloadTimer = 0, persistIconsTimer = 0, scrollingUntil = 0, coreQueued = false;
  let lastDomScan = 0;

  function siteImagesEnabled() {
    try {
      const raw = localStorage.getItem(SITE_SETTINGS_KEY);
      if (!raw) return true;
      return JSON.parse(raw)?.showImages !== false;
    } catch { return true; }
  }
  function slowNetwork() {
    const conn = navigator.connection;
    return !!(conn && (conn.saveData || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g'));
  }
  function canPreload() {
    return preloadEnabled && siteImagesEnabled() && !document.hidden && !keyboardOpen &&
      !slowNetwork() && Date.now() >= scrollingUntil;
  }
  function reflectPreload() {
    const rowEl = find('#rm-preload-switch', options);
    const badge = find('#rm-preload-state', options);
    const active = preloadEnabled && siteImagesEnabled();
    if (rowEl) rowEl.setAttribute('aria-checked', String(active));
    if (badge) {
      badge.textContent = !siteImagesEnabled() ? t('图片已关','圖片已關','Images off') :
        !preloadEnabled ? t('已关闭','已關閉','Off') :
        warmedIcons.size ? t('已预热 ' + warmedIcons.size,'已預熱 ' + warmedIcons.size, warmedIcons.size + ' cached') :
        t('已开启','已開啟','On');
    }
  }
  function normalizeIconUrl(raw) {
    if (!raw || typeof raw !== 'string' || raw.startsWith('data:') || raw.startsWith('blob:')) return null;
    try {
      const parsed = new URL(raw, location.origin);
      if (parsed.origin !== location.origin || !ICON_PATH.test(parsed.pathname)) return null;
      return { path: parsed.pathname, url: parsed.pathname + parsed.search };
    } catch { return null; }
  }
  function flushRememberedIcons() {
    persistIconsTimer = 0;
    try {
      if (rememberedIcons.size > 1200) {
        const excess = rememberedIcons.size - 1200;
        let removed = 0;
        for (const k of rememberedIcons.keys()) {
          rememberedIcons.delete(k);
          if (++removed >= excess) break;
        }
      }
      localStorage.setItem(ICON_CACHE_KEY, JSON.stringify(Object.fromEntries(rememberedIcons)));
    } catch {}
  }
  function rememberIcon(norm) {
    if (!norm) return;
    if (rememberedIcons.get(norm.path) === norm.url) return;
    rememberedIcons.delete(norm.path);
    rememberedIcons.set(norm.path, norm.url);
    if (!persistIconsTimer) persistIconsTimer = setTimeout(flushRememberedIcons, 2000);
  }
  function queueIcon(raw, priority, remember) {
    const norm = normalizeIconUrl(raw);
    if (!norm) return;
    if (remember) rememberIcon(norm);
    if (warmedIcons.has(norm.url) || queuedIcons.has(norm.url)) return;
    queuedIcons.add(norm.url);
    (priority ? highIconQueue : lowIconQueue).push(norm);
    schedulePreload(priority ? 40 : 180);
  }
  function queueBaseIcons() {
    if (coreQueued) return;
    coreQueued = true;
    if (offlineStatus !== 'on') {
      for (const raw of CORE_ICONS) queueIcon(raw, false, false);
    }
    const saved = Array.from(rememberedIcons.values());
    saved.sort((a, b) => {
      const rank = u => u.includes('/products/') ? 0 : u.includes('/operator-portraits/') ? 1 : u.includes('/building-skills/') ? 2 : 3;
      return rank(a) - rank(b);
    });
    for (const raw of saved) {
      if (offlineStatus === 'on' && BUNDLED_ICON.test(raw.split('?')[0])) continue;
      queueIcon(raw, false, false);
    }
  }
  function schedulePreload(delay = 120) {
    if (preloadTimer || (!highIconQueue.length && !lowIconQueue.length)) return;
    preloadTimer = setTimeout(() => {
      preloadTimer = 0;
      if (typeof requestIdleCallback === 'function') requestIdleCallback(pumpPreload, {timeout: 600});
      else pumpPreload();
    }, delay);
  }
  function pumpPreload() {
    if (!highIconQueue.length && !lowIconQueue.length) return;
    if (!canPreload()) {
      if (preloadEnabled && siteImagesEnabled() && !document.hidden) schedulePreload(360);
      return;
    }
    while (activePreloads < 2 && (highIconQueue.length || lowIconQueue.length)) {
      const item = highIconQueue.length ? highIconQueue.shift() : lowIconQueue.shift();
      queuedIcons.delete(item.url);
      if (warmedIcons.has(item.url)) continue;
      if (typeof Image !== 'function') { warmedIcons.add(item.url); continue; }
      activePreloads++;
      const img = new Image();
      img.decoding = 'async';
      img.fetchPriority = 'low';
      img.referrerPolicy = 'no-referrer';
      let done = false;
      const finish = ok => {
        if (done) return;
        done = true;
        clearTimeout(guard);
        img.onload = img.onerror = null;
        activePreloads = Math.max(0, activePreloads - 1);
        if (ok) {
          warmedIcons.add(item.url);
          if (!profile.hidden) reflectPreload();
        } else if (rememberedIcons.get(item.path) === item.url) {
          rememberedIcons.delete(item.path);
          if (!persistIconsTimer) persistIconsTimer = setTimeout(flushRememberedIcons, 2000);
        }
        if (highIconQueue.length || lowIconQueue.length) schedulePreload(25);
      };
      const guard = setTimeout(() => finish(false), 12000);
      img.onload = () => {
        if (typeof img.decode === 'function') img.decode().catch(() => {}).finally(() => finish(true));
        else finish(true);
      };
      img.onerror = () => finish(false);
      img.src = item.url;
      if (img.complete && img.naturalWidth > 0) img.onload();
    }
  }
  function collectDomImages(scope, force) {
    const now = Date.now();
    if (!force && now - lastDomScan < 350) { queueImageScan(); return; }
    lastDomScan = now;
    const target = scope || document;
    const images = target.querySelectorAll?.('img[src]');
    if (!images?.length) return;
    const priority = !!scope;
    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      if (!img.decoding || img.decoding === 'auto') img.decoding = 'async';
      if (preloadEnabled && siteImagesEnabled()) queueIcon(img.getAttribute('src'), priority, true);
    }
  }
  function setPreloadEnabled(enable) {
    preloadEnabled = !!enable;
    try { localStorage.setItem(PRELOAD_KEY, preloadEnabled ? 'on' : 'off'); } catch {}
    if (!preloadEnabled) {
      highIconQueue.length = 0;
      lowIconQueue.length = 0;
      queuedIcons.clear();
    } else {
      coreQueued = false;
      queueBaseIcons();
      collectDomImages(document, true);
      schedulePreload(60);
    }
    reflectPreload();
  }
  if (typeof PerformanceObserver === 'function') {
    try {
      const resourceWatch = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (entry.responseStatus && entry.responseStatus >= 400) continue;
          const norm = normalizeIconUrl(entry.name);
          if (!norm) continue;
          warmedIcons.add(norm.url);
          rememberIcon(norm);
        }
      });
      resourceWatch.observe({type: 'resource', buffered: true});
    } catch {}
  }
  document.addEventListener('scroll', () => { scrollingUntil = Date.now() + 300; }, {passive: true, capture: true});
  document.addEventListener('load', event => {
    const img = event.target;
    if (img?.tagName !== 'IMG') return;
    const norm = normalizeIconUrl(img.currentSrc || img.getAttribute('src'));
    if (!norm) return;
    warmedIcons.add(norm.url);
    rememberIcon(norm);
  }, true);
  window.addEventListener('riic-user-settings-change', () => {
    if (!siteImagesEnabled()) {
      highIconQueue.length = 0;
      lowIconQueue.length = 0;
      queuedIcons.clear();
    } else if (preloadEnabled) {
      coreQueued = false;
      queueBaseIcons();
    }
    reflectPreload();
  });
  window.addEventListener('storage', event => {
    if (event.key === SITE_SETTINGS_KEY) reflectPreload();
  });
  // Mobile sidebars are unmounted while closed. Check the site's public feature
  // flags once if there is no visible Skland control, without requesting player data.
  async function checkSkland() {
    if (page === 'skland' || page === 'gacha' || find('[data-skland-account-control],[data-primary-navigation-page="skland"]')) {
      sklandAvailable = true;
    } else if (sklandAvailable === undefined && !checkingSkland) {
      checkingSkland = true;
      const cancel = new AbortController();
      const timer = setTimeout(() => cancel.abort(), 5000);
      try {
        const res = await fetch('/api/readiness', {credentials:'omit', signal:cancel.signal});
        if (!res.ok) return;
        const body = await res.json();
        // A disabled feature omits skland. A temporary outage still has a status page.
        if (body?.success && body.data && !sklandAvailable)
          sklandAvailable = typeof body.data.skland?.available === 'boolean';
      } catch { /* Keep the existing sidebar available offline. */ }
      finally { clearTimeout(timer); checkingSkland = false; }
    }
    const links = find('#rm-skland-links', options);
    if (links) links.parentElement.hidden = !sklandAvailable;
    restoreProfileScroll();
  }
  const sklandSelector = '[data-skland-page],[data-skland-view-tabs],[data-skland-account-select],main,[role="status"],[data-skland-compact-layout]';
  function openSkland(path) {
    pendingSkland = path;
    profileTab = page === 'skland' || path !== '/skland' ? path : '';
    if (page !== 'skland') {
      originPage = page;
      navigate('skland');
      return;
    }
    setProfile(false);
    schedule();
  }
  function bindSkland(area) {
    // Enter through the guarded workbench first, then use its own tab links.
    const tabs = find('[data-skland-view-tabs]', area);
    if (pendingSkland && tabs) {
      const link = find('a[href="' + pendingSkland + '"]', tabs);
      pendingSkland = '';
      find('#rm-skland-manage', area)?.setAttribute('aria-expanded', 'false');
      if (link && link.getAttribute('aria-selected') !== 'true') link.click();
      (find('[data-overlayscrollbars-viewport]', area) || area).scrollTop = 0;
    }
    const inventory = find('[data-skland-page] [role="tabpanel"] > main', area);
    if (inventory) bindInventory(inventory);
    const rooms = find('[data-skland-compact-layout]', area);
    if (rooms) bindRooms(rooms);
    const header = find('[data-skland-page] > header', area);
    const actions = header && find('[data-status-center-actions]', header);
    const identity = header && find('[data-status-center-identity]', header);
    if (!actions || !identity || !find('[data-skland-account-select]', actions)) return;
    let manage = find('#rm-skland-manage', identity);
    if (!manage) {
      manage = toolButton('rm-tool-toggle', 'sliders', '', () => {
        const expand = manage.getAttribute('aria-expanded') !== 'true';
        manage.setAttribute('aria-expanded', String(expand));
      });
      manage.id = 'rm-skland-manage';
      manage.setAttribute('aria-expanded', 'false');
      identity.append(manage);
    }
    if (!actions.id) actions.id = 'rm-skland-accounts';
    manage.setAttribute('aria-controls', actions.id);
    manage.lastElementChild.textContent = t('管理', '管理', 'Manage');
  }
  // Keep the site's original inventory controls, estimates and room cards mounted.
  function sklandFilters(owner, anchor, label, choices, update) {
    const existing = find('.rm-skland-filters', owner);
    const keys = choices.map(([key]) => key);
    if (existing?.lang === root.lang && existing.dataset.keys === keys.join(',')) return;
    if (!keys.length) {
      existing?.remove();
      delete owner.dataset.rmGroup;
      return;
    }
    const nav = document.createElement('nav');
    nav.className = 'rm-skland-filters';
    nav.lang = root.lang;
    nav.dataset.keys = keys.join(',');
    nav.ariaLabel = label;
    const select = key => {
      owner.dataset.rmGroup = key;
      for (const button of nav.children) button.setAttribute('aria-pressed', String(button.dataset.key === key));
    };
    for (const [key, text] of [['all', t('全部','全部','All')], ...choices]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.key = key;
      button.textContent = text;
      button.onclick = () => {
        const scrolled = owner.getBoundingClientRect().top < 56;
        select(key);
        update?.();
        if (scrolled) owner.scrollIntoView({block:'start', behavior:'instant'});
      };
      nav.append(button);
    }
    select(keys.includes(owner.dataset.rmGroup) ? owner.dataset.rmGroup : 'all');
    if (existing) existing.replaceWith(nav);
    else anchor.before(nav);
  }
  function bindInventory(main) {
    const search = find(':scope > div > section > div:first-child > input:not([inputmode="numeric"])', main);
    if (!search) return;
    const content = search.parentElement.parentElement;
    let clear = find('.rm-stock-clear', search.parentElement);
    if (!clear) {
      main.setAttribute('data-rm-inventory', '');
      search.enterKeyHint = 'search';
      clear = toolButton('rm-stock-clear', 'close', '', () => {
        // Notify the controlled search field without altering any quantity input.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search, '');
        search.dispatchEvent(new Event('input', {bubbles: true}));
        search.focus({preventScroll:true});
      });
      search.after(clear);
      search.addEventListener('input', () => requestAnimationFrame(filterItems));
    }
    clear.ariaLabel = t('清空搜索','清空搜尋','Clear search');
    clear.hidden = !search.value;
    function filterItems() {
      clear.hidden = !search.value;
      const query = search.value.trim().toLocaleLowerCase();
      let matches = 0;
      for (const group of content.querySelectorAll('[data-rm-stock]')) {
        const selected = content.dataset.rmGroup === 'all' || group.dataset.rmStock === content.dataset.rmGroup;
        let count = 0;
        // The website already searches materials, but keeps manual fields and
        // common resources in the list. Only narrow those by the displayed name.
        for (const item of group.querySelectorAll(':scope > .grid > div')) {
          const fixed = query && (group.dataset.rmStock === 'resources' || find('input[inputmode="numeric"]', item));
          const name = fixed && find('.break-words', item);
          const hide = name && !name.textContent.toLocaleLowerCase().includes(query);
          item.toggleAttribute('data-rm-filtered', !!hide);
          if (!hide) count++;
        }
        group.toggleAttribute('data-rm-filtered', !selected || !count);
        if (selected) matches += count;
      }
      const empty = find('.rm-stock-empty', content);
      if (empty) empty.hidden = matches > 0;
      const count = find('.rm-stock-count', main);
      if (count) {
        // The unfiltered total belongs to the server. Manual slots can also
        // appear when the inventory is empty or could not be loaded.
        count.hidden = content.dataset.rmGroup === 'all' && !query;
        count.textContent = t('显示 ' + matches + ' 项', '顯示 ' + matches + ' 項', matches === 1 ? '1 result' : matches + ' results');
      }
    }
    const resources = find('[role="status"]', content)?.parentElement.parentElement;
    const categories = content.querySelectorAll(':scope > section');
    if (!resources || categories.length !== 3) return;
    const heading = find(':scope > div > header h1', main);
    if (heading && !find('.rm-stock-count', main)) {
      const count = document.createElement('span');
      count.className = 'rm-stock-count';
      heading.parentElement.append(count);
    }
    const choices = [
      ['resources', t('资源','資源','Funds')],
      ['materials', t('材料','材料','Items')],
      ['upgrades', t('模组等','模組等','Upgrades')],
      ['other', t('其他','其他','Other')]
    ];
    for (const group of resources.children) {
      if (find(':scope > h3', group)) group.dataset.rmStock = 'resources';
    }
    categories.forEach((group, i) => { group.dataset.rmStock = choices[i + 1][0]; });
    sklandFilters(content, resources, t('背包分类','背包分類','Inventory categories'), choices, filterItems);
    let empty = find('.rm-stock-empty', content);
    if (!empty) {
      empty = document.createElement('p');
      empty.className = 'rm-stock-empty';
      empty.setAttribute('aria-live', 'polite');
      categories[2].after(empty);
    }
    empty.textContent = t('没有符合条件的物品','沒有符合條件的物品','No matching items');
    filterItems();
  }
  function bindRooms(rooms) {
    const panel = rooms.closest('[role="tabpanel"]');
    const metrics = panel && find('[data-skland-metric-section="building"]', panel);
    if (!metrics) return;
    const choices = [
      ['production', t('生产','生產','Production'), '[data-skland-compact-column="production"] [data-room-group]'],
      ['functional', t('功能','功能','Support'), '[data-skland-functional-rooms]'],
      ['dormitory', t('宿舍','宿舍','Dorms'), '[data-room-group="dormitory"]']
    ].filter(([, , selector]) => find(selector, rooms));
    const owner = metrics.parentElement;
    sklandFilters(owner, metrics, t('基建分区','基建分區','Facilities'), choices);
  }
  function openSettings(target) {
    settingsTarget = target;
    if (page !== 'settings') originPage = page;
    else profileTab = location.pathname;
    setProfile(false);
    if (page === 'settings') positionSettings();
    else navigate('settings');
  }
  // Decorate the original controls in place. The site still handles changes,
  // linked values, disabled states, account permissions and persistence.
  const settingIcons = {
    'strict-maa-operator-order':'order', 'allow-replacement-operator-sort':'swap',
    'image-export-scope':'picture', 'color-mode':'moon', 'schedule-view-control':'sliders',
    'skill-pagination':'list', 'highlight-no-layout-skill':'eye',
    'show-progression-recalculate':'levels', 'show-manual-schedule-edit':'edit',
    'show-mower':'calendar', 'show-feedback':'message', 'show-floating-agent':'person',
    'load-english-resources':'language', 'show-images':'picture'
  };
  function settingRow(label, symbol) {
    const row = label.parentElement;
    if (row.classList.contains('rm-row')) return;
    row.classList.add('rm-row');
    label.classList.add('rm-caption');
    if (symbol) row.insertAdjacentHTML('afterbegin','<span class="rm-symbol">' + icon(symbol) + '</span>');
    if (label.tagName !== 'LABEL') return;
    row.addEventListener('click', event => {
      if (event.defaultPrevented || event.target.closest('button, input, [role="switch"], [data-slot="input-group"]')) return;
      const control = find('[role="switch"],[data-slot="input-group-button"],button[aria-expanded]', row);
      if (!control || control.disabled || control.getAttribute('aria-disabled') === 'true') return;
      // A native label already activates the switch's own checkbox.
      if (control.matches('[role="switch"]') && label.contains(event.target)) return;
      event.preventDefault();
      control.click();
    });
  }
  function renderSettings(area) {
    const settings = find('[data-user-settings-page]', area);
    if (!settings) return;
    const login = find('[data-website-account-sign-in-prompt] button', settings);
    if (login && !find('.rm-symbol',login)) {
      login.classList.add('rm-row');
      login.insertAdjacentHTML('afterbegin','<span class="rm-symbol">' + icon('person') + '</span>');
      login.insertAdjacentHTML('beforeend',icon('chevron'));
    }
    for (const group of settings.querySelectorAll('[data-settings-group]')) {
      if (!['scheduling','display','features','resources'].includes(group.dataset.settingsGroup)) continue;
      const heading = find('h3', group);
      const list = find(':scope > p + div', group);
      if (!heading || !list) continue;
      group.classList.add('rm-prefs');
      list.classList.add('rm-list');
      let help = find('.rm-help', group);
      if (!help) {
        help = document.createElement('button');
        help.type = 'button';
        help.className = 'rm-help';
        help.innerHTML = '<span></span>' + icon('chevron');
        help.setAttribute('aria-expanded','false');
        help.onclick = () => help.setAttribute('aria-expanded', String(group.toggleAttribute('data-rm-explain')));
        heading.after(help);
      }
      const name = t('说明','說明','Details');
      if (help.firstElementChild.textContent !== name) help.firstElementChild.textContent = name;
      help.ariaLabel = heading.textContent + ' ' + name;
      for (const label of list.querySelectorAll('label[for]')) {
        const id = label.htmlFor;
        if (settingIcons[id] || find('[role="switch"],[role="combobox"]', label.parentElement)) {
          settingRow(label, settingIcons[id]);
        }
        if (id === 'schedule-view-control') {
          const row = label.parentElement;
          row.parentElement.classList.add('rm-view');
          find('button', row)?.setAttribute('aria-expanded', String(!!row.nextElementSibling));
        }
      }
      const language = find('[role="group"][aria-busy]', list)?.previousElementSibling;
      if (language) settingRow(language,'language');
    }
  }
  function positionSettings() {
    if (!settingsTarget || page !== 'settings') return;
    const target = find(settingsTarget === 'top' ? '[data-user-settings-page]' : '[data-settings-group="scheduling"]');
    if (!target) return;
    settingsTarget = '';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (target.isConnected) target.scrollIntoView({block:'start', behavior:'instant'});
    }));
  }
  // Restore the profile when returning from a separate document in WebView.
  if (performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
    originPage = history.state?.riicMobileProfile || '';
    if (originPage && Number.isFinite(history.state?.riicMobileScroll)) profileScroll = history.state.riicMobileScroll;
    restoring = !!originPage;
  }
  function clearReturnMarker() {
    if (!history.state?.riicMobileProfile) return;
    const {riicMobileProfile, riicMobileScroll, ...state} = history.state;
    try { history.replaceState(state, ''); } catch {}
  }
  clearReturnMarker();
  window.addEventListener('pageshow', event => {
    if (event.persisted) clearReturnMarker();
  });
  window.addEventListener('popstate', () => {
    restoring = !!originPage;
    schedule();
  });

  // Public pages have no calculator sidebar or login provider. Return to a
  // real workbench before opening the account screen, even after a deep link.
  const mineHash = '#riic-mobile-me';
  function home(showMine) {
    location.replace(showMine ? '/' + mineHash : '/');
  }
  const entryPath = location.pathname;
  const internalParent = document.referrer.startsWith(location.origin + '/');
  function returnToApp() {
    if (profileTab && isMine(page) && location.pathname === profileTab) {
      profileTab = '';
      setProfile(true, true);
      return;
    }
    // History length includes forward entries. Reaching the first document
    // after visiting a child must still provide a way back to the workbench.
    const inAppHistory = internalParent || originPage || location.pathname !== entryPath;
    const canReturn = inAppHistory && (window.navigation?.canGoBack ?? history.length > 1);
    if (isTool(page) && (entryPath === location.pathname || !canReturn)) plan.click();
    else if (canReturn) history.back();
    else home(true);
  }
  const previous = document.createElement('button');
  previous.type = 'button';
  previous.id = 'rm-previous';
  previous.setAttribute('data-html2canvas-ignore', '');
  previous.innerHTML = icon('chevron');
  previous.onclick = back;
  const agentHeader = '[data-agent-chat]:not([data-agent-compact]) [data-agent-header]';
  function pageNavigation(bar) {
    let host;
    if (page === 'docs') host = docsHeader;
    else if (page === 'about') host = find('main > header > .app-content-track');
    else if (page === 'terms' || page === 'privacy') host = find('main > article > div:first-child');
    else if (page === 'plan') host = find('[data-plan-artifact-page] > header');
    else if (page === 'plush' || page === 'wishes') host = find('main');
    else if (page === 'agent') host = find(agentHeader) || bar;
    else if (isMine(page) || isTool(page)) host = bar;
    if (!host) { previous.remove(); return; }
    previous.ariaLabel = t('返回', '返回', 'Back');
    if (page === 'terms' || page === 'privacy') host.dataset.rmTitle = find('main > article h1')?.textContent || '';
    if (previous.parentElement !== host) host.prepend(previous);
  }

  // Standalone mobile user guide taking over /docs so instructions always
  // match the Android phone layout without desktop screenshots or shortcuts.
  const DOC_GROUPS = [
    {id: 'start', title: ['快速上手', '快速上手', 'Getting started']},
    {id: 'schedule', title: ['排班操作', '排班操作', 'Scheduling']},
    {id: 'tools', title: ['常用工具', '常用工具', 'Tools']},
    {id: 'faq', title: ['排疑与设置', '排疑與設定', 'FAQ & settings']}
  ];
  const DOC_ARTICLES = [
    {
      id: 'first-import', group: 'start',
      title: ['3 步完成首次配置与排班', '3 步完成首次配置與排班', '3-step box & layout setup'],
      summary: ['在手机上导入干员 Box、选定基建布局并生成你的第一份排班。', '在手機上匯入幹員 Box、選定基建佈局並產生第一份排班。', 'Import your operators, pick a layout, and generate your first plan on mobile.'],
      keywords: 'box setup 首次 导入 配置 布局 电力 换班 手动 批量',
      steps: [
        ['在排班页顶部点击「配置 Box 与布局」，依次完成「干员数据 → 布局 → 设施」三步。', '在排班頁頂部點擊「配置 Box 與佈局」，依序完成「幹員資料 → 佈局 → 設施」三步。', 'Tap "Box & Layout" at the top of the Schedule tab and finish Operators → Layout → Facilities.'],
        ['第 1 步可选择「森空岛同步」「MAA 导入」或直接「手动选择 Box」；手动选人时可按星级/职业筛选，全体调整与清空在「批量操作」里，选完点击底部「使用这份 Box」。', '第 1 步可選擇「森空島同步」「MAA 匯入」或直接「手動選擇 Box」；手動選人時可依星級/職業篩選，全體調整與清空在「批量操作」裡，選完點擊底部「使用這份 Box」。', 'In Step 1, choose Skland sync, MAA import, or manual Box selection. Use Filters and Bulk edit, then tap "Use this Box" at the bottom.'],
        ['核对第 2/3 步的布局与设施后，电力和换班校验会显示在底部按钮上方；确认无误即可生成排班。', '核對第 2/3 步的佈局與設施後，電力與換班校驗會顯示在底部按鈕上方；確認無誤即可產生排班。', 'Review Layout and Facilities in Steps 2–3, check power/rotation warnings above the bottom button, then generate your schedule.']
      ],
      tip: ['生成后如需只改练度或改排班，可点方案卡片里的「调整方案」切换修改练度或转入手动编辑。', '產生後若只需調整練度或改排班，可點方案卡片裡的「調整方案」切換修改練度或轉入手動編輯。', 'Use "Adjust plan" after solving to tweak operator promotion levels or jump directly into Manual editing.'],
      action: {href: '/', label: ['打开自动排班', '開啟自動排班', 'Open Auto Schedule']},
      related: ['skland-sync', 'maa-import', 'faq-box']
    },
    {
      id: 'skland-sync', group: 'start',
      title: ['森空岛同步与角色切换', '森空島同步與角色切換', 'Skland sync & characters'],
      summary: ['从底部「我的」直接进入概览、背包、基建与抽卡，并同步当前游戏角色数据。', '從底部「我的」直接進入概覽、背包、基建與抽卡，並同步目前遊戲角色資料。', 'Open Overview, Backpack, Base, and Pulls from Me and sync your active character.'],
      keywords: 'skland 森空岛 绑定 扫码 凭据 管理 角色 概览 背包 基建',
      steps: [
        ['点击底部导航「我的」，在「森空岛」卡片中可直达「概览」「背包」「基建」「抽卡」。', '點擊底部導覽「我的」，在「森空島」卡片中可直達「概覽」「背包」「基建」「抽卡」。', 'Open the Me tab and jump directly to Overview, Backpack, Base, or Pulls under Skland.'],
        ['首次使用按页面提示完成登录或凭据绑定；如需切换官服/B服角色或解绑，点角色卡右侧「管理」。', '首次使用依頁面提示完成登入或憑據綁定；如需切換角色或解除綁定，點角色卡右側「管理」。', 'Follow the on-screen sign-in or credential prompt. Tap Manage on the character card to switch characters or sign out.'],
        ['同步完成后，回到排班页「配置 Box 与布局」的第 1 步即可选用最新森空岛 Box。', '同步完成後，回到排班頁「配置 Box 與佈局」的第 1 步即可選用最新森空島 Box。', 'After syncing, select Skland in Step 1 of Box & Layout to solve with your latest roster.']
      ],
      tip: ['若站点未开启森空岛功能，「我的」页面会自动隐藏该组快捷入口；按系统返回键可逐层收起角色管理面板。', '若站點未開啟森空島功能，「我的」頁面會自動隱藏該組捷徑；按系統返回鍵可逐層收合角色管理面板。', 'If Skland is disabled on the site, this section stays hidden. Android Back closes menus and panels layer by layer.'],
      action: {href: '/skland', label: ['前往森空岛', '前往森空島', 'Open Skland']},
      related: ['first-import', 'faq-box', 'gacha-analysis']
    },
    {
      id: 'maa-import', group: 'start',
      title: ['MAA / Mower 排班导入与导出', 'MAA / Mower 排班匯入與匯出', 'MAA & Mower import / export'],
      summary: ['使用 Android 系统文件选择器导入或另存排班 JSON、CSV、图片与文本。', '使用 Android 系統檔案選擇器匯入或另存排班 JSON、CSV、圖片與文字。', 'Import or save JSON, CSV, TXT, and poster images via Android system document pickers.'],
      keywords: 'maa mower json export import 文件 导出 导入 8mb 作业图',
      steps: [
        ['导入干员数据：进入「配置 Box 与布局 → 干员数据」，选择 MAA 文件或粘贴内容。', '匯入幹員資料：進入「配置 Box 與佈局 → 幹員資料」，選擇 MAA 檔案或貼上內容。', 'For operator rosters, open Box & Layout → Operators and upload or paste your MAA file.'],
        ['导入已有排班：在「手动排班」点击「更多工具 → 导入排班文件」即可载入 MAA 或 Mower 排班；选错格式会弹出提示，可重选或取消。', '匯入既有排班：在「手動排班」點擊「更多工具 → 匯入排班檔案」即可載入 MAA 或 Mower 排班；格式錯誤會提示重選。', 'To import an existing schedule, open Manual → More tools → Import schedule file.'],
        ['导出文件与作业图：点击网页导出按钮后会唤起系统保存面板，支持 JSON/CSV/TXT/PNG/JPEG/WebP，单文件上限 8 MiB；多周期导出需逐份确认保存。', '匯出檔案與作業圖：點擊網頁匯出按鈕後會喚起系統儲存面板，支援 JSON/CSV/TXT/PNG/JPEG/WebP，單檔上限 8 MiB；多週期需逐份確認。', 'Exports open the Android save picker (up to 8 MiB per file). Multi-cycle exports prompt one file at a time.']
      ],
      tip: ['客户端仅申请联网权限，读写文件全程通过系统文件选择器完成，不会扫描设备相册或存储。', '用戶端僅申請聯網權限，讀寫檔案全程透過系統檔案選擇器完成，不會掃描裝置相簿或儲存空間。', 'The app only requests internet permission; file access always uses Android’s system picker.'],
      action: {href: '/manual', label: ['打开手动排班', '開啟手動排班', 'Open Manual Schedule']},
      related: ['first-import', 'manual-schedule', 'account-settings']
    },
    {
      id: 'first-schedule', group: 'schedule',
      title: ['自动排班、摘要与吸顶切班', '自動排班、摘要與吸頂切班', 'Auto schedule & shift navigation'],
      summary: ['在手机竖/横屏快速查看方案、匹配率、日产物明细以及多班次房间。', '在手機直/橫螢幕快速查看方案、匹配率、日產物明細以及多班次房間。', 'Check daily output, match score, and jump between shifts or facilities cleanly.'],
      keywords: '自动 排班 摘要 匹配率 产物 吸顶 设施 搜索 返回',
      steps: [
        ['竖屏顶部可直接切换「自动排班 / 手动排班」；再次点击底部「排班」按钮可快速回到列表顶部。', '直立螢幕頂部可直接切換「自動排班 / 手動排班」；再次點擊底部「排班」按鈕可快速回到列表頂部。', 'Switch between Auto and Manual at the top; tap the bottom Schedule tab again to scroll back to the top.'],
        ['排班摘要默认收起成一行（显示方案名与匹配率），点击可展开操作；展开后点击方案标题可全屏查看分组日产物明细。', '排班摘要預設收合成一行（顯示方案名與匹配率），點擊可展開操作；展開後點擊方案標題可全螢幕查看分組日產物明細。', 'The summary collapses to one row by default. Expand it and tap the plan title for full-screen daily production details.'],
        ['多班次排班向下浏览时，班次标签会自动吸顶；点旁的「设施」下拉可直接跳到并展开目标房间组。', '多班次排班向下瀏覽時，班次標籤會自動吸頂；點旁的「設施」下拉可直接跳到並展開目標房間組。', 'Shift tabs stick under the header while scrolling. Use the Rooms dropdown to jump straight to any facility group.']
      ],
      tip: ['展开排班搜索栏后，按 Android 系统返回键会先清空搜索词并恢复完整房间列表，不会误退出应用。', '展開排班搜尋欄後，按 Android 系統返回鍵會先清空搜尋詞並恢復完整房間列表，不會誤退出應用。', 'While searching rooms, pressing Android Back clears the search filter before navigating away.'],
      action: {href: '/', label: ['回到自动排班', '回到自動排班', 'Go to Auto Schedule']},
      related: ['manual-schedule', 'shifts', 'faq-box']
    },
    {
      id: 'manual-schedule', group: 'schedule',
      title: ['手动编辑、宿舍锁定与作业图', '手動編輯、宿舍鎖定與作業圖', 'Manual editor, dorms & poster'],
      summary: ['学会在手机上高效换人、安排宿舍、缩放作业图以及使用分层返回键。', '學會在手機上高效率換人、安排宿舍、縮放作業圖以及使用分層返回鍵。', 'Edit slots, lock dorms, zoom the schedule poster, and use layered Back navigation.'],
      keywords: '手动 选人 宿舍 锁定 作业图 缩放 批量 心情 回放 垃圾桶',
      steps: [
        ['点击房间空位或「宿舍安排」会弹出全屏选人界面，点「筛选」可展开房间、技能与星级条件；宿舍锁定栏支持左右滑动，房间右上角垃圾桶可一键清空该房间。', '點擊房間空位或「宿舍安排」會彈出全螢幕選人介面，點「篩選」可展開房間、技能與星級條件；宿舍鎖定欄支援左右滑動，房間右上角垃圾桶可一鍵清空。', 'Tap any slot or Dorms to open full-screen operator selection with collapsible Filters. Swipe locked dorm slots horizontally; use the bin icon to clear a room.'],
        ['「作业图」支持「全图 / 2× / 原尺寸」三档切换，放大后可拖动画布看细节，并直接点击头像选人；批量填写输入框支持横向滑动查看整行文本。', '「作業圖」支援「全圖 / 2× / 原尺寸」三檔切換，放大後可拖曳畫布看細節，並直接點擊頭像選人；批量填寫輸入框支援橫向滑動查看整行文字。', 'Switch the poster between Fit, 2×, and 1:1. Drag when zoomed and tap portraits directly to edit slots.'],
        ['按系统返回键会逐层关闭：先关闭下拉/筛选栏 → 再退回全图缩放或离开作业图/心情回放 → 最后才退出弹窗。', '按系統返回鍵會逐層關閉：先關閉下拉/篩選欄 → 再退回全圖縮放或離開作業圖/心情回放 → 最後才退出彈窗。', 'Android Back steps cleanly: collapse filters/menus first, reset poster zoom or return from simulation, then close the modal.']
      ],
      tip: ['从「手动排班 → 我的 → 账号与设置」进入设置后，点底部「排班」仍会精准回到手动排班页并保留草稿。', '從「手動排班 → 我的 → 帳號與設定」進入設定後，點底部「排班」仍會精準回到手動排班頁並保留草稿。', 'Your active workspace (Auto vs Manual) and scroll position stay preserved when jumping to Settings and back.'],
      action: {href: '/manual', label: ['打开手动排班', '開啟手動排班', 'Open Manual Schedule']},
      related: ['maa-import', 'first-schedule', 'shifts']
    },
    {
      id: 'shifts', group: 'schedule',
      title: ['轮班、无人机、菲亚梅塔与宿舍机制', '輪班、無人機、菲亞梅塔與宿舍機制', 'Rotations, drones, Fiammetta & dorms'],
      summary: ['快速了解基建换班节奏、无人机使用策略与休息安排原则。', '快速了解基建換班節奏、無人機使用策略與休息安排原則。', 'Understand shift timing, drone priority, Fiammetta swaps, and dorm recovery order.'],
      keywords: '轮班 班次 无人机 菲亚梅塔 宿舍 心情 243 153 效率',
      steps: [
        ['常用轮班如 12/6/6 或 8/8/8：每班都会同步考量干员心情消耗与下一班宿舍恢复，保证多日连续循环不掉链。', '常用輪班如 12/6/6 或 8/8/8：每班都會同步考量幹員心情消耗與下一班宿舍恢復，保證多日連續循環不掉鍊。', 'Standard rotations like 12/6/6 or 8/8/8 balance morale drain against dorm recovery across the full cycle.'],
        ['无人机默认优先投入高收益制造站或贸易站；如需指定某间房间，可在配置选项或手动排班「产出与无人机」中调整目标。', '無人機預設優先投入高收益製造站或貿易站；如需指定某間房間，可在配置選項或手動排班「產出與無人機」中調整目標。', 'Drones target high-value Manufacturing or Trading posts; customize targets in setup options or Manual → Output & drones.'],
        ['启用菲亚梅塔时，系统会尽量把它与核心高效率干员成对轮换并留出宿舍位；如果部分房间出现无加成干员，多为低心情时用于顶班或防止空转。', '啟用菲亞梅塔時，系統會盡量把它與核心高效率幹員成對輪換並留出宿舍位；如果部分房間出現無加成幹員，多為低心情時用於頂班或防止空轉。', 'Fiammetta swaps key operators at peak efficiency; filler operators keep rooms running while main workers rest.']
      ],
      tip: ['想测试不同干员替换后的效率与心情曲线，可在手动排班工具栏打开「心情回放」对比每一小时变化。', '想測試不同幹員替換後的效率與心情曲線，可在手動排班工具列打開「心情回放」對比每一小時變化。', 'Use Mood Simulation in the Manual toolbar to inspect hour-by-hour morale and output changes.'],
      action: {href: '/', label: ['调整轮班配置', '調整輪班配置', 'Configure Rotation']},
      related: ['first-schedule', 'manual-schedule', 'faq-box']
    },
    {
      id: 'tools', group: 'tools',
      title: ['养成规划、专精、公招与技能 Wiki', '養成規劃、專精、公招與技能 Wiki', 'Training, mastery, recruitment & Skills'],
      summary: ['从顶部菜单栏进入各项养成与查询工具，支持窄屏筛选与快捷锚点跳转。', '從頂部選單欄進入各項養成與查詢工具，支援窄螢幕篩選與快速錨點跳轉。', 'Access Account Health, Training, Mastery, Recruitment, and Skill Wiki from the drawer.'],
      keywords: '侧栏 养成 体检 计算 专精 公招 技能 wiki 助手 练卡',
      steps: [
        ['点击左上角菜单打开侧栏进入「账号体检」「养成计算」「专精规划」「公招计算」「练卡建议」或「技能 Wiki」；底部仍保留「排班」「我的」。', '點擊左上角選單開啟側欄進入「帳號體檢」「養成計算」「專精規劃」「公招計算」「練卡建議」或「技能 Wiki」；底部仍保留「排班」「我的」。', 'Open the navigation drawer for Health, Training, Mastery, Recruitment, Advice, or Skill Wiki; the bottom dock stays reachable.'],
        ['养成计算顶部的「目标 / 库存 / 汇总」可直接跳转并高亮当前区域；专精选人弹窗会在底部显示当前已选干员姓名，确认后生效。', '養成計算頂部的「目標 / 庫存 / 彙總」可直接跳轉並高亮目前區域；專精選人彈窗會在底部顯示目前己選幹員姓名，確認後生效。', 'Jump between Targets, Stock, and Results in Training Planner; Mastery shows your selected operator in the footer before confirming.'],
        ['公招计算选好标签后点「查看组合」直达结果、点「调整标签」回到顶部；技能 Wiki 竖屏下搜索与「筛选」吸顶固定，按返回先收起筛选并保留条件。', '公招計算選好標籤後點「查看組合」直達結果、點「調整標籤」回到頂部；技能 Wiki 直立螢幕下搜尋與「篩選」吸頂固定，按返回先收合篩選並保留條件。', 'In Recruitment, jump straight to Results or back to Edit tags; Skill Wiki pins search and keeps selected filters when collapsing.']
      ],
      tip: ['在工具页按系统返回键会先收起已展开的筛选条件或提示条，再回到上一级页面。', '在工具頁按系統返回鍵會先收合已展開的篩選條件或提示條，再回到上一級頁面。', 'Android Back collapses open filters or sync banners first before leaving a tool page.'],
      action: {href: '/skill-query', label: ['打开技能 Wiki', '開啟技能 Wiki', 'Open Skill Wiki']},
      related: ['gacha-analysis', 'skland-sync', 'first-schedule']
    },
    {
      id: 'gacha-analysis', group: 'tools',
      title: ['抽卡记录、背包与独立库存', '抽卡記錄、背包與獨立庫存', 'Headhunting pulls & inventory'],
      summary: ['双列卡池统计、底栏操作菜单与分类材料估算在手机端统一适配。', '雙列卡池統計、底欄操作選單與分類材料估算在手機端統一適配。', 'Browse dual-column gacha banners, import pulls, and estimate material inventory.'],
      keywords: '抽卡 卡池 垫抽 背包 库存 材料 模组 估算 筛选',
      steps: [
        ['在「我的 → 森空岛 → 抽卡」可按两列查看各卡池与垫抽进度；点击底栏中间「操作」可导入、导出或管理记录，按返回逐层收起弹窗与菜单。', '在「我的 → 森空島 → 抽卡」可按兩列查看各卡池與墊抽進度；點擊底欄中間「操作」可匯入、匯出或管理記錄，按返回逐層收合彈窗與選單。', 'View pull counts in 2 columns under Me → Pulls; tap Actions in the bottom bar to import or export records.'],
        ['森空岛「背包」与侧栏「库存」共用搜索、清空按钮及「资源 / 材料 / 模组等 / 其他」四类切换，并可打开资源估算。', '森空島「背包」與側欄「庫存」共用搜尋、清空按鈕及「資源 / 材料 / 模組等 / 其他」四類切換，並可打開資源估算。', 'Backpack and standalone Inventory share category tabs (Funds, Items, Upgrades, Other), search clear, and resource estimates.'],
        ['手填材料数量由网站按账号和角色保存在本机浏览器存储中，筛选时顶部会显示当前可见条目数。', '手填材料數量由網站依帳號和角色儲存在本機瀏覽器儲存中，篩選時頂部會顯示目前可見條目數。', 'Manual material counts save locally per account/character; filtered views display the matching item count at the top.']
      ],
      tip: ['从「我的」进入的森空岛或抽卡子页面，按返回会先退回「我的」抽屉并恢复你原来的浏览位置。', '從「我的」進入的森空島或抽卡子頁面，按返回會先退回「我的」並恢復你原來的瀏覽位置。', 'Returning from Skland or Pulls pages restores your previous scroll position inside the Me tab.'],
      action: {href: '/gacha', label: ['查看抽卡记录', '查看抽卡記錄', 'Open Pulls']},
      related: ['skland-sync', 'tools', 'account-settings']
    },
    {
      id: 'faq-box', group: 'faq',
      title: ['常见排班与森空岛同步问题排查', '常見排班與森空島同步問題排查', 'Troubleshooting schedule & sync issues'],
      summary: ['快速定位「导入后结果没变」「出现未拥有干员」「直接进了第 2 步」与同步失败。', '快速定位「匯入後結果沒變」「出現未擁有幹員」「直接進了第 2 步」與同步失敗。', 'Fix stale results, unowned operators, step-2 wizard jumps, and Skland sync errors.'],
      keywords: 'faq 问题 未拥有 没变 没生效 第2步 同步 失败 限流 繁忙 报错',
      steps: [
        ['导入新 Box 后结果没变化：导入或修改设置不会自动覆盖旧结果，必须在配置向导完成最后一步并重新点击「生成排班」。', '匯入新 Box 後結果沒變化：匯入或修改設定不會自動覆蓋舊結果，必須在配置精靈完成最後一步並重新點擊「產生排班」。', 'Results unchanged after import: finish the setup wizard and tap Generate again to recalculate.'],
        ['配置直接从第 2 步开始或出现未拥有干员：若之前已保存过 Box，向导默认跳过第 1 步；点向导顶部的「1. 干员数据」即可切换回你的 Box（注意核对不是「全部干员」）。', '配置直接從第 2 步開始或出現未擁有幹員：若之前已儲存過 Box，精靈預設跳過第 1 步；點精靈頂部的「1. 幹員資料」即可切換回你的 Box。', 'Setup starts at Step 2 or shows unowned operators: tap Step 1 "Operators" at the top of the wizard and verify your active Box.'],
        ['森空岛同步失败或提示繁忙：检查网页账号是否仍处于登录态、角色服务器是否选对；遇到限流提示时请等待片刻再试，不要连续高频提交。', '森空島同步失敗或提示繁忙：檢查網站帳號是否仍處於登入態、角色伺服器是否選對；遇到限流提示時請稍候再試，不要連續高頻提交。', 'Sync failures or busy solver: verify website login and server selection; pause briefly if rate-limited instead of retrying rapidly.']
      ],
      tip: ['如果在「练卡建议」遇到练度同步失败提示，可点击提示右上角关闭按钮或按返回键关闭，再从页面顶部重试。', '如果在「練卡建議」遇到練度同步失敗提示，可點擊提示右上角關閉按鈕或按返回鍵關閉，再從頁面頂部重試。', 'Dismiss training sync error banners via the close button or Android Back, then retry from the top of the page.'],
      action: {href: '/', label: ['打开排班工作台', '開啟排班工作台', 'Open Workbench']},
      related: ['first-import', 'skland-sync', 'account-settings']
    },
    {
      id: 'account-settings', group: 'faq',
      title: ['账号登录、外观主题、离线图标与统计', '帳號登入、外觀主題、離線圖示與統計', 'Account, theme, offline icons & stats'],
      summary: ['了解应用内登录会话、夜间模式、离线图标包、热更新校验与使用统计权限。', '了解應用內登入會話、夜間模式、離線圖示包、熱更新校驗與使用統計權限。', 'Manage sessions, dark mode, offline icons, signed updates, and usage stats.'],
      keywords: '账号 登录 设置 夜间 模式 图标 预加载 离线 更新 检查 统计 隐私 清除',
      steps: [
        ['网站登录会话独立保存在应用 WebView 中，与手机浏览器互不影响；在「我的」可查看昵称、隐藏/显示邮箱、复制账号 ID 或点「登录」打开登录框。', '網站登入會話獨立儲存在應用 WebView 中，與手機瀏覽器互不影響；在「我的」可查看暱稱、隱藏/顯示信箱、複製帳號 ID 或點「登入」。', 'App sessions stay isolated from external browsers. Use Me to view or copy your Account ID or sign in.'],
        ['在「我的 → 常用功能」可一键切换夜间模式、开启「离线图标包」（经首次同意后从本地秒读常用图标）或「图标预加载」减少滚动卡顿，也可直达「排班与导出」设置。', '在「我的 → 常用功能」可一鍵切換夜間模式、開啟「離線圖示包」（經首次同意後從本機秒讀常用圖示）或「圖示預載入」減少捲動卡頓，也可直達「排班與匯出」設定。', 'Under Me → Shortcuts, toggle Dark mode, the opt-in Offline icon pack, or dynamic Icon preloading, or jump directly to Schedule & export settings.'],
        ['「检查更新」自动在启动与回前台时按 12 小时周期检查，界面包经 APK 同源证书验签且试跑成功后才保存，失败会自动回退；「使用统计」仅在原生弹窗同意后才会发送随机 UUID 与版本。', '「檢查更新」自動在啟動與回前景時按 12 小時週期檢查，介面包經 APK 同源證書驗簽且試跑成功後才儲存，失敗會自動回退；「使用統計」僅在原生彈窗同意後才會發送隨機 UUID 與版本。', 'Signed UI bundles validate via the APK certificate before committing; optional usage telemetry stays off unless explicitly confirmed.']
      ],
      tip: ['在「我的 → 账号与设置」里点击整行即可切换开关或展开选项，分组右侧点「说明」可折叠详细解释。', '在「我的 → 帳號與設定」裡點擊整行即可切換開關或展開選項，分組右側點「說明」可收合詳細解釋。', 'In Settings, tap anywhere on a preference row to toggle it, and tap Details on a group header to read descriptions.'],
      action: {href: '/settings', label: ['前往账号与设置', '前往帳號與設定', 'Open Settings']},
      related: ['faq-box', 'maa-import', 'first-import']
    }
  ];
  const DOC_ISSUES = [
    {
      id: 'unexpected-operators',
      label: ['出现未拥有干员 / 找不到我的 Box', '出現未擁有幹員 / 找不到我的 Box', 'Unowned operators in results'],
      cause: ['当前排班仍在使用默认「全部干员」或上次保留的 Box，尚未切换为你的导入数据。', '目前排班仍在使用預設「全部幹員」或上次保留的 Box，尚未切換為你的匯入資料。', 'The solver is still using "All operators" or an older Box instead of your imported roster.'],
      steps: [
        ['点排班页顶部「配置 Box 与布局」，点击顶部步骤条的「1. 干员数据」。', '點排班頁頂部「配置 Box 與佈局」，點擊頂部步驟條的「1. 幹員資料」。', 'Open Box & Layout and tap Step 1 "Operators" at the top of the wizard.'],
        ['选用「森空岛同步」「MAA 导入」或「手动选择 Box（选好点“使用这份 Box”）」，确认后重新生成。', '選用「森空島同步」「MAA 匯入」或「手動選擇 Box（選好點「使用這份 Box」）」，確認後重新產生。', 'Choose Skland, MAA, or Manual ("Use this Box"), finish the steps, and solve again.']
      ],
      action: {href: '/', label: ['去配置 Box', '去配置 Box', 'Open Box setup']},
      guide: 'first-import'
    },
    {
      id: 'box-not-applied',
      label: ['导入或改完设置，结果没变化', '匯入或改完設定，結果沒變化', 'Results unchanged after import'],
      cause: ['导入干员或修改布局/设置不会自动覆盖屏幕上已算好的旧方案。', '匯入幹員或修改佈局/設定不會自動覆蓋螢幕上已算好的舊方案。', 'Importing operators or editing settings does not automatically recalculate the existing schedule.'],
      steps: [
        ['确认「配置 Box 与布局」已走到最后一步并点底部的应用/完成按钮。', '確認「配置 Box 與佈局」已走到最後一步並點底部的套用/完成按鈕。', 'Finish all steps in Box & Layout until the confirmation button closes the wizard.'],
        ['回到自动排班页再点一次「生成排班」即可按新数据重算。', '回到自動排班頁再點一次「產生排班」即可依新資料重算。', 'Tap Generate on Auto Schedule to recalculate with the updated roster.']
      ],
      action: {href: '/', label: ['回到自动排班', '回到自動排班', 'Open Auto Schedule']},
      guide: 'faq-box'
    },
    {
      id: 'saved-box',
      label: ['配置直接进第 2 步，找不到第 1 步', '配置直接進第 2 步，找不到第 1 步', 'Setup skips straight to Step 2'],
      cause: ['本机已保存过一份干员 Box 时，向导默认带你直接确认第 2 步布局以节省时间。', '本機已儲存過一份幹員 Box 時，精靈預設帶你直接確認第 2 步佈局以節省時間。', 'When a saved Box exists locally, the wizard jumps to Step 2 Layout to save time.'],
      steps: [
        ['在配置弹窗顶部的步骤栏直接点「1. 干员数据」即可随时退回重选或修改练度。', '在配置彈窗頂部的步驟列直接點「1. 幹員資料」即可隨時退回重選或修改練度。', 'Tap "1. Operators" in the top step bar inside the setup modal to edit your Box anytime.'],
        ['若已生成方案只想微调练度，也可点方案卡里的「调整方案 → 修改练度」。', '若已產生方案只想微調練度，也可點方案卡裡的「調整方案 → 修改練度」。', 'Or tap "Adjust plan → Edit levels" directly on an existing schedule card.']
      ],
      action: {href: '/', label: ['打开配置向导', '開啟配置精靈', 'Open Setup']},
      guide: 'first-import'
    },
    {
      id: 'skland-sync',
      label: ['森空岛同步报错 / 角色数据没更新', '森空島同步報錯 / 角色資料沒更新', 'Skland sync fails or stays stale'],
      cause: ['可能是网站账号登录过期、森空岛角色未选中/授权失效，或触发了短期请求限流。', '可能是網站帳號登入過期、森空島角色未選中/授權失效，或觸發了短期請求限流。', 'Your website session or Skland authorization may have expired, or requests were rate-limited.'],
      steps: [
        ['进入「我的 → 森空岛概览」，点角色卡右侧「管理」确认角色与授权状态，必要时重新绑定或切换官服/B服角色。', '進入「我的 → 森空島概覽」，點角色卡右側「管理」確認角色與授權狀態，必要時重新綁定或切換角色。', 'Open Me → Skland Overview, tap Manage to check your active character, or re-authorize.'],
        ['在「练卡建议」见到同步失败条时，可先点右上角关闭或按返回键，等几秒再于页顶重试。', '在「練卡建議」見到同步失敗條時，可先點右上角關閉或按返回鍵，等幾秒再於頁頂重試。', 'Dismiss sync error banners and wait briefly before retrying instead of tapping repeatedly.']
      ],
      action: {href: '/skland', label: ['前往森空岛', '前往森空島', 'Open Skland']},
      guide: 'skland-sync'
    },
    {
      id: 'busy',
      label: ['提示请求繁忙 / 限流 / 计算失败', '提示請求繁忙 / 限流 / 計算失敗', 'Busy solver or failed calculation'],
      cause: ['排班求解服务繁忙、并发受限，或部分房间出现低心情兜底干员属正常限流与保底机制。', '排班求解服務繁忙、併發受限，或部分房間出現低心情兜底幹員屬正常限流與保底機制。', 'The solver may be temporarily busy or rate-limited; filler operators keep rooms running.'],
      steps: [
        ['等待 5～10 秒后重新提交一次求解，避免连续高频点击触发限流。', '等待 5～10 秒後重新送出一次求解，避免連續高頻點擊觸發限流。', 'Wait 5–10 seconds and submit once more without rapid repeated clicks.'],
        ['若是网络打不开或超时，检查网络后点错误页「重新连接」，或暂时切至「手动排班」继续调整。', '若是網路打不開或逾時，檢查網路後點錯誤頁「重新連線」，或暫時切至「手動排班」繼續調整。', 'If offline or timed out, tap Retry or switch to Manual Schedule while offline edits stay local.']
      ],
      action: {href: '/manual', label: ['前往手动排班', '前往手動排班', 'Open Manual']},
      guide: 'shifts'
    },
    {
      id: 'import-export',
      label: ['导入 MAA 报错 / 导出或更新异常', '匯入 MAA 報錯 / 匯出或更新異常', 'MAA file import, export, or update issue'],
      cause: ['文件格式不匹配、导出超过 8 MiB 单文件上限，或界面热更新校验失败自动触发了安全回退。', '檔案格式不符、匯出超過 8 MiB 單檔上限，或介面熱更新校驗失敗自動觸發了安全還原。', 'Unsupported file format, 8 MiB export cap, or failed UI update automatically rolled back.'],
      steps: [
        ['手动排班点「更多工具 → 导入排班文件」若提示选错格式，重选对应的 MAA JSON 或 Mower 文件即可；多周期导出需逐份确认保存。', '手動排班點「更多工具 → 匯入排班檔案」若提示格式錯誤，重選對應的 MAA JSON 或 Mower 檔案即可；多週期匯出需逐份確認儲存。', 'In Manual → More tools → Import, pick a valid MAA JSON or Mower file; confirm multi-cycle saves one by one.'],
        ['若遇到热更新回退提示，原有内置界面会自动保留，也可到「我的 → 检查更新」或 GitHub Releases 覆盖安装新版 APK。', '若遇到熱更新還原提示，原有內建介面會自動保留，也可到「我的 → 檢查更新」或 GitHub Releases 覆蓋安裝新版 APK。', 'Failed UI updates roll back automatically; open Me → Check for updates or install the latest APK.']
      ],
      action: {href: '/manual', label: ['打开手动排班', '開啟手動排班', 'Open Manual']},
      guide: 'maa-import'
    }
  ];
  const DOC_SLUG_MAP = {
    'first-import': 'first-import', 'skland-sync': 'skland-sync', 'maa-import': 'maa-import',
    'export-maa': 'maa-import', 'video-tutorials': 'first-import', 'first-schedule': 'first-schedule',
    'manual-schedule': 'manual-schedule', shifts: 'shifts', drones: 'shifts', fiammetta: 'shifts',
    dormitories: 'manual-schedule', operators: 'first-import', 'account-health': 'tools',
    'training-plan': 'tools', 'gacha-analysis': 'gacha-analysis', assistant: 'tools',
    'faq-filler': 'shifts', 'account-login': 'account-settings', 'account-data': 'account-settings',
    credits: 'account-settings', tools: 'tools', 'account-settings': 'account-settings',
    'faq-box': 'faq-box'
  };
  const DOC_ISSUE_MAP = {
    faq: 'unexpected-operators', 'faq-box': 'unexpected-operators',
    'unexpected-operators': 'unexpected-operators',
    'faq-box-not-applied': 'box-not-applied', 'box-not-applied': 'box-not-applied',
    'faq-saved-box': 'saved-box', 'saved-box': 'saved-box',
    'faq-sync': 'skland-sync', 'skland-sync': 'skland-sync',
    'faq-busy': 'busy', busy: 'busy', 'import-export': 'import-export'
  };
  let docsRendered = false, docsLocale = -1, docsSlug = '', docsQuery = '', docsHistory = [];
  let docsIssue = '', docsIssueUserPicked = false;
  const docsOpenGroups = new Set();
  function initDocsFromLocation() {
    const rawSlug = location.pathname.split('/')[2] || '';
    const issueParam = new URLSearchParams(location.search).get('issue') || '';
    const mappedIssue = DOC_ISSUE_MAP[issueParam] || (!issueParam && DOC_ISSUE_MAP[rawSlug]) || '';
    docsOpenGroups.clear();
    docsHistory = [];
    docsQuery = '';
    docsIssueUserPicked = false;
    if (mappedIssue && (rawSlug === 'faq' || rawSlug === 'faq-box-not-applied' || rawSlug === 'faq-saved-box' || rawSlug === 'faq-sync' || rawSlug === 'faq-busy' || issueParam)) {
      docsSlug = '';
      docsIssue = mappedIssue;
    } else {
      docsSlug = rawSlug ? (DOC_SLUG_MAP[rawSlug] || 'first-import') : '';
      docsIssue = '';
    }
  }
  function setDocsUrl(slug, issue) {
    try {
      const nextUrl = slug ? '/docs/' + slug : issue ? '/docs/faq?issue=' + encodeURIComponent(issue) : '/docs';
      history.replaceState(history.state, '', nextUrl);
    } catch {}
  }
  function openDoc(slug, recordHistory = true) {
    if (recordHistory && slug !== docsSlug) docsHistory.push(docsSlug);
    if (!slug) docsHistory = [];
    docsSlug = slug;
    setDocsUrl(slug, slug ? '' : docsIssue);
    renderDocs(true);
    docsView.scrollTop = 0;
    docsTitle.focus({preventScroll: true});
  }
  function docsBack() {
    if (docsHistory.length) {
      docsSlug = docsHistory.pop();
      setDocsUrl(docsSlug, docsSlug ? '' : docsIssue);
      renderDocs(true);
      docsView.scrollTop = 0;
      return true;
    }
    if (!docsSlug && docsQuery) {
      docsQuery = '';
      renderDocs(true);
      return true;
    }
    if (!docsSlug && docsIssue && docsIssueUserPicked) {
      docsIssue = '';
      docsIssueUserPicked = false;
      setDocsUrl('', '');
      renderDocs(true);
      return true;
    }
    return false;
  }
  docsHomeBtn.onclick = () => {
    docsIssue = '';
    docsIssueUserPicked = false;
    openDoc('', false);
  };
  function renderDocs(force) {
    if (!force && docsRendered && docsLocale === lang()) return;
    const L = lang();
    docsLocale = L;
    docsRendered = true;
    const article = docsSlug && DOC_ARTICLES.find(item => item.id === docsSlug);
    docsTitle.textContent = article ? article.title[L] : t('使用指南', '使用指南', 'User Guide');
    docsHomeBtn.hidden = !article;
    docsHomeBtn.textContent = t('全部', '全部', 'All');
    docsHomeBtn.ariaLabel = t('返回使用指南目录', '返回使用指南目錄', 'All user guides');
    docsBody.replaceChildren();

    if (article) {
      const grp = DOC_GROUPS.find(g => g.id === article.group);
      const wrap = document.createElement('article');
      wrap.className = 'rm-doc-article';
      const head = document.createElement('header');
      head.className = 'rm-doc-head';
      head.innerHTML = '<small></small><h2></h2><p></p>';
      find('small', head).textContent = grp ? grp.title[L] : '';
      find('h2', head).textContent = article.title[L];
      find('p', head).textContent = article.summary[L];
      wrap.append(head);

      const list = document.createElement('ol');
      list.className = 'rm-doc-steps';
      article.steps.forEach((step, idx) => {
        const li = document.createElement('li');
        li.innerHTML = '<span>' + (idx + 1) + '</span><p></p>';
        find('p', li).textContent = step[L];
        list.append(li);
      });
      wrap.append(list);

      if (article.tip) {
        const tip = document.createElement('div');
        tip.className = 'rm-doc-tip';
        tip.innerHTML = icon('about') + '<div><strong></strong><p></p></div>';
        find('strong', tip).textContent = t('手机端提示', '手機端提示', 'Mobile tip');
        find('p', tip).textContent = article.tip[L];
        wrap.append(tip);
      }

      if (article.action) {
        const cta = document.createElement('a');
        cta.className = 'rm-doc-cta';
        cta.href = article.action.href;
        cta.textContent = article.action.label[L];
        cta.insertAdjacentHTML('beforeend', icon('arrow'));
        wrap.append(cta);
      }

      const rel = (article.related || []).map(id => DOC_ARTICLES.find(a => a.id === id)).filter(Boolean);
      if (rel.length) {
        const relSec = document.createElement('section');
        relSec.className = 'rm-doc-rel';
        const rh = document.createElement('h3');
        rh.textContent = t('相关指南', '相關指南', 'Related guides');
        const rbox = document.createElement('div');
        rbox.className = 'rm-doc-list';
        for (const item of rel) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'rm-doc-item';
          btn.innerHTML = '<span><strong></strong><small></small></span>' + icon('chevron');
          find('strong', btn).textContent = item.title[L];
          find('small', btn).textContent = item.summary[L];
          btn.onclick = () => openDoc(item.id);
          rbox.append(btn);
        }
        relSec.append(rh, rbox);
        wrap.append(relSec);
      }

      const idx = DOC_ARTICLES.indexOf(article);
      const prev = DOC_ARTICLES[idx - 1], next = DOC_ARTICLES[idx + 1];
      if (prev || next) {
        const pager = document.createElement('nav');
        pager.className = 'rm-doc-pager';
        const makeNav = (item, isNext) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.innerHTML = '<small></small><strong></strong>';
          find('small', b).textContent = isNext ? t('下一篇', '下一篇', 'Next') : t('上一篇', '上一篇', 'Previous');
          find('strong', b).textContent = item.title[L];
          b.onclick = () => openDoc(item.id);
          return b;
        };
        pager.append(prev ? makeNav(prev, false) : document.createElement('span'));
        pager.append(next ? makeNav(next, true) : document.createElement('span'));
        wrap.append(pager);
      }
      docsBody.append(wrap);
      return;
    }

    const searchRow = document.createElement('div');
    searchRow.className = 'rm-doc-search';
    searchRow.innerHTML = icon('search') + '<input type="search" enterkeyhint="search"><button type="button" hidden>' + icon('close') + '</button>';
    const searchInput = find('input', searchRow);
    const searchClear = find('button', searchRow);
    searchInput.placeholder = t('搜索指南或症状（如 森空岛 / 未拥有 / 作业图）', '搜尋指南或症狀（如 森空島 / 未擁有 / 作業圖）', 'Search guides or issues (Skland, MAA, Box…)');
    searchInput.ariaLabel = t('搜索使用指南', '搜尋使用指南', 'Search user guides');
    searchClear.ariaLabel = t('清空搜索', '清空搜尋', 'Clear search');
    searchInput.value = docsQuery;
    searchClear.hidden = !docsQuery;
    const listHost = document.createElement('div');
    listHost.className = 'rm-doc-groups';
    const renderIndex = () => {
      listHost.replaceChildren();
      const q = docsQuery.trim().toLocaleLowerCase();
      const terms = q ? q.split(/\s+/).filter(Boolean) : [];
      searchClear.hidden = !q;

      if (!q) {
        const hero = document.createElement('button');
        hero.type = 'button';
        hero.className = 'rm-doc-hero';
        hero.innerHTML = '<div><small></small><strong></strong></div>' + icon('arrow');
        find('small', hero).textContent = t('新手引导', '新手引導', 'Quick Start');
        find('strong', hero).textContent = t('3 步完成干员导入与首次排班', '3 步完成幹員匯入與首次排班', 'Set up operators & solve in 3 steps');
        hero.onclick = () => openDoc('first-import');
        listHost.append(hero);
      }

      const matchedIssues = DOC_ISSUES.filter(issue => {
        if (!terms.length) return true;
        const hay = (issue.label[L] + ' ' + issue.cause[L] + ' ' + issue.steps.map(s => s[L]).join(' ')).toLocaleLowerCase();
        return terms.every(term => hay.includes(term));
      });
      if (matchedIssues.length) {
        const diag = document.createElement('section');
        diag.className = 'rm-doc-diag';
        diag.setAttribute('aria-labelledby', 'rm-doc-diag-title');
        const dh = document.createElement('h2');
        dh.id = 'rm-doc-diag-title';
        dh.textContent = t('遇到问题？点选症状自查', '遇到問題？點選症狀自查', 'Troubleshoot by symptom');
        const pills = document.createElement('div');
        pills.className = 'rm-doc-issues';
        const activeIssue = matchedIssues.find(x => x.id === docsIssue) || (terms.length && matchedIssues.length === 1 ? matchedIssues[0] : null);
        for (const issue of matchedIssues) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'rm-doc-issue-btn';
          const pressed = activeIssue?.id === issue.id;
          b.setAttribute('aria-pressed', String(pressed));
          b.textContent = issue.label[L];
          b.onclick = () => {
            docsIssue = docsIssue === issue.id ? '' : issue.id;
            docsIssueUserPicked = !!docsIssue;
            setDocsUrl('', docsIssue);
            renderIndex();
          };
          pills.append(b);
        }
        diag.append(dh, pills);
        if (activeIssue) {
          const sol = document.createElement('div');
          sol.className = 'rm-doc-solution';
          sol.setAttribute('role', 'region');
          sol.innerHTML = '<p class="rm-doc-cause"></p><ol class="rm-doc-steps"></ol><div class="rm-doc-sol-actions"></div>';
          find('.rm-doc-cause', sol).textContent = activeIssue.cause[L];
          const ol = find('ol', sol);
          activeIssue.steps.forEach((step, idx) => {
            const li = document.createElement('li');
            li.innerHTML = '<span>' + (idx + 1) + '</span><p></p>';
            find('p', li).textContent = step[L];
            ol.append(li);
          });
          const actions = find('.rm-doc-sol-actions', sol);
          if (activeIssue.action) {
            const go = document.createElement('a');
            go.className = 'rm-doc-cta';
            go.href = activeIssue.action.href;
            go.textContent = activeIssue.action.label[L];
            go.insertAdjacentHTML('beforeend', icon('arrow'));
            actions.append(go);
          }
          if (activeIssue.guide) {
            const more = document.createElement('button');
            more.type = 'button';
            more.className = 'rm-doc-more';
            more.textContent = t('查看完整指南', '查看完整指南', 'Read full guide');
            more.onclick = () => openDoc(activeIssue.guide);
            actions.append(more);
          }
          diag.append(sol);
        }
        listHost.append(diag);
      }

      let total = matchedIssues.length;
      const catalogHead = document.createElement('h2');
      catalogHead.className = 'rm-doc-cat-title';
      catalogHead.textContent = t('按功能分类查阅', '依功能分類查閱', 'Browse by topic');
      const catalog = document.createElement('div');
      catalog.className = 'rm-doc-catalog';
      let matchedGroups = 0;
      for (const grp of DOC_GROUPS) {
        const items = DOC_ARTICLES.filter(a => {
          if (a.group !== grp.id) return false;
          if (!terms.length) return true;
          const hay = (a.title[L] + ' ' + a.summary[L] + ' ' + a.keywords + ' ' + a.steps.map(s => s[L]).join(' ')).toLocaleLowerCase();
          return terms.every(term => hay.includes(term));
        });
        if (!items.length) continue;
        matchedGroups++;
        total += items.length;
        const expanded = terms.length > 0 || docsOpenGroups.has(grp.id);
        const sec = document.createElement('section');
        sec.className = 'rm-doc-acc';
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'rm-doc-acc-head';
        trigger.setAttribute('aria-expanded', String(expanded));
        const panelId = 'rm-doc-panel-' + grp.id;
        trigger.setAttribute('aria-controls', panelId);
        trigger.innerHTML = '<strong></strong><small></small>' + icon('chevron');
        find('strong', trigger).textContent = grp.title[L];
        find('small', trigger).textContent = String(items.length);
        const cardList = document.createElement('div');
        cardList.id = panelId;
        cardList.className = 'rm-doc-list';
        cardList.hidden = !expanded;
        trigger.onclick = () => {
          const open = trigger.getAttribute('aria-expanded') !== 'true';
          if (open) docsOpenGroups.add(grp.id);
          else docsOpenGroups.delete(grp.id);
          trigger.setAttribute('aria-expanded', String(open));
          cardList.hidden = !open;
        };
        for (const item of items) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'rm-doc-item';
          btn.innerHTML = '<span><strong></strong><small></small></span>' + icon('chevron');
          find('strong', btn).textContent = item.title[L];
          find('small', btn).textContent = item.summary[L];
          btn.onclick = () => openDoc(item.id);
          cardList.append(btn);
        }
        sec.append(trigger, cardList);
        catalog.append(sec);
      }
      if (matchedGroups) listHost.append(catalogHead, catalog);
      if (!total) {
        const empty = document.createElement('p');
        empty.className = 'rm-doc-empty';
        empty.setAttribute('role', 'status');
        empty.textContent = t('没有找到匹配的指南，试试搜「森空岛」「MAA」「宿舍」或「更新」。', '沒有找到符合的指南，試試搜「森空島」「MAA」「宿舍」或「更新」。', 'No matching guides. Try "Skland", "MAA", "dorm", or "update".');
        listHost.append(empty);
      }
      const foot = document.createElement('footer');
      foot.className = 'rm-doc-foot';
      for (const [href, cn, tw, en] of [
        ['/about', '关于我们', '關於我們', 'About'],
        ['/privacy', '隐私政策', '隱私權政策', 'Privacy'],
        ['/terms', '服务条款', '服務條款', 'Terms']
      ]) {
        const a = document.createElement('a');
        a.href = href;
        a.textContent = [cn, tw, en][L];
        foot.append(a);
      }
      listHost.append(foot);
    };
    searchInput.addEventListener('input', () => {
      docsQuery = searchInput.value;
      renderIndex();
    });
    searchClear.onclick = () => {
      docsQuery = '';
      searchInput.value = '';
      renderIndex();
      searchInput.focus({preventScroll: true});
    };
    renderIndex();
    docsBody.append(searchRow, listHost);
  }

  // Sign-in, recovery and registration share the site's live dialog. Only
  // add the masthead. All fields, actions and focus handling stay with it.
  function brandAccountDialog() {
    const dialog = find('[data-website-account-dialog]');
    if (!dialog || find('.rm-auth-brand', dialog)) return;
    const brand = document.createElement('div');
    brand.className = 'rm-auth-brand';
    brand.setAttribute('aria-hidden','true');
    brand.innerHTML = '<b>RIIC</b><strong>' + t('可露希尔','可露希爾','RIIC') +
      '<span>' + t('基建终端','基建終端','Terminal') + '</span></strong><i></i>';
    dialog.prepend(brand);
  }

  // Use the live, translated about article. Keep project URLs, descriptions,
  // acknowledgements and filing links under the website's control.
  function renderAbout() {
    const article = find('#about-content > article');
    const intro = article && find('header', article);
    if (!intro || find('#rm-brand', intro)) return;
    const brand = document.createElement('div');
    brand.id = 'rm-brand';
    brand.className = 'rm-id';
    brand.innerHTML = '<div class="rm-stripe" aria-hidden="true"></div>' +
      '<img src="/icon.png" width="64" height="64" alt="">' +
      '<div><div class="rm-line"><span>RIIC</span><small></small></div><strong></strong></div>';
    find('small', brand).textContent = 'Android' + (appVersion ? ' · v' + appVersion : '');
    if (uiVersion && uiVersion !== appVersion) {
      find('small', brand).textContent += ' · ' + t('界面','介面','UI') + ' v' + uiVersion;
    }
    find('strong', brand).textContent = t('可露希尔基建终端','可露希爾基建終端','Closure Infrastructure Terminal');
    intro.prepend(brand);
    const quick = document.createElement('nav');
    quick.id = 'rm-quick';
    for (const [path, symbol, text] of [
      ['/docs', 'guide', t('使用指南', '使用指南', 'User guide')],
      ['/changelog', 'history', t('更新日志', '更新日誌', 'Changelog')]
    ]) {
      const link = document.createElement('a');
      link.href = path;
      link.innerHTML = icon(symbol);
      link.append(text);
      quick.append(link);
    }
    intro.append(quick);
    const links = find('#contribution-title + div', article);
    if (links) {
      const mobile = document.createElement('a');
      mobile.id = 'rm-repository';
      mobile.href = 'https://github.com/LanceKrager233/RIIC-Mobile';
      mobile.rel = 'noopener noreferrer';
      mobile.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">' +
        '<rect x="5.5" y="2" width="13" height="20" rx="3"/><path d="M10 18h4"/></svg>' +
        '<span><span><strong>RIIC-Mobile</strong>' + icon('arrow') + '</span><span></span></span>';
      find('span > span:last-child', mobile).textContent =
        t('安卓客户端源码与版本记录','Android 用戶端原始碼與版本記錄','Android source and version history');
      links.prepend(mobile);
    }
    for (const id of ['source-title', 'support-title']) {
      const heading = find('#' + id, article);
      const list = heading?.nextElementSibling;
      if (!list || find('button', heading)) continue;
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.innerHTML = icon('chevron');
      toggle.ariaLabel = heading.textContent.trim();
      heading.setAttribute('aria-label', toggle.ariaLabel);
      if (!list.id) list.id = 'rm-' + id + '-list';
      toggle.setAttribute('aria-controls', list.id);
      toggle.setAttribute('aria-expanded', 'false');
      toggle.onclick = () => toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
      heading.append(toggle);
    }
  }

  // Data stays in this document. Profile values are never interpolated into HTML.
  function accountColor(id) {
    let h = 0x811c9dc5;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
    return ['#1A73F2', '#FF3B30', '#F75001', '#34C759'][(h >>> 0) % 4];
  }
  function card(label, name, account) {
    info.innerHTML = '<div class="rm-id"><div class="rm-stripe" aria-hidden="true"></div>' +
      '<div class="rm-line"><span>RIIC</span><small></small></div>' +
      '<div class="rm-identity"><span class="rm-avatar"></span><h2></h2></div></div>';
    find('small', info).textContent = label;
    find('h2', info).textContent = name;
    const avatar = find('.rm-avatar', info);
    avatar.setAttribute('aria-hidden','true');
    if (account) {
      avatar.style.setProperty('--orb', accountColor(account.id));
      avatar.textContent = Array.from(name.trim())[0]?.toUpperCase() || '·';
    } else avatar.innerHTML = '<img alt="" width="74" height="74" src="/icon.png">';
  }
  function action(label, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rm-action';
    button.textContent = label;
    button.insertAdjacentHTML('beforeend', icon('arrow'));
    button.onclick = () => onClick(button);
    find('.rm-identity', info).append(button);
  }
  function signedOut() {
    card(t('网站账号', '網站帳號', 'Website account'), t('未登录', '未登入', 'Signed out'));
    action(t('登录', '登入', 'Sign in'), button => {
      window.dispatchEvent(new CustomEvent('riic:account-sign-in', {detail: {trigger: button}}));
    });
  }
  function showUser(user) {
    const name = user.name.trim();
    card(t('网站账号', '網站帳號', 'Website account'), name && name !== user.email ? name : t('博士','博士','Doctor'), user);
    const list = document.createElement('dl');
    info.append(list);
    function field(label, value) {
      const row = document.createElement('div');
      row.innerHTML = '<div><dt></dt><dd></dd></div><button type="button"></button>';
      find('dt', row).textContent = label;
      find('dd', row).textContent = value;
      list.append(row);
      return [find('dd', row), find('button', row)];
    }
    const at = user.email.lastIndexOf('@');
    const masked = at > 0 ? (at > 1 ? user.email[0] : '') + '••••' + user.email.slice(at) : '••••';
    const [email, eye] = field(t('邮箱', '電子郵件', 'Email'), masked);
    let visible = false;
    function toggle(show) {
      visible = show;
      email.textContent = visible ? user.email : masked;
      eye.innerHTML = icon(visible ? 'hide' : 'eye');
      eye.ariaLabel = visible ? t('隐藏邮箱', '隱藏電子郵件', 'Hide email') : t('显示邮箱', '顯示電子郵件', 'Show email');
    }
    toggle(false);
    eye.onclick = () => toggle(!visible);
    const [id, copy] = field(t('账号 ID', '帳號 ID', 'Account ID'), user.id);
    const feedback = document.createElement('p');
    feedback.setAttribute('role', 'status');
    info.append(feedback);
    copy.innerHTML = icon('copy');
    copy.ariaLabel = t('复制账号 ID', '複製帳號 ID', 'Copy account ID');
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(id.textContent);
        feedback.textContent = t('账号 ID 已复制', '已複製帳號 ID', 'Account ID copied');
        copy.innerHTML = icon('check');
      } catch {
        feedback.textContent = t('长按 ID 可复制', '長按 ID 可複製', 'Press and hold the ID to copy');
      }
      setTimeout(() => { feedback.textContent = ''; copy.innerHTML = icon('copy'); }, 2000);
    };
  }
  function clearInfo() {
    request?.abort();
    request = null;
    info.replaceChildren();
  }
  // Session and shortcut rows can arrive separately. Stop trying to restore
  // the prior position once the user starts scrolling or interacting.
  function restoreProfileScroll() {
    if (profile.hidden || !pendingScroll) return;
    profile.scrollTop = pendingScroll;
    if (Math.abs(profile.scrollTop - pendingScroll) < 1) pendingScroll = 0;
  }
  for (const event of ['pointerdown','wheel','keydown']) {
    profile.addEventListener(event, () => { pendingScroll = 0; }, {passive: true});
  }
  async function refresh() {
    if (!profile.hidden && !pendingScroll) pendingScroll = profile.scrollTop;
    clearInfo();
    if (profile.hidden || document.hidden) return;
    const controller = request = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    info.innerHTML = '<div class="rm-wait" role="status"></div>';
    find('.rm-wait', info).textContent = t('正在读取个人信息…','正在讀取個人資訊…','Loading profile…');
    try {
      const result = await fetch('/api/auth/get-session', {
        credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: {accept: 'application/json'}
      });
      if (!result.ok && result.status !== 401) throw new Error();
      const data = result.status === 401 ? null : await result.json();
      if (controller !== request) return;
      if (data === null) return signedOut();
      const user = data?.user;
      const expires = Date.parse(data?.session?.expiresAt);
      if (!Number.isFinite(expires) || typeof user?.id !== 'string' || !user.id ||
          typeof user.name !== 'string' || typeof user.email !== 'string') throw new Error();
      if (expires <= Date.now()) return signedOut();
      showUser(user);
    } catch {
      if (controller !== request) return;
      card(t('网站账号','網站帳號','Website account'), t('加载失败','載入失敗','Unavailable'));
      action(t('重试','重試','Retry'), refresh);
    } finally {
      clearTimeout(timer);
      if (controller === request) restoreProfileScroll();
    }
  }
  function setProfile(show, resume = false) {
    if (show === !profile.hidden) return;
    if (!show) {
      profileScroll = profile.scrollTop;
      pendingScroll = 0;
    }
    root.toggleAttribute('data-rm-profile', show);
    profile.hidden = !show;
    current(plan, !show && isSchedule(page));
    current(me, show || isMine(page));
    if (show) {
      profile.scrollTop = 0;
      pendingScroll = resume ? profileScroll : 0;
      title.focus({preventScroll: true});
      pendingSkland = profileTab = '';
      reflectPreload();
      checkSkland();
      refresh();
    } else clearInfo();
  }

  // Use the real sidebar links, including the site's guards for manual schedules.
  function finishJump() {
    if (!jump) return;
    const link = find('[data-primary-navigation-page="' + jump.page + '"]');
    if (!link) return;
    clearTimeout(jump.timer);
    jump = null;
    link.click();
    setTimeout(() => root.removeAttribute('data-rm-jump'), 240);
  }
  function navigate(target) {
    if (jump || target === page) return;
    if (!find('[data-primary-navigation-page="' + target + '"]')) {
      const trigger = originalMenu();
      if (!trigger) return;
      root.setAttribute('data-rm-jump', '');
      trigger.click();
    }
    jump = {page: target, timer: setTimeout(() => {
      jump = null;
      root.removeAttribute('data-rm-jump');
    }, 900)};
    finishJump();
  }
  plan.onclick = () => {
    if (publicPages.includes(page)) return home(false);
    originPage = '';
    settingsTarget = '';
    const wasProfile = !profile.hidden;
    setProfile(false);
    if (page === 'mower') navigate('calculator');
    else if (!isSchedule(page)) navigate(lastSchedule);
    else if (!wasProfile) {
      const area = pageElement();
      const scroller = area && (find('[data-overlayscrollbars-viewport]', area) || area);
      scroller?.scrollTo({top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    }
  };
  me.onclick = () => {
    if (publicPages.includes(page)) return home(true);
    if (profile.hidden) setProfile(true);
    else { pendingScroll = 0; profile.scrollTop = 0; }
  };
  menu.onclick = () => {
    const trigger = originalMenu();
    if (trigger) {
      if (matchMedia('(min-width:768px)').matches) setProfile(false);
      trigger.click();
    } else setProfile(false);
  };
  switcher.onclick = event => {
    const target = event.target.closest('button')?.dataset.mode;
    if (target) navigate(target);
  };
  // The search row can wrap or move when the keyboard opens. Measure the
  // available space only while the native details menu is open.
  function fitManualMenu() {
    const list = find('[data-manual-more-tools][open] > div');
    if (!list || !list.getClientRects().length) return;
    const bottom = innerHeight - plan.parentElement.offsetHeight - 8;
    const room = () => Math.floor(bottom - list.getBoundingClientRect().top);
    const scroller = list.closest('[data-overlayscrollbars-viewport],[data-app-scroll-area]');
    const missing = Math.min(114, list.scrollHeight + 2) - room();
    if (scroller && missing > 0) {
      // On short landscape screens move the search row out of the way, but
      // leave the button used to dismiss this menu below the sticky header.
      const top = find('[data-app-topbar]', scroller)?.getBoundingClientRect().bottom ?? 56;
      const shift = list.parentElement.getBoundingClientRect().top - top - 4;
      if (shift > 0) scroller.scrollBy({top: Math.min(shift, missing), behavior: 'instant'});
    }
    list.style.setProperty('--rm-menu-height', Math.max(60, room()) + 'px');
  }
  document.addEventListener('toggle', event => {
    if (event.target.matches?.('[data-manual-more-tools][open]')) fitManualMenu();
  }, true);
  window.addEventListener('resize', fitManualMenu);
  document.addEventListener('click', event => {
    if (page === 'manual' && !event.target.closest?.('[data-manual-more-tools]')) {
      const tools = find('[data-manual-more-tools][open]');
      if (tools) tools.open = false;
    }
    if (!profile.hidden && page !== 'settings' && event.target.closest?.('[data-sidebar-settings-trigger]')) {
      originPage = page;
    }
    // A login or unsaved-work dialog can cancel the jump. Keep My open until
    // the workbench actually changes pages, then sync() dismisses it.
    if ((page !== 'skland' && event.target.closest?.('[data-primary-navigation-page="skland"]')) ||
        (page !== 'gacha' && event.target.closest?.('[data-primary-navigation-page="gacha"]'))) {
      if (event.isTrusted) { pendingSkland = ''; profileTab = ''; }
      return;
    }
    if (!profile.hidden && event.target.closest?.('[data-primary-navigation-page], [data-onboarding-trigger]')) setProfile(false);
  }, true);

  function back() {
    if (page && !publicPages.includes(page) && find('[data-slot="combobox-content"]')) {
      const input = find('[role="combobox"][aria-expanded="true"]');
      if (input) {
        input.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));
        return true;
      }
    }
    const modal = Array.from(document.querySelectorAll(dialogs)).pop();
    if (modal) {
      const filters = find('.rm-roster-toggle[aria-expanded="true"],.rm-bulk-toggle[aria-expanded="true"]', modal);
      if (filters?.getClientRects().length) { filters.click(); return true; }
      // The site's menus render in a portal. Close only the open menu, keeping
      // the drawer and its underlying page in place for the next Back press.
      if (modal.matches(drawer)) {
        const expanded = find(':is([data-sidebar-account-trigger],[data-game-switcher])[aria-expanded="true"]', modal);
        if (expanded) { expanded.click(); return true; }
      }
      const close = find('[data-slot="dialog-close"],[data-slot="sheet-close"],[data-slot="drawer-handle"] > button', modal) ||
        (modal.matches(drawer) && find('[data-sidebar="trigger"]', modal));
      if (close && !close.disabled) close.click();
      return true;
    }
    if (!profile.hidden) { setProfile(false); return true; }
    if (find('[data-agent-floating-panel]')) { find('[data-agent-floating-trigger]')?.click(); return true; }
    const dismissSync = find('.rm-dismiss-sync');
    if (dismissSync?.getClientRects().length) { dismissSync.click(); return true; }
    if (page === 'gacha') {
      const menu = find('[data-gacha-history] [data-expanded="true"][data-html2canvas-ignore] > button[aria-expanded="true"]');
      if (menu?.getClientRects().length) { menu.click(); return true; }
    }
    if (isTool(page) || page === 'skland') {
      const disclosure = find('.rm-tool-toggle[aria-expanded="true"]');
      if (disclosure && disclosure.getClientRects().length) disclosure.click();
      else returnToApp();
      return true;
    }
    const tools = find('[data-calculator-more-tools][open],[data-manual-more-tools][open]');
    if (tools) { tools.open = false; return true; }
    if (page === 'docs' && docsBack()) return true;
    if (isMine(page)) { returnToApp(); return true; }
    // The site's Escape shortcut can also cancel a running calculation.
    // Use the existing search control to clear the filter and restore focus.
    if (matchMedia('(max-width: 767px)').matches && (page === 'calculator' || page === 'manual')) {
      const clear = page === 'manual'
        ? find('[data-manual-schedule-page] > header > div:first-child input + button')
        : find('[data-calculator-controls] label > input + button');
      if (clear?.getClientRects().length && !clear.disabled) { clear.click(); return true; }
      if (page === 'manual') {
        const zoom = find('[data-rm-poster-zoom]:not([data-rm-poster-zoom="fit"]) .rm-poster-scale button');
        if (zoom?.getClientRects().length) { zoom.click(); return true; }
        const edit = find('[data-mood-simulation] > div:first-child [role="tablist"] [role="tab"]');
        if (edit?.getClientRects().length && edit.getAttribute('aria-selected') === 'false' && !edit.disabled) {
          edit.click();
          requestAnimationFrame(() => {
            if (edit.isConnected) edit.scrollIntoView({block:'nearest', inline:'nearest'});
          });
          return true;
        }
      }
    }
    return false;
  }
  // Let the site's ResizeObserver scale only the live preview. The exported
  // poster and all interactive portraits stay in their original React tree.
  const posterSelector = '[data-poster-workbench]';
  function bindPoster(area) {
    if (page !== 'manual' || !area) return;
    const poster = find(posterSelector, area);
    if (!poster) return;
    const info = find(':scope > details', poster);
    if (info && !info.hasAttribute('data-rm-ready')) {
      info.setAttribute('data-rm-ready', '');
      if (matchMedia('(max-width: 767px)').matches) info.open = false;
    }
    const viewport = find('.poster-preview', poster)?.parentElement;
    if (!viewport || !find(':scope > .poster-preview > [data-schedule-poster]', viewport)) return;
    const title = viewport.firstElementChild;
    if (!title || title.matches('.poster-preview')) return;
    let scale = find('.rm-poster-scale', title);
    if (!scale) {
      scale = document.createElement('div');
      scale.className = 'rm-poster-scale';
      scale.setAttribute('role','group');
      scale.setAttribute('data-html2canvas-ignore','');
      viewport.dataset.rmPosterZoom = 'fit';
      for (const value of ['fit','double','actual']) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.zoom = value;
        button.setAttribute('aria-pressed', String(value === 'fit'));
        button.onclick = () => {
          viewport.dataset.rmPosterZoom = value;
          for (const item of scale.children) item.setAttribute('aria-pressed', String(item === button));
          viewport.scrollTo(0,0);
          viewport.scrollIntoView({block:'nearest', inline:'nearest'});
        };
        scale.append(button);
      }
      title.append(scale);
    }
    if (scale.lang !== root.lang || !scale.firstChild.textContent) {
      scale.lang = root.lang;
      scale.setAttribute('aria-label', t('作业图缩放', '作業圖縮放', 'Preview zoom'));
      const names = [t('全图','全圖','Fit'), '2×', t('原尺寸','原尺寸','1:1')];
      names.forEach((name, index) => { scale.children[index].textContent = name; });
    }
  }
  // Keep the original result mounted. Its buttons, drawer and drone controls
  // belong to the site, and must retain their state across folds.
  const summarySelector = 'section[data-plan-result-summary],section[data-manual-production-summary]';
  const fold = document.createElement('button');
  fold.type = 'button';
  fold.className = 'rm-summary-toggle';
  fold.setAttribute('data-html2canvas-ignore', '');
  fold.innerHTML = '<strong></strong><span class="rm-match"></span><span class="rm-fold-label"></span>' + icon('chevron');
  const summaryChanges = new MutationObserver(updateFold);
  let summary = null;
  function updateFold() {
    if (!summary) return;
    const open = summary.dataset.rmSummary === 'open';
    const name = summary.hasAttribute('data-manual-production-summary')
      ? t('产出与无人机', '產出與無人機', 'Output & drones')
      : find('[data-plan-primary-details-trigger] strong', summary)?.textContent.trim() ||
        t('基建方案', '基建方案', 'Base plan');
    const score = find('[data-shift-comparison] [role="progressbar"]', summary)?.getAttribute('aria-valuenow');
    const match = score ? t('匹配率 ', '匹配率 ', 'Match ') + score + '%' : '';
    const action = open ? t('收起', '收合', 'Collapse') : t('展开', '展開', 'Expand');
    const label = [name, !open && match, action].filter(Boolean).join(' ');
    if (fold.getAttribute('aria-label') === label) return;
    find('strong', fold).textContent = name;
    find('.rm-match', fold).textContent = match;
    find('.rm-fold-label', fold).textContent = action;
    fold.setAttribute('aria-expanded', String(open));
    fold.setAttribute('aria-label', label);
  }
  fold.onclick = () => {
    summary.dataset.rmSummary = summary.dataset.rmSummary === 'open' ? 'closed' : 'open';
    updateFold();
  };
  function bindSummary(area) {
    const next = area && (page === 'calculator' || page === 'manual') ? find(summarySelector, area) : null;
    if (next !== summary) {
      summaryChanges.disconnect();
      if (summary) delete summary.dataset.rmSummary;
      fold.remove();
      summary = next;
    }
    if (!summary) return;
    // Only enhance the known layout. Leave a redesigned site fully usable.
    const grid = find(':scope > [data-animation-revision]', summary) ||
      find(':scope > div > [data-daily-production-summary]', summary)?.parentElement;
    if (fold.parentNode !== summary && grid && find('[data-plan-primary-details-trigger]', grid)) {
      if (!grid.id) grid.id = 'rm-summary-body';
      fold.setAttribute('aria-controls', grid.id);
      summary.prepend(fold);
      summary.dataset.rmSummary = 'closed';
      summaryChanges.observe(grid, {childList:true, subtree:true, attributeFilter:['aria-valuenow']});
    }
    updateFold();
  }
  // Read the live group headings, including collapsed rooms. Never duplicate
  // the site's room list or store a separate selection across shifts.
  const roomJump = document.createElement('label');
  roomJump.className = 'rm-room-jump';
  roomJump.setAttribute('data-html2canvas-ignore', '');
  roomJump.innerHTML = icon('list') + '<span></span><select></select>';
  const roomSelect = find('select', roomJump);
  const roomHeading = '[data-plan-board] [data-list-room-group] > div:first-child > button[aria-expanded]';
  roomSelect.onchange = () => {
    const group = roomSelect.value;
    roomSelect.selectedIndex = 0;
    const board = roomJump.closest('[data-manual-editor-board],[data-app-scroll-area]');
    const target = Array.from(board.querySelectorAll(roomHeading))
      .find(el => el.closest('[data-list-room-group]').dataset.listRoomGroup === group);
    if (!target) return;
    if (target.getAttribute('aria-expanded') === 'false') target.click();
    requestAnimationFrame(() => {
      if (!target.isConnected) return;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'start', inline:'nearest'});
    });
  };
  function bindRoomJump(area) {
    const board = page === 'calculator' ? area : page === 'manual' && area &&
      find('[data-manual-editor-board][data-board-mode="edit"]', area);
    const tabs = board && find('[data-schedule-view-controls] [data-shift-tabs]', board)?.parentElement;
    const groups = tabs && Array.from(board.querySelectorAll(roomHeading));
    if (!groups || groups.length < 2) { roomJump.remove(); return; }
    const label = t('定位设施', '定位設施', 'Jump to facility');
    const options = groups.map(button => [
      button.closest('[data-list-room-group]').dataset.listRoomGroup,
      find('h3', button)?.textContent.trim() || button.textContent.trim()
    ]);
    const signature = JSON.stringify([label, options]);
    if (roomSelect.dataset.rooms !== signature) {
      roomSelect.dataset.rooms = signature;
      roomSelect.setAttribute('aria-label', label);
      find('span', roomJump).textContent = t('设施', '設施', 'Rooms');
      const prompt = new Option(label, '', true, true);
      prompt.disabled = true;
      roomSelect.replaceChildren(prompt, ...options.map(([value, name]) => new Option(name, value)));
    }
    if (roomJump.parentNode !== tabs) tabs.append(roomJump);
  }
  // Training sync errors persist until dismissed with Escape on the website.
  // Give touch users the same action without starting another sync.
  function bindTrainingNotice() {
    const notice = find('[data-slot="live-activity"][data-training-sync]');
    if (!notice) return;
    let close = find('.rm-dismiss-sync', notice);
    if (!close) {
      close = toolButton('rm-dismiss-sync', 'close', '', () => {
        notice.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));
      });
      notice.append(close);
    }
    close.ariaLabel = t('关闭同步提示','關閉同步提示','Dismiss sync notice');
  }

  // The site owns the selection. Keep its last visible name next to Confirm
  // when the user searches again and the selected card leaves the grid.
  function masterySelection(dialog, body) {
    const footer = find('[data-slot="dialog-footer"]', dialog);
    if (!footer) return;
    const status = document.createElement('span');
    status.className = 'rm-master-selected';
    status.setAttribute('role', 'status');
    footer.prepend(status);
    function update() {
      const name = find('button[aria-pressed="true"] .truncate', body)?.textContent.trim();
      if (name) status.textContent = t('已选','已選','Selected') + ' · ' + name;
    }
    new MutationObserver(update).observe(body, {subtree:true, childList:true, attributeFilter:['aria-pressed']});
    update();
  }

  // Only enhance the two native roster dialogs. Selection, paging and the
  // distinction between adding a goal and confirming a trainee stay with RIIC.
  function selectedFilters(scope) {
    return [...scope.querySelectorAll('[role="tab"][aria-selected="true"]')]
      .filter(tab => tab !== find('[role="tab"]', tab.parentElement));
  }
  function filterLabel(count, open) {
    const title = open ? t('收起','收合','Hide') : t('筛选','篩選','Filters');
    return title + (count ? ' · ' + count : '');
  }
  function emptyNote(text) {
    const note = document.createElement('p');
    note.className = 'rm-no-matches';
    note.setAttribute('role', 'status');
    note.textContent = text;
    return note;
  }
  function bindRoster() {
    const training = page === 'training-planner';
    if (!training && page !== 'mastery') return;
    const dialog = find(training
      ? '[data-slot="dialog-content"]:has([data-search-control] + [data-slot="tabs"])'
      : '[data-mastery-target-picker]');
    if (!dialog || find('.rm-roster-toggle', dialog)) return;
    const body = find('[data-slot="dialog-body"]', dialog);
    const search = body && find('[data-search-control]', body);
    if (!search) return;
    const groups = training ? [search.nextElementSibling, search.parentElement.nextElementSibling]
      : [search.nextElementSibling];
    if (groups.some(group => !group || !find('[role="tablist"]', group))) return;
    const list = training && find(':scope > .overflow-y-auto', body);
    if (training && !list) return;
    dialog.dataset.rmRoster = page;
    const toggle = toolButton('rm-roster-toggle', 'sliders', '', () => {
      dialog.toggleAttribute('data-rm-expanded');
      update();
      body.scrollTop = 0;
    });
    groups.forEach((group, i) => {
      if (!group.id) group.id = 'rm-' + page + '-filter-' + i;
      group.setAttribute('data-rm-roster-filter', '');
    });
    toggle.setAttribute('aria-controls', groups.map(group => group.id).join(' '));
    function update() {
      const active = groups.flatMap(selectedFilters);
      const open = dialog.hasAttribute('data-rm-expanded');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.toggleAttribute('data-rm-active', active.length > 0);
      toggle.lastElementChild.textContent = filterLabel(active.length, open);
    }
    search.after(toggle);
    if (list) {
      list.classList.add('rm-roster-list');
      list.prepend(emptyNote(t('没有匹配的干员，试试其他名字或筛选条件。','沒有符合的幹員，試試其他名字或篩選條件。','No matches. Try another name or change the filters.')));
    } else masterySelection(dialog, body);
    update();
    // Observe only tabs, not the growing operator grid or the entire document.
    const tabs = new MutationObserver(update);
    for (const group of groups) tabs.observe(group, {subtree:true, attributeFilter:['aria-selected']});
    const resetList = () => {
      if (toggle.getClientRects().length) body.scrollTop = 0;
    };
    search.addEventListener('input', resetList);
    search.addEventListener('click', e => { if (e.target.closest('button')) resetList(); });
  }

  // Only the setup wizard has a disabled Next button while editing the Box.
  // Forward a deliberate footer tap to the site's own apply button. Never
  // interpret stages, submit the form, or bypass its disabled state.
  const schedulePicker = '[data-manual-operator-picker],[data-dorm-operator-grid],[data-manual-operbox-picker]';
  let boxFooter;
  function syncBoxFooter(box) {
    const apply = box && find('[data-manual-operbox-apply]', box);
    const footer = box && find('[data-setup-footer]', box.closest('[data-setup-dialog]'));
    if (boxFooter) {
      if (apply === boxFooter.apply && boxFooter.button.parentElement === footer) return;
      boxFooter.watch.disconnect();
      boxFooter.button.remove();
      boxFooter = null;
    }
    if (!apply || !footer || footer.children.length !== 2 || !footer.lastElementChild.disabled) return;
    const button = toolButton('rm-box-apply', 'check', '', () => {
      if (apply.isConnected && !apply.disabled && button.getClientRects().length) apply.click();
    });
    const count = find('[aria-live="polite"] strong', box);
    const update = () => {
      button.disabled = apply.disabled;
      button.lastElementChild.textContent = apply.textContent.trim();
      if (count) button.ariaDescription = count.textContent;
    };
    const watch = new MutationObserver(update);
    watch.observe(apply, {attributeFilter:['disabled'], childList:true, subtree:true, characterData:true});
    if (count) watch.observe(count, {childList:true, subtree:true, characterData:true});
    update();
    footer.append(button);
    boxFooter = {apply, button, watch};
  }

  // Keep the native choices, dorm selection order, filters and pagination.
  function bindSchedulePickers() {
    const box = find('[data-setup-dialog] #setup-import-options [data-manual-operbox-picker][data-density="compact"]');
    syncBoxFooter(box);
    if (box) pickControls(box, 'box');
    for (const body of document.querySelectorAll('[data-manual-operator-picker],[data-slot="dialog-body"]:has([data-dorm-operator-grid])')) {
      pickControls(body, body.hasAttribute('data-manual-operator-picker') ? 'room' : 'dorm');
    }
  }
  function pickControls(body, kind) {
    if (find('.rm-roster-toggle', body)) return;
    const box = kind === 'box';
    const search = find('[data-search-control]', body);
    const scroller = body.closest('[data-slot="scroll-area-viewport"]');
    const actions = box && find('[data-manual-operbox-actions]', body);
    const rows = [...body.querySelectorAll(box
      ? '[data-manual-operbox-rarity-filter],[data-manual-operbox-profession-filter]' : '[data-skill-filter-row]')];
    if (!search || !scroller || !rows.length || (box && (!actions || actions.children.length !== 4))) return;
    body.dataset.rmPick = kind;
    search.parentElement.classList.add('rm-pick-tools');
    const summary = document.createElement('span');
    summary.className = 'rm-pick-summary';
    const toggle = toolButton('rm-roster-toggle', 'sliders', '', () => {
      body.removeAttribute('data-rm-bulk');
      body.toggleAttribute('data-rm-expanded');
      update();
      reset();
    });
    search.after(toggle);
    rows.forEach((row,i) => { if (!row.id) row.id = 'rm-' + kind + '-row-' + i; });
    toggle.setAttribute('aria-controls', rows.map(row => row.id).join(' '));
    let bulk;
    if (box) {
      const edits = [...actions.children].slice(1);
      bulk = toolButton('rm-bulk-toggle', 'edit', t('批量操作','批量操作','Bulk edit'), () => {
        body.removeAttribute('data-rm-expanded');
        body.toggleAttribute('data-rm-bulk');
        update();
        reset();
      });
      edits.forEach((button,i) => { if (!button.id) button.id = 'rm-box-edit-' + i; });
      bulk.setAttribute('aria-controls', edits.map(b => b.id).join(' '));
      actions.firstElementChild.after(bulk);
      actions.after(summary);
    } else {
      const room = kind === 'room' && find('.flex:has(> div > [data-skill-filter-row])', body);
      if (room) room.prepend(summary);
      else body.firstElementChild.after(summary);
    }
    function update() {
      const active = rows.flatMap(selectedFilters);
      const expanded = body.hasAttribute('data-rm-expanded');
      const editing = body.hasAttribute('data-rm-bulk');
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.toggleAttribute('data-rm-active', !!active.length);
      toggle.lastElementChild.textContent = filterLabel(active.length, expanded);
      summary.textContent = active.map(tab => tab.textContent.trim()).join(' · ');
      if (bulk) bulk.setAttribute('aria-expanded', String(editing));
    }
    function reset() {
      if (!toggle.getClientRects().length) return;
      if (box) {
        const top = search.parentElement.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
        scroller.scrollTop += top - 6;
      } else scroller.scrollTop = 0;
    }
    const changes = new MutationObserver(update);
    for (const row of rows) changes.observe(row, {subtree:true,childList:true,attributeFilter:['aria-selected']});
    update();
    search.addEventListener('input', reset);
    search.addEventListener('click', e => { if (e.target.closest('button')) reset(); });
    if (box) requestAnimationFrame(() => {
      if (toggle.getClientRects().length) body.scrollIntoView({block:'start', behavior:'instant'});
    });
  }

  const toolSelector = '[data-training-planner],[data-skill-query-page],[data-recruitment-page],[data-training-filters]';
  let toolPanel, stopTrackingTraining;
  const selectionChanges = new MutationObserver(updateToolSelection);
  function toolButton(type, glyph, label, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = type;
    button.innerHTML = icon(glyph) + '<span></span>';
    button.lastElementChild.textContent = label;
    button.onclick = action;
    return button;
  }
  function toolToggle(panel, label, target) {
    const toggle = toolButton('rm-tool-toggle', page === 'recruitment' ? 'about' : 'sliders', label, () => {
      const expanded = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(expanded));
      panel.toggleAttribute('data-rm-expanded', expanded);
      if (page === 'training' || page === 'skill-query') {
        updateToolSelection();
        if (panel.getBoundingClientRect().top < 56) {
          panel.scrollIntoView({block:'start', behavior:'instant'});
        }
      }
    });
    if (!target.id) target.id = 'rm-' + page + '-options';
    toggle.setAttribute('aria-controls', target.id);
    toggle.setAttribute('aria-expanded', String(panel.hasAttribute('data-rm-expanded')));
    return toggle;
  }
  function updateToolSelection() {
    if (!toolPanel) return;
    if (page === 'skill-query' || page === 'training') {
      const active = selectedFilters(find('[data-skill-filters]', toolPanel) || toolPanel);
      const button = find('.rm-tool-toggle', toolPanel);
      if (!button) return;
      const value = filterLabel(active.length, toolPanel.hasAttribute('data-rm-expanded'));
      button.toggleAttribute('data-rm-active', active.length > 0);
      if (button.lastElementChild.textContent !== value) button.lastElementChild.textContent = value;
      const summary = find('.rm-filter-summary', toolPanel);
      if (summary) {
        const names = active.map(tab => tab.textContent.trim()).join(' · ') ||
          t('全部星级 · 全部职业','全部星級 · 全部職業','All rarities · All classes');
        if (summary.textContent !== names) summary.textContent = names;
      }
    } else if (page === 'recruitment') {
      const result = find('.rm-show-results', toolPanel);
      if (!result) return;
      const count = toolPanel.querySelectorAll('[data-slot="toggle-group-item"][aria-pressed="true"]').length;
      result.disabled = !count;
      result.lastElementChild.textContent = t('查看组合', '查看組合', 'Results') + ' ' + count + '/5';
    }
  }
  function bindTools(area) {
    const next = area && isTool(page) ? find(toolSelector, area) : null;
    const changed = next !== toolPanel;
    if (changed) {
      selectionChanges.disconnect();
      stopTrackingTraining?.();
      stopTrackingTraining = undefined;
      toolPanel = next;
    }
    if (!next) return;
    if (page === 'training-planner') return trainingLinks(next);
    if (!changed && next.dataset.rmTools === root.lang && find('.rm-tool-toggle', next)) return;
    if (page === 'training') {
      const rows = [...next.querySelectorAll('[data-skill-filter-row]')];
      if (!rows.length) return;
      const line = document.createElement('header');
      line.className = 'rm-advice-toggle';
      const title = document.createElement('span');
      title.className = 'rm-filter-summary';
      const control = toolToggle(next, '', rows[0]);
      control.setAttribute('aria-controls', rows.map((row,i) => row.id ||= 'rm-advice-row-' + i).join(' '));
      line.append(control, title);
      find('.rm-advice-toggle', next)?.remove();
      next.prepend(line);
      next.dataset.rmTools = root.lang;
      selectionChanges.observe(next, {subtree:true, attributeFilter:['aria-selected']});
      updateToolSelection();
      return;
    }
    const skills = page === 'skill-query';
    const options = find(skills ? '[data-skill-filters]' : '#recruitment-heading + p', next);
    const tags = find('[aria-describedby="recruitment-tag-count"]', next);
    const summary = find('#recruitment-tag-count', next)?.parentElement;
    const results = find('[data-recruitment-results]', next);
    if (!options || (!skills && (!tags || !summary || !results))) return;
    if (skills && !options.previousElementSibling) return;
    next.querySelectorAll('.rm-tool-toggle,.rm-show-results,.rm-show-tags').forEach(button => button.remove());
    if (skills) {
      options.previousElementSibling.prepend(toolToggle(next, '', options));
      const search = find('[data-search-control]', next);
      if (search && !search.hasAttribute('data-rm-reset')) {
        search.setAttribute('data-rm-reset', '');
        const reset = () => {
          if (next.getBoundingClientRect().top < 56 && find('.rm-tool-toggle', next)?.getClientRects().length) {
            next.scrollIntoView({block:'start', behavior:'instant'});
          }
        };
        search.addEventListener('input', reset);
        search.addEventListener('click', e => { if (e.target.closest('button')) reset(); });
        options.previousElementSibling.addEventListener('click', e => {
          if (e.target.closest('button:not(.rm-tool-toggle)')) reset();
        });
      }
    } else {
      const help = toolToggle(next, t('招募说明', '招募說明', 'How it works'), options);
      options.parentElement.prepend(help);
      summary.append(toolButton('rm-show-results', 'chevron', '', () => results.scrollIntoView({block:'start'})));
      find('h2', results)?.after(toolButton('rm-show-tags', 'chevron', t('调整标签','調整標籤','Edit tags'),
        () => next.scrollIntoView({block:'start'})));
    }
    next.dataset.rmTools = root.lang;
    selectionChanges.observe(skills ? options : tags, {subtree:true, childList:true, attributeFilter:['aria-selected','aria-pressed']});
    updateToolSelection();
  }

  // Leave all form controls and the inventory/plan state in the workbench.
  function trainingLinks(planner) {
    const existing = find('#rm-training-links', planner);
    if (existing?.lang === root.lang && stopTrackingTraining) return;
    stopTrackingTraining?.();
    const links = document.createElement('nav');
    links.id = 'rm-training-links';
    links.lang = root.lang;
    links.ariaLabel = t('养成计算快捷跳转', '養成計算快速跳轉', 'Jump to a training section');
    for (const [section, glyph, name] of [
      ['targets', 'person', t('目标', '目標', 'Targets')],
      ['stock', 'list', t('库存', '庫存', 'Stock')],
      ['results', 'levels', t('汇总', '彙總', 'Results')]
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = icon(glyph);
      button.append(name);
      button.onclick = () => {
        const target = section === 'targets' ? planner : find('#training-' + section + '-heading', planner);
        target?.scrollIntoView({block: 'start', inline: 'nearest'});
      };
      links.append(button);
    }
    if (existing) existing.replaceWith(links);
    else planner.prepend(links);

    const materials = find('[aria-labelledby="training-stock-heading"] details > div', planner);
    const search = materials && find(':scope > label input', materials);
    const reset = () => {
      if (links.getClientRects().length && materials.getBoundingClientRect().top < links.getBoundingClientRect().bottom) {
        materials.scrollIntoView({block:'start', behavior:'instant'});
      }
    };
    if (search && find(':scope > .grid', materials)) {
      find('.rm-no-matches', materials)?.remove();
      materials.append(emptyNote(t('没有匹配的素材，试试其他名称。','沒有符合的素材，試試其他名稱。','No matching materials. Try another name.')));
      search.addEventListener('input', reset);
    }

    // Track the two boundaries within this workbench only. Layout can also
    // change without a scroll when a goal or the material list expands.
    const scroller = planner.closest('[data-app-scroll-area]');
    const stock = find('#training-stock-heading', planner);
    const results = find('#training-results-heading', planner);
    let frame = 0;
    const refresh = () => {
      frame = 0;
      if (!links.getClientRects().length) return;
      const edge = links.getBoundingClientRect().bottom + 20;
      const index = results?.getBoundingClientRect().top <= edge ? 2 :
        stock?.getBoundingClientRect().top <= edge ? 1 : 0;
      const current = find('[aria-current]', links);
      if (current === links.children[index]) return;
      current?.removeAttribute('aria-current');
      links.children[index].setAttribute('aria-current', 'location');
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(refresh); };
    const resize = new ResizeObserver(queue);
    resize.observe(planner);
    scroller.addEventListener('scroll', queue, {passive:true});
    stopTrackingTraining = () => {
      search?.removeEventListener('input', reset);
      resize.disconnect();
      cancelAnimationFrame(frame);
      scroller.removeEventListener('scroll', queue);
    };
    queue();
  }

  const pageChanges = new MutationObserver(schedule);
  function revealDrawerItem() {
    if (jump || root.hasAttribute('data-rm-jump')) return;
    const list = find(drawer + ' [data-beautiful-sidebar] [data-sidebar="content"]');
    const active = list && find('[data-primary-navigation-page][aria-current="page"]', list);
    if (!active || list.scrollHeight <= list.clientHeight) return;
    // Move only the drawer. The underlying schedule keeps its scroll position.
    const item = active.getBoundingClientRect(), bounds = list.getBoundingClientRect();
    if (item.bottom > bounds.bottom || item.top < bounds.top) {
      list.scrollTop += item.top - bounds.top - (bounds.height - item.height) / 2;
    }
  }
  function sync() {
    frame = 0;
    finishJump();
    const area = pageElement();
    if (area !== observedPage) {
      pageChanges.disconnect();
      observedPage = area;
      if (area) pageChanges.observe(area, {attributes:true, attributeFilter:['data-app-scroll-area']});
    }
    const next = area?.dataset.appScrollArea || publicPage();
    const pageChanged = page !== next;
    if (pageChanged) {
      if (next && next !== 'skland') { pendingSkland = ''; profileTab = ''; }
      setProfile(false);
      page = next;
      if (page === 'manual' || page === 'calculator') lastSchedule = page;
      if (restoring && page && page === originPage) {
        restoring = false;
        originPage = '';
        setProfile(true, true);
      } else if (page && page !== 'settings' && page !== 'skland' && page !== 'gacha') {
        settingsTarget = '';
        originPage = '';
        restoring = false;
      }
      surface.hidden = !page;
      root.toggleAttribute('data-rm-tool', isTool(page) || isPersonalPage(page));
      root.toggleAttribute('data-rm-reader', publicPages.includes(page) && page !== 'docs');
      if (page) root.dataset.rmPage = page;
      else root.removeAttribute('data-rm-page');
      if (page === 'docs') {
        initDocsFromLocation();
      } else {
        docsView.hidden = true;
        docsRendered = false;
      }
      if (isSchedule(page) && location.hash === mineHash) {
        history.replaceState(history.state, '', location.pathname + location.search);
        setProfile(true);
      }
    }
    const changed = locale !== lang();
    if (changed) { locale = lang(); labels(); }
    if (page === 'docs') {
      docsView.hidden = false;
      renderDocs(changed || pageChanged || !docsRendered);
      pageNavigation();
      current(plan, false);
      current(me, true);
      if (preloadEnabled && siteImagesEnabled()) queueBaseIcons();
      return;
    }
    bindSummary(area);
    bindRoomJump(area);
    bindPoster(area);
    if (!page) return;
    if (page === 'settings') renderSettings(area);
    if (page === 'skland') bindSkland(area);
    if (page === 'inventory') {
      const inventory = find('main', area);
      if (inventory) bindInventory(inventory);
    }
    bindTools(area);
    if (page === 'training') bindTrainingNotice();
    positionSettings();
    const bar = area && find('[data-app-topbar] > .app-content-track', area);
    pageNavigation(bar);
    if (page === 'about') renderAbout();
    if (bar && (page === 'calculator' || page === 'manual')) {
      bar.removeAttribute('data-rm-label');
      if (switcher.parentElement !== bar) bar.append(switcher);
      for (const button of switcher.children) current(button, button.dataset.mode === page);
    } else {
      if (switcher.isConnected) switcher.remove();
      if (bar) {
        const heading = page === 'settings' && find('[data-settings-header] h1', area);
        bar.dataset.rmLabel = page === 'inventory' ? t('背包','背包','Inventory') :
          heading?.textContent || document.title.split(' · ')[0] || 'RIIC';
      }
    }
    current(plan, profile.hidden && isSchedule(page));
    current(me, !profile.hidden || isMine(page));
    const open = !!find(dialogs);
    if (open) { brandAccountDialog(); bindRoster(); }
    if (open && isSchedule(page)) bindSchedulePickers();
    else if (boxFooter) syncBoxFooter(null);
    if (open && !modalOpen) revealDrawerItem();
    if (open !== modalOpen) root.toggleAttribute('data-rm-modal', open);
    if (!profile.hidden && !open && (modalOpen || changed)) refresh();
    if (preloadEnabled && siteImagesEnabled()) {
      queueBaseIcons();
      const scope = open ? (find(dialogs) || area) : area;
      if (scope && (pageChanged || (open && !modalOpen) || open || isSchedule(page) || isTool(page) || isPersonalPage(page))) {
        collectDomImages(scope, pageChanged || (open && !modalOpen));
      }
    }
    modalOpen = open;
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(sync);
  }
  function hasMatch(list, fn) {
    for (let i = 0; i < list.length; i++) {
      const node = list[i];
      if (node.nodeType === 1 && fn(node)) return true;
    }
    return false;
  }
  function nodeInteresting(node) {
    return node.matches(dialogs + ',[data-app-scroll-area],[data-app-topbar],[data-workbench-shell]') ||
      (page === 'training' && (node.matches('[data-training-sync]') || node.querySelector('[data-training-sync]'))) ||
      (isSchedule(page) && modalOpen && (node.matches(schedulePicker) ||
        (node.childElementCount && node.querySelector(schedulePicker)))) ||
      ((page === 'skland' || page === 'inventory') && (node.matches(sklandSelector) ||
        (node.childElementCount && node.querySelector(sklandSelector)))) ||
      (page === 'agent' && (node.matches(agentHeader) || node.querySelector(agentHeader))) ||
      (isTool(page) && (node.matches(toolSelector) || (!toolPanel?.isConnected && node.childElementCount && node.querySelector(toolSelector)))) ||
      (page === 'manual' && (node.matches(posterSelector + ',.poster-preview') ||
        (node.childElementCount && node.querySelector(posterSelector)))) ||
      ((page === 'calculator' || page === 'manual') &&
        (node.matches(summarySelector + ',[data-list-room-group],[data-shift-tabs],[data-schedule-view],[data-schedule-toolbar],[data-manual-editor-board]') ||
        (!summary?.isConnected && node.childElementCount && node.querySelector(summarySelector)) ||
        (!roomJump.isConnected && node.childElementCount && node.querySelector('[data-shift-tabs],[data-list-room-group]')))) ||
      (!observedPage?.isConnected && (node.matches('main,[data-docs-topbar],#about-content') ||
        node.querySelector('[data-app-scroll-area],main,#about-content')));
  }
  let imageScanTimer = 0;
  function queueImageScan() {
    if (imageScanTimer || !preloadEnabled || !siteImagesEnabled()) return;
    imageScanTimer = setTimeout(() => {
      imageScanTimer = 0;
      if (page && page !== 'docs') collectDomImages(modalOpen ? (find(dialogs) || observedPage) : observedPage, true);
    }, 350);
  }
  const observer = new MutationObserver(records => {
    if (frame) return;
    // Ignore updates within the schedule, counters and timers.
    let needImages = false;
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      if (page === 'docs' && record.target !== document.body && record.target !== root &&
          record.target !== observedPage && !record.target.matches?.('[data-workbench-shell]')) {
        continue;
      }
      if (settingsTarget || record.target === document.body || record.target === root || record.target === observedPage ||
          (page === 'settings' && (record.target.closest?.('[data-user-settings-page]') ||
            hasMatch(record.addedNodes, node => node.matches('[data-user-settings-page]') || node.querySelector('[data-user-settings-page]')))) ||
          record.target.matches?.('[data-workbench-shell],[data-slot="sidebar-inset"],[data-base-ui-portal]') ||
          (record.type === 'childList' && (hasMatch(record.addedNodes, nodeInteresting) || hasMatch(record.removedNodes, nodeInteresting)))) {
        schedule();
        return;
      }
      if (!needImages && record.type === 'childList' && record.addedNodes.length &&
          hasMatch(record.addedNodes, node => node.tagName === 'IMG' || (node.childElementCount && node.querySelector('img[src]')))) {
        needImages = true;
      }
    }
    if (needImages) queueImageScan();
  });
  observer.observe(document.body, {childList:true, subtree:true});
  observer.observe(root, {attributes:true, attributeFilter:['lang']});
  if (document.querySelector('title')) new MutationObserver(schedule).observe(document.querySelector('title'), {childList:true});
  document.addEventListener('visibilitychange', () => {
    if (!profile.hidden) refresh();
    if (!document.hidden && preloadEnabled && siteImagesEnabled()) schedulePreload(250);
  });
  keyboard(keyboardOpen);
  sync();
  window[key] = {keyboard, back, uiVersion, usage, offlineIcons};
})
