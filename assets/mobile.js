// Invoked by MainActivity on trusted RIIC pages.
(function installMobile(css, keyboardOpen, appVersion, uiVersion, usageStatus) {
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
      installMobile(css, keyboardOpen, appVersion, uiVersion, usageStatus);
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
    about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.2"/>'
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
    '</section><nav id="rm-nav">' +
      '<button type="button" id="rm-plan"><span>' + icon('calendar') + '</span><b></b></button>' +
      '<button type="button" id="rm-me" aria-controls="rm-profile"><span>' + icon('person') + '</span><b></b></button>' +
    '</nav>';
  document.body.append(surface);
  const profile = find('#rm-profile', surface);
  const info = find('#rm-content', surface);
  const options = find('#rm-options', surface);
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
        (symbol === 'moon' ? '<span class="rm-toggle" aria-hidden="true"></span>' : icon('chevron'));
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
    night.setAttribute('role', 'switch');
    reflectTheme();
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
    find('[role="switch"]', options)?.setAttribute('aria-checked', String(root.classList.contains('dark')));
  }
  new MutationObserver(reflectTheme).observe(root, {attributes:true, attributeFilter:['class']});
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
    if (page === 'docs') host = find('[data-docs-topbar]');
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
    if (page !== next) {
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
      if (isSchedule(page) && location.hash === mineHash) {
        history.replaceState(history.state, '', location.pathname + location.search);
        setProfile(true);
      }
    }
    const changed = locale !== lang();
    if (changed) { locale = lang(); labels(); }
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
    modalOpen = open;
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(sync);
  }
  const observer = new MutationObserver(records => {
    // Ignore updates within the schedule, counters and timers.
    for (const record of records) {
      if (settingsTarget || record.target === document.body || record.target === root || record.target === observedPage ||
          (page === 'settings' && (record.target.closest?.('[data-user-settings-page]') ||
            [...record.addedNodes].some(node => node.nodeType === 1 && (node.matches('[data-user-settings-page]') || node.querySelector('[data-user-settings-page]'))))) ||
          record.target.matches?.('[data-workbench-shell],[data-slot="sidebar-inset"],[data-base-ui-portal]') ||
          (record.type === 'childList' && [...record.addedNodes, ...record.removedNodes].some(node =>
              node.nodeType === 1 && (node.matches(dialogs + ',[data-app-scroll-area],[data-app-topbar],[data-workbench-shell]') ||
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
                node.querySelector('[data-app-scroll-area],main,#about-content'))))))) {
        schedule();
        return;
      }
    }
  });
  observer.observe(document.body, {childList:true, subtree:true});
  observer.observe(root, {attributes:true, attributeFilter:['lang']});
  if (document.querySelector('title')) new MutationObserver(schedule).observe(document.querySelector('title'), {childList:true});
  document.addEventListener('visibilitychange', () => { if (!profile.hidden) refresh(); });
  keyboard(keyboardOpen);
  sync();
  window[key] = {keyboard, back, uiVersion, usage};
})
