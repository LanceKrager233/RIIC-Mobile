// The local viewer runs only the packaged guide and never mounts the workbench.
(function installMobile(css, keyboardOpen, appVersion, uiVersion, usageStatus, offlineStatus, localGuide = false, canSaveToAlbum = true, wifi = null, preferredSource = 'auto') {
  if (window !== window.top) return;
  if (localGuide ? location.href !== 'file:///android_asset/offline-guide.html'
                 : location.origin !== 'https://riic.autos') return;
  const key = Symbol.for('riic.mobile.ui');
  if (window[key]) {
    if (localGuide) return true;
    window[key].keyboard(keyboardOpen);
    return;
  }

  // The app hydrates the entire document. Wait before adding siblings or
  // children to the server-rendered markup, even if WebView finished loading.
  const publicPages = ['about', 'docs', 'privacy', 'terms', 'wishes', 'wishes2', 'plush', 'plan'];
  function publicPage() {
    const name = location.pathname.split('/')[1];
    return publicPages.includes(name) ? name : '';
  }
  const hydrated = () => (publicPage() && document.body.dataset.appHydrated === 'true') ||
    document.querySelector('[data-workbench-hydrated="true"] [data-app-scroll-area]');
  if (!localGuide && !hydrated()) {
    const pending = {keyboard(open) { keyboardOpen = open; }, network(on) { wifi = on; }, back() { return false; }};
    window[key] = pending;
    const ready = new MutationObserver(() => {
      if (!hydrated()) return;
      ready.disconnect();
      delete window[key];
      installMobile(css, keyboardOpen, appVersion, uiVersion, usageStatus, offlineStatus, localGuide, canSaveToAlbum, wifi, preferredSource);
    });
    ready.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['data-workbench-hydrated','data-app-hydrated']});
    return;
  }

  const nativeHost = typeof wifi === "boolean";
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
    enlarge: '<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/>',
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
      '<header><h1 id="rm-docs-title" tabindex="-1"></h1><small id="rm-docs-total"></small><button type="button" id="rm-docs-home" hidden></button></header>' +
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
  const { DOC_GROUPS, DOC_ARTICLES, DOC_ISSUES, DOC_SLUG_MAP, DOC_ISSUE_MAP, webArticles, guideScreens } = guideCatalog();
  let zoomView = null, zoomResize = null;
  let profileGuide = false, settingsReader = null;
  let docsRendered = false, docsLocale = -1, docsSlug = '', docsQuery = '', docsHistory = [];
  let docsIssue = '', docsIssueScroll = null, autoIssue = true;
  const docsOpenGroups = new Set();
  docsHomeBtn.onclick = () => {
    docsIssue = '';
    docsQuery = '';
    docsIssueScroll = null;
    openDoc('', false);
  };
  new MutationObserver(reflectTheme).observe(root, {attributes:true, attributeFilter:['class']});
  let mobilePanel, lastCheck, checkTimer, pendingCheck = false, sourceChoice = preferredSource;
  let haptics = true;
  if (!localGuide) {
    try { haptics = localStorage.getItem('riic-mobile-haptic') !== 'off'; } catch {}
  }
  if (localGuide) {
    root.dataset.rmPage = 'docs';
    find('#rm-nav', surface).remove();
    profile.remove();
    surface.hidden = false;
    docsView.hidden = false;
    renderDocs(true);
    window[key] = { back: () => closeMobilePanel() || closeGuideImage() || docsBack() };
    return true;
  }
  const plan = find('#rm-plan', surface);
  const me = find('#rm-me', surface);
  const menu = find('#rm-menu', surface);
  const title = find('#rm-title', surface);
  const switcher = document.createElement('div');
  switcher.id = 'rm-mode';
  switcher.setAttribute('role', 'group');
  switcher.innerHTML = '<button type="button" data-mode="calculator"></button><button type="button" data-mode="manual"></button>';
  const drawer = '[data-sidebar="sidebar"][data-mobile="true"]';
  const dialogs = '[data-slot="dialog-content"]:not([data-rm-silent-notice]),[data-slot="sheet-content"],[data-slot="drawer-root"],[role="alertdialog"],' + drawer;
  const pageElement = () => find('[data-workbench-shell] [data-app-scroll-area]');
  const originalMenu = () => find('[data-app-topbar] [data-sidebar="trigger"]') ||
    find('[data-agent-chat] [data-sidebar="trigger"]') || find('[data-sidebar="trigger"]');
  const isSchedule = page => ['calculator', 'manual', 'mower'].includes(page);
  const isTool = page => ['account-health', 'training', 'training-planner', 'mastery', 'recruitment', 'skill-query', 'agent', 'mower'].includes(page);
  const isPersonalPage = page => ['skland', 'gacha', 'inventory', 'account', 'billing', 'referral'].includes(page);
  const isMine = page => ['settings', 'changelog'].includes(page) || isPersonalPage(page) || publicPages.includes(page);
  let sklandAvailable, checkingSkland, pendingSkland = '', profileTab = '';
  let page = '', locale = -1, modalOpen = false, request, jump, frame, observedPage;
  let settingsTarget = '', originPage = '', restoring = false;
  let lastSchedule = 'calculator', profileScroll = 0, pendingScroll = 0;
  function keyboard(open) {
    const resume = keyboardOpen && !open;
    keyboardOpen = !!open;
    root.toggleAttribute('data-rm-ime', open);
    if (page === 'manual') requestAnimationFrame(fitManualMenu);
    if (resume) schedulePreload(250);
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
  function fitModeLabels() {
    if (!switcher.clientWidth) return;
    const auto = switcher.firstElementChild, manual = switcher.lastElementChild;
    auto.textContent = auto.ariaLabel;
    manual.textContent = manual.ariaLabel;
    // Android WebView can enlarge the actual glyphs even with a CSS size cap.
    if (auto.scrollWidth > auto.clientWidth || manual.scrollWidth > manual.clientWidth) {
      auto.textContent = t('自动', '自動', 'Auto');
      manual.textContent = t('手动', '手動', 'Edit');
    }
  }
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fitModeLabels).observe(switcher);
  function labels() {
    find('b', plan).textContent = t('排班', '排班', 'Schedule');
    find('b', me).textContent = t('我的', '我的', 'Me');
    find('#rm-nav', surface).ariaLabel = t('主导航', '主導覽', 'Main navigation');
    title.textContent = t('我的', '我的', 'Me');
    menu.ariaLabel = t('打开侧边栏', '開啟側邊欄', 'Open sidebar');
    switcher.ariaLabel = t('排班方式', '排班方式', 'Schedule mode');
    switcher.firstElementChild.textContent = switcher.firstElementChild.ariaLabel = t('自动排班', '自動排班', 'Auto');
    switcher.lastElementChild.textContent = switcher.lastElementChild.ariaLabel = t('手动排班', '手動排班', 'Manual');
    fitModeLabels();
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
    row(group(t('切换游戏','切換遊戲','Switch game')), 'swap',
      t('明日方舟：终末地','明日方舟：終末地','Arknights: Endfield'), 'https://dj.riic.autos/');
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
      saveSwitch('riic-color-mode', mode);
      root.classList.toggle('dark', dark);
      root.style.colorScheme = mode;
      window.dispatchEvent(new Event('riic-color-mode-change'));
      reflectTheme();
    });
    night.id = 'rm-dark-switch';
    night.setAttribute('role', 'switch');
    reflectTheme();
    const preloadRow = row(prefs, 'zap', t('图标预加载','圖示預載入','Preload icons'), () => {
      if (!siteImagesEnabled()) {
        notice(t('请先在「账号与设置」开启「加载干员图片」','請先在「帳號與設定」開啟「載入幹員圖片」','Turn on “Load operator images” in Account & settings first.'));
        return;
      }
      setPreloadEnabled(!preloadEnabled);
    });
    preloadRow.id = 'rm-preload-switch';
    preloadRow.setAttribute('role', 'switch');
    const preloadBadge = document.createElement('small');
    preloadBadge.id = 'rm-preload-state';
    preloadBadge.setAttribute('aria-live', 'polite');
    find('.rm-caption', preloadRow).append(preloadBadge);
    reflectPreload();
    if (offlineStatus === 'on' || offlineStatus === 'off') {
      const offlineRow = row(prefs, 'picture', t('离线图标包','離線圖示包','Offline icon pack'), 'riic-mobile://icons/settings');
      offlineRow.onclick = null;
      const offlineBadge = document.createElement('small');
      offlineBadge.id = 'rm-offline-state';
      offlineBadge.setAttribute('aria-live', 'polite');
      find('.rm-caption', offlineRow).append(offlineBadge);
      offlineIcons(offlineStatus);
    }
    if (usageStatus) {
      const link = row(prefs, 'levels', t('使用统计','使用統計','Usage statistics'), 'riic-mobile://usage/settings');
      link.onclick = null;
      const state = document.createElement('small');
      state.id = 'rm-usage-state';
      state.setAttribute('aria-live', 'polite');
      find('.rm-caption', link).append(state);
      usage(usageStatus);
    }
    const vibration = row(prefs, 'zap', t('轻触振动','輕觸震動','Touch feedback'), () => {
      haptics = !haptics;
      vibration.setAttribute('aria-checked', String(haptics));
      saveSwitch('riic-mobile-haptic', haptics ? 'on' : 'off');
      if (haptics) pulse();
    });
    vibration.id = 'rm-haptic';
    vibration.setAttribute('role', 'switch');
    vibration.setAttribute('aria-checked', String(haptics));
    const cache = row(prefs, 'inventory', t('缓存管理','快取管理','Cache management'), 'riic-mobile://cache/manage');
    cache.onclick = nativeHost ? null : e => {
      e.preventDefault();
      notice(t('请在安卓客户端中管理缓存','請在 Android 用戶端管理快取','Manage cache on Android'));
    };
    const help = group(t('帮助与关于', '說明與關於', 'Help & information'));
    const guide = row(help, 'guide', t('使用指南','使用指南','User guide'), () => openProfileGuide());
    guide.id = 'rm-open-guide';
    guide.setAttribute('aria-controls', 'rm-docs');
    row(help, 'history', t('更新日志','更新日誌','Changelog'), () => openMobilePanel('log')).id = 'rm-open-log';
    const update = row(help, 'update', t('更新中心','更新中心','Update center'), () => openMobilePanel('updates'));
    update.id = 'rm-open-updates';
    const badge = document.createElement('small');
    badge.textContent = 'v' + (uiVersion || appVersion || '');
    find('.rm-caption', update).append(badge);
    row(help, 'about', t('关于我们','關於我們','About us'), '/about');
  }

  // The release-note generator reads these same entries without running page scripts.
  function mobileHistory() {
    return [
      ["1.5.9","2026-12-27",[
        ["新增","终末地自动和手动排班通过校验后，打开「详细报告 → 排班图 → 换班清单」，可按时间逐项勾选、撤销清除、复制核对进度。关闭预览后清空勾选。"],
        ["优化","终末地排班图围绕点按的工位放大，按返回先缩小。查看技能 Wiki 时切页或旋转屏幕，尽量停在原来的干员。"],
        ["修复","终末地回放连续点按前进或后退会累计跳转。小屏大字可看全采样间隔，英文提示与按钮名称一致。"],
        ["修复","终末地读档异常时，拦住空白配置导出和覆盖。存储空间不足或其他页面修改了存档时，保留当前草稿，方便导出或重试。"],
        ["优化","明日方舟长排班滚动更顺畅，横竖屏切换和返回自动、手动排班时保留阅读位置。"],
        ["修复","明日方舟手动选人时，房间和技能筛选加载较慢也会显示已选条件，清空按钮保留完整点按区域。"],
        ["修复","明日方舟导出时切页可能保存白图，长图底部也可能留白过多。关闭干员图片时保留预加载偏好，设置保存失败会提示。"],
        ["优化","明日方舟断网启动时可直接切到终末地。恢复联网后重试连接，下载更新时显示已接收的文件大小。"],
        ["修复","优先使用主站且没找到新版时会再查 GitHub。更新源版本落后时给出提示。从终末地应用界面更新前先检查网络和草稿。"]
      ]],
      ["1.5.8","2026-12-27",[
        ["新增","首次打开可选择游戏。终末地内置干员名单、自动排班、手动排班、模拟回放和技能 Wiki，离线也能使用。"],
        ["新增","终末地可导出名单、配置和排班。导入前先看变更，支持仅补充、合并或替换，离开页面前可以撤销。"],
        ["新增","终末地自动和手动排班通过校验后，可从「详细报告」保存排班图、复制换班时间和干员名单。"],
        ["新增","终末地模拟回放可点图定位、按小时跳转，并在本次使用中继续上次进度。改动排班或模拟参数后重新计算。"],
        ["优化","终末地自动与手动排班可快速定位设施。编辑名单时，移除已排班干员会先提示受影响的工位。"],
        ["优化","森空岛同步可能覆盖本机调整时，可先核对变更、导出配置，或只看角色和仓库。退出森空岛账号前增加确认。"],
        ["修复","终末地遇到无法完整识别的旧存档会暂停自动保存。备份原档后可恢复可识别的名单、设施和排班。"],
        ["优化","技能 Wiki 保留筛选和阅读位置。森空岛离线时可转入本机名单，联网后再同步。"],
        ["修复","切换账号时暂停森空岛操作。旧账号的确认框和未完成的恢复请求不再影响新账号。"],
        ["优化","终末地切换游戏或按系统返回离开时，会先检查本机存档。遇到存档冲突可先导出草稿，再确认重新读取。"],
        ["优化","两款游戏都可手动查看手机版更新日志。调整浅色卡片、横屏、窄屏和大字号显示。离线指南图片无损压缩，安装包缩小约 6 MB。"],
        ["修复","明日方舟夜间导出的排班长图可完整显示末尾设施。大字号下选人列表可完整显示较长的干员名。"],
        ["修复","明日方舟修复小屏干员头像重叠、设施按钮被裁切和部分返回操作。旧版安卓不再把加载失败的图标计入已加载。"],
        ["修复","游戏切换失败时可回到原页面。系统在选取文件期间回收应用后，导出可继续，导入会提示重新选择。"]
      ]],
      ["1.5.7","2026-12-27",[["新增","从「我的」切换到终末地，使用自动排班、手动排班、技能 Wiki 和森空岛同步。"]]],
      ["1.5.6","2026-12-27",[
        ["新增","更新中心可查看版本和选择优先下载源。手机版日志支持离线阅读。"],
        ["新增","缓存管理和轻触振动开关。清理资源缓存保留登录、排班和 Box。"],
        ["优化","排班显示当前设施，切班尽量保持阅读位置。图标仅在非计费 Wi-Fi 下预加载。"],
        ["修复","保存失败可重新选位置。启动断网恢复后自动重连一次，页面进程异常退出时尝试恢复。"]
      ]],
      ["1.5.5","2026-12-27",[["优化","改善技能文字、夜间提示和横屏触控区域。"]]],
      ["1.5.4","2026-12-27",[["修复","提高练卡建议、账号体检、重试按钮和无人机开关的对比度。"]]],
      ["1.5.3","2026-12-27",[["优化","统一日间卡片、排班和森空岛的浅灰色界面。"]]],
      ["1.5.2","2026-12-27",[["新增","支持主站备用更新源、下载进度和安装包验证。"]]],
      ["1.5.1","2026-12-27",[["优化","改进启动进度和小屏排班，支持把排班图片保存到相册。"]]],
      ["1.5.0","2026-12-26",[["新增","内置图文指南和离线图标包。"]]],
      ["1.4.11","2026-12-21",[["修复","修复横屏头像重叠，优化 Box 和宿舍选人。"]]],
      ["1.4.10","2026-12-21",[["优化","改进干员筛选、排班详情和小屏返回操作。"]]],
      ["1.4.9","2026-12-21",[["优化","改进产物明细和抽卡统计的手机布局。"]]],
      ["1.4.8","2026-12-21",[["优化","改进侧栏、账号菜单和分层返回。"]]],
      ["1.4.7","2026-12-21",[["新增","增加本地使用统计看板。"]]],
      ["1.4.6","2026-12-21",[["优化","系统栏跟随主题，适配抽卡、库存和 Mower。"]]],
      ["1.4.5","2026-12-21",[["优化","调整排班配置、心情回放和作业图。"]]],
      ["1.4.4","2026-12-21",[["新增","支持切班和设施定位。"]]],
      ["1.4.3","2026-12-21",[["新增","适配森空岛背包和基建。"]]],
      ["1.4.2","2026-12-21",[["新增","加入森空岛概览和账号管理。"]]],
      ["1.4.1","2026-12-21",[["新增","适配账号体检、养成工具、公招和技能 Wiki。"]]],
      ["1.4.0","2026-12-21",[["新增","支持检查更新和签名界面包。"]]],
      ["1.3.2","2026-12-21",[["优化","适配登录、注册和找回密码。"]]],
      ["1.3.1","2026-12-21",[["优化","改进设置页、开关和说明折叠。"]]],
      ["1.3.0","2026-12-21",[["新增","适配关于、文档、更新日志和协议页。"]]],
      ["1.2.2","2026-12-21",[["优化","班次标签吸顶，返回优先关闭搜索和详情。"]]],
      ["1.2.1","2026-12-21",[["优化","默认折叠排班摘要，保留匹配率和详情入口。"]]],
      ["1.2.0","2026-12-21",[["新增","加入常用设置、夜间模式和使用指南入口。"]]],
      ["1.1.0","2026-12-21",[["新增","加入手机排班导航和个人信息页。"]]],
      ["1.0.0","2026-12-21",[["新增","Android 轻量客户端，支持打开工作台和导出文件。"]]]
    ];
  }

  let websiteLog, returnLog;
  function logPosition() {
    const body = find('.rm-mobile-body', mobilePanel);
    return {
      versions: Array.from(body.querySelectorAll('details')).filter(d => d.open).map(d => d.dataset.version),
      top: body.scrollTop, center: mobilePanel.hasAttribute('data-from-center')
    };
  }
  function logTabs(website) {
    const tabs = document.createElement('nav');
    tabs.className = 'rm-log-tabs';
    const mobile = document.createElement('button');
    mobile.textContent = t('手机版','手機版','Mobile');
    mobile.onclick = () => { if (website) openMobilePanel('log', websiteLog); };
    const site = document.createElement('a');
    site.textContent = t('网站','網站','Website');
    site.href = '/changelog';
    if (website || location.pathname === '/changelog') {
      site.onclick = e => {
        e.preventDefault();
        if (mobilePanel) { websiteLog = logPosition(); closeMobilePanel(); }
      };
    } else site.onclick = () => {
      if (!profile.hidden) {
        try { history.replaceState({...history.state, riicMobileProfile: page, riicMobileScroll: profile.scrollTop,
          riicMobileLog: logPosition()}, ''); } catch {}
      }
    };
    (website ? site : mobile).setAttribute('aria-current','page');
    tabs.append(mobile, site);
    return tabs;
  }

  function closeMobilePanel() {
    if (!mobilePanel) return false;
    const panel = mobilePanel;
    mobilePanel = null;
    panel.close();
    panel.remove();
    return true;
  }

  function openMobilePanel(mode, resume) {
    const fromCenter = mode === 'log' && (mobilePanel?.dataset.mode === 'updates' || resume?.center === true);
    closeMobilePanel();
    const panel = mobilePanel = document.createElement('dialog');
    panel.id = 'rm-mobile-panel';
    panel.dataset.mode = mode;
    if (fromCenter) panel.setAttribute('data-from-center', '');
    panel.setAttribute('aria-labelledby', 'rm-mobile-title');
    const add = (parent, tag, label) => {
      const el = document.createElement(tag);
      if (label != null) el.textContent = label;
      parent.append(el);
      return el;
    };
    const header = add(panel,'header');
    const backButton = add(header,'button');
    backButton.innerHTML = icon('arrow');
    backButton.ariaLabel = t('返回','返回','Back');
    backButton.onclick = () => fromCenter ? openMobilePanel('updates') : closeMobilePanel();
    panel.oncancel = event => { event.preventDefault(); backButton.click(); };
    add(header,'h2',mode === 'log' ? t('更新日志','更新日誌','Changelog') : t('更新中心','更新中心','Update center')).id = 'rm-mobile-title';
    if (mode === 'log' && !localGuide) {
      // Switching tabs must not first scroll the reader back to its start.
      panel.setAttribute('data-site-tabs', '');
      panel.append(logTabs(false));
    }
    const body = add(panel,'div');
    body.className = 'rm-mobile-body';
    if (mode === 'log') {
      add(body,'small',t('按版本记录日期排列，含本地构建。','按版本記錄日期排列，含本機版本。','Build dates include local builds. Notes in Chinese.'));
      for (const [number,date,notes] of mobileHistory()) {
        const entry = add(body,'details');
        const active = number === (uiVersion || appVersion);
        entry.dataset.version = number;
        entry.open = Array.isArray(resume?.versions) ? resume.versions.includes(number) : active;
        const summary = add(entry,'summary');
        add(summary,'strong','v' + number);
        if (active) add(summary,'b',t('当前','目前','Current'));
        add(summary,'time',date);
        for (const [kind,text] of notes) {
          const line = add(entry,'p');
          add(line,'b',kind);
          add(line,'span',text);
        }
      }
    } else {
      const versionCard = add(body,'section');
      versionCard.className = 'rm-build';
      add(versionCard,'small','RIIC  /  ANDROID');
      add(versionCard,'strong','v' + (appVersion || '—'));
      add(versionCard,'span',t('当前界面','目前介面','Interface') + '  v' + (uiVersion || appVersion));
      const checks = add(body,'section');
      add(checks,'h3',t('优先下载源','優先下載來源','Preferred source'));
      const source = add(checks,'select');
      source.ariaLabel = checks.firstChild.textContent;
      for (const [value,label] of [['auto',t('自动','自動','Automatic')],['github','GitHub'],['site',t('国内主站','國內主站','Main site')]]) {
        add(source,'option',label).value = value;
      }
      add(checks,'small',t('检查时保存偏好。连接或验证失败会尝试另一个来源。','檢查時儲存偏好。連線或驗證失敗會嘗試另一個來源。','Checking saves your preference. Falls back if connection or verification fails.'));
      const status = add(checks,'p');
      status.id = 'rm-check-result';
      status.setAttribute('role','status');
      const link = add(checks,'a',t('检查更新','檢查更新','Check for updates'));
      link.id = 'rm-check-link';
      source.value = sourceChoice;
      source.onchange = () => {
        sourceChoice = source.value;
        link.href = 'riic-mobile://updates/check' + (source.value === 'auto' ? '' : '/' + source.value);
      };
      source.onchange();
      link.onclick = event => {
        if (pendingCheck) { event.preventDefault(); return; }
        if (!nativeHost) {
          event.preventDefault();
          updateResult(t('请在安卓客户端中检查更新','請在 Android 用戶端檢查更新','Check in the Android app'));
          return;
        }
        pendingCheck = true;
        checkTimer = setTimeout(() => updateResult(t('检查超时，请重试','檢查逾時，請重試','Timed out. Retry.')), 60000);
        reflectCheck();
      };
      reflectCheck();
      add(body,'button',t('查看更新日志','檢視更新日誌','View changelog')).onclick = () => openMobilePanel('log');
    }
    document.body.append(panel);
    panel.showModal();
    if (Number.isFinite(resume?.top)) body.scrollTop = resume.top;
  }

  function reflectCheck() {
    const status = find('#rm-check-result');
    if (!status) return;
    status.textContent = pendingCheck ? t('正在检查…','正在檢查…','Checking…') :
      lastCheck || t('尚未手动检查','尚未手動檢查','No manual check yet');
    status.setAttribute('aria-busy', String(pendingCheck));
    find('select', mobilePanel).disabled = pendingCheck;
    find('#rm-check-link').setAttribute('aria-disabled', String(pendingCheck));
  }
  function updateResult(message, latest, source, languages) {
    if (Array.isArray(languages) && languages.length === 3) message = t(...languages);
    clearTimeout(checkTimer);
    pendingCheck = false;
    lastCheck = [message, latest && t('源版本','來源版本','Source version') + ' v' + latest,
      source === 'SITE' ? t('国内主站','國內主站','Main site') : source === 'GITHUB' ? 'GitHub' : ''].filter(Boolean).join(' · ');
    reflectCheck();
    return Boolean(find('#rm-check-result')?.getClientRects().length);
  }

  function reflectTheme() {
    if (!localGuide) find('#rm-dark-switch', options)?.setAttribute('aria-checked', String(root.classList.contains('dark')));
    // Keep the reader, its scroll position and any enlarged image in place.
    if (!docsView.hidden) {
      for (const img of surface.querySelectorAll('img[data-rm-guide-file]')) setGuideImage(img, img.dataset.rmGuideFile);
    }
  }

  function offlineIcons(status) {
    const changed = status !== offlineStatus;
    offlineStatus = status;
    if (changed && (status === 'on' || status === 'off') && !find('#rm-offline-state', options)) renderOptions();
    const badge = find('#rm-offline-state', options);
    if (badge) badge.textContent = status === 'on' ? t('已开启','已開啟','On') :
      status === 'off' ? t('已关闭','已關閉','Off') : t('未内置','未內建','Unavailable');
    if (!changed) return;
    if (status === 'on') {
      coreQueued = false;
      highIconQueue.length = 0;
      lowIconQueue.length = 0;
      queuedIcons.clear();
    }
    if (!loginDialog && preloadEnabled && siteImagesEnabled()) {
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
  function restoreIconHistory() {
    rememberedIcons.clear();
    try {
      const saved = JSON.parse(localStorage.getItem(ICON_CACHE_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return;
      for (const [k, v] of Object.entries(saved)) {
        if (normalizeIconUrl(v)?.path === k) rememberedIcons.set(k, v);
      }
    } catch {}
  }
  if (preloadEnabled && siteImagesEnabled()) restoreIconHistory();
  const warmedIcons = new Set();
  const queuedIcons = new Set();
  const inFlight = new Map();
  function wifiReady() {
    return nativeHost ? wifi : navigator.connection?.type === 'wifi';
  }
  function cancelPreloads() {
    for (const abort of Array.from(inFlight.values())) abort();
  }
  function stopIconQueue() {
    cancelPreloads();
    highIconQueue.length = lowIconQueue.length = 0;
    queuedIcons.clear();
    clearTimeout(preloadTimer);
    clearTimeout(imageScanTimer);
    clearTimeout(persistIconsTimer);
    persistIconsTimer = preloadTimer = imageScanTimer = 0;
    rememberedIcons.clear();
    coreQueued = false;
  }
  function clearIconHistory() {
    stopIconQueue();
    warmedIcons.clear();
    try { localStorage.removeItem(ICON_CACHE_KEY); } catch {}
    reflectPreload();
  }
  function network(available) {
    wifi = available === true;
    networkChanged();
  }
  const highIconQueue = [];
  const lowIconQueue = [];
  let activePreloads = 0, preloadTimer = 0, persistIconsTimer = 0, scrollingUntil = 0, coreQueued = false;
  let lastDomScan = 0, loginDialog = null;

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
  function canPreload() { return wifiReady() && canLoadImages(); }
  function canLoadImages() {
    return preloadEnabled && !document.hidden && !keyboardOpen && !loginDialog?.isConnected &&
      navigator.onLine !== false && !slowNetwork() && siteImagesEnabled();
  }
  function reflectPreload() {
    const rowEl = find('#rm-preload-switch', options);
    const badge = find('#rm-preload-state', options);
    const images = siteImagesEnabled();
    const active = preloadEnabled && images;
    if (rowEl) {
      rowEl.setAttribute('aria-checked', String(active));
      rowEl.setAttribute('aria-disabled', String(!images));
    }
    if (badge) {
      const status = !images ? t('图片已关','圖片已關','Images off') :
        !preloadEnabled ? t('已关闭','已關閉','Off') :
        navigator.onLine === false ? t('离线暂停','離線暫停','Offline') :
        slowNetwork() ? t('省流暂停','省流暫停','Paused') :
        !wifiReady() ? t('等待 Wi-Fi','等待 Wi-Fi','Waiting for Wi-Fi') :
        warmedIcons.size ? t('已加载 ' + warmedIcons.size + ' 张','已載入 ' + warmedIcons.size + ' 張', warmedIcons.size + ' loaded') :
        t('已开启','已開啟','On');
      if (badge.textContent !== status) badge.textContent = status;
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
    if (!preloadEnabled || !siteImagesEnabled()) return;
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
    if (warmedIcons.has(norm.url) || queuedIcons.has(norm.url) || inFlight.has(norm.url)) return;
    queuedIcons.add(norm.url);
    (priority ? highIconQueue : lowIconQueue).push(norm);
    schedulePreload(priority ? 40 : 180);
  }
  function queueBaseIcons() {
    if (coreQueued) return;
    coreQueued = true;
    if (offlineStatus !== 'on') {
      // A known revision can be older than the 48 most recent images.
      for (const raw of CORE_ICONS) queueIcon(rememberedIcons.get(encodeURI(raw)) || raw, false, false);
    }
    const saved = Array.from(rememberedIcons.values()).slice(-48).reverse();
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
    // Login, IME, app visibility and network changes wake the queue directly.
    // Only scrolling needs a timer, once the last scroll event has settled.
    if ((!highIconQueue.length && !lowIconQueue.length) || !canPreload()) return;
    const delay = scrollingUntil - Date.now();
    if (delay > 0) { schedulePreload(delay); return; }
    while (activePreloads < 2 && (highIconQueue.length || lowIconQueue.length)) {
      const item = highIconQueue.length ? highIconQueue.shift() : lowIconQueue.shift();
      queuedIcons.delete(item.url);
      if (warmedIcons.has(item.url)) continue;
      const latest = rememberedIcons.get(item.path);
      if (latest && latest !== item.url) continue;
      if (typeof Image !== 'function') { warmedIcons.add(item.url); continue; }
      activePreloads++;
      const img = new Image();
      img.decoding = 'async';
      img.fetchPriority = 'low';
      img.referrerPolicy = 'no-referrer';
      let done = false;
      const finish = (ok, cancelled = false) => {
        if (done) return;
        done = true;
        clearTimeout(guard);
        inFlight.delete(item.url);
        img.onload = img.onerror = null;
        if (cancelled) img.removeAttribute?.('src');
        activePreloads = Math.max(0, activePreloads - 1);
        if (ok) {
          warmedIcons.add(item.url);
          if (!profile.hidden) reflectPreload();
        } else if (!cancelled && rememberedIcons.get(item.path) === item.url) {
          rememberedIcons.delete(item.path);
          if (!persistIconsTimer) persistIconsTimer = setTimeout(flushRememberedIcons, 2000);
        }
        if (highIconQueue.length || lowIconQueue.length) schedulePreload(25);
      };
      const abort = () => finish(false, true);
      inFlight.set(item.url, abort);
      const guard = setTimeout(abort, 12000);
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
    const allow = preloadEnabled && siteImagesEnabled();
    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      if (!img.decoding || img.decoding === 'auto') img.decoding = 'async';
      if (allow) queueIcon(img.getAttribute('src'), priority, true);
    }
  }
  function setPreloadEnabled(enable) {
    preloadEnabled = !!enable;
    saveSwitch(PRELOAD_KEY, preloadEnabled ? 'on' : 'off');
    if (!preloadEnabled || !siteImagesEnabled()) stopIconQueue();
    else {
      restoreIconHistory();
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
        if (!preloadEnabled || !siteImagesEnabled()) return;
        for (const entry of list.getEntries()) {
          if (![200,304].includes(entry.responseStatus)) continue;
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
    if (img?.tagName !== 'IMG' || !preloadEnabled || !siteImagesEnabled()) return;
    const norm = normalizeIconUrl(img.currentSrc || img.getAttribute('src'));
    if (!norm) return;
    warmedIcons.add(norm.url);
    rememberIcon(norm);
  }, true);
  function imagesChanged() {
    if (!siteImagesEnabled()) stopIconQueue();
    else if (preloadEnabled) {
      if (!rememberedIcons.size) restoreIconHistory();
      coreQueued = false;
      queueBaseIcons();
      schedulePreload(250);
    }
    reflectPreload();
  }
  window.addEventListener('riic-user-settings-change', imagesChanged);
  window.addEventListener('storage', event => {
    if (event.key === SITE_SETTINGS_KEY) imagesChanged();
  });
  let noticeTimer;
  function pulse() {
    if (!haptics || document.hidden) return;
    try { navigator.vibrate?.(10); } catch { /* Optional on older WebViews. */ }
  }
  function saveSwitch(key, value) {
    try { localStorage.setItem(key, value); }
    catch { notice(t('无法保存，仅本次生效','無法儲存，僅本次生效','Could not save. Applies to this session only.')); }
  }
  function notice(text, exporting = false) {
    let msg = find('#rm-feedback');
    if (!msg) {
      msg = document.createElement('div');
      msg.id = 'rm-feedback';
      msg.setAttribute('role','status');
      document.body.append(msg);
    }
    msg.textContent = text;
    msg.toggleAttribute('data-rm-export', exporting);
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => msg.remove(), 3400);
  }
  function exportNotice() {
    notice(t('正在导出图片，请稍候','正在匯出圖片，請稍候','Exporting image…'), true);
  }
  function guardExportNavigation(event) {
    // The exporter snapshots the live board after the image module loads.
    // Opening Me hides it (a blank PNG); navigation detaches it altogether.
    if (lockedViews.size && event.target.closest?.(
      '#rm-me,#rm-mode [data-mode="manual"],[data-skland-account-control],[data-primary-navigation-page],' +
      '[data-game-switcher],[data-sidebar-account-trigger],[data-docs-link],a[role="menuitem"][href]')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      exportNotice();
    }
  }
  // Base UI can open the game menu on pointerdown, before click is dispatched.
  document.addEventListener('pointerdown', guardExportNavigation, true);
  document.addEventListener('click', guardExportNavigation, true);
  document.addEventListener('click', event => {
    if (event.isTrusted && event.target.closest?.('#rm-nav button, #rm-mode button, #rm-options .rm-row:not(#rm-haptic), [data-shift-tabs] [role="tab"], #rm-mobile-panel :is(button,summary)')) pulse();
  }, true);
  function networkChanged() {
    if (!wifiReady() || slowNetwork() || navigator.onLine === false) cancelPreloads();
    reflectPreload();
    if (canPreload()) schedulePreload(250);
  }
  window.addEventListener('online', () => {
    networkChanged();
    notice(t('网络已恢复','網路已恢復','Back online'));
    if (!profile.hidden && !document.hidden) refresh();
  });
  window.addEventListener('offline', () => {
    networkChanged();
    checkingSkland?.abort();
    checkingSkland = null;
    if (!profile.hidden && find('.rm-wait', info)) refresh();
    notice(t('网络已断开，请保留当前编辑','網路已中斷，請保留目前編輯','Offline. Keep your edits open.'));
  });
  navigator.connection?.addEventListener?.('change', networkChanged);
  // Mobile sidebars are unmounted while closed. Check the site's public feature
  // flags once if there is no visible Skland control, without requesting player data.
  async function checkSkland() {
    if (page === 'skland' || page === 'gacha' || find('[data-skland-account-control],[data-primary-navigation-page="skland"]')) {
      sklandAvailable = true;
    } else if (sklandAvailable === undefined && !checkingSkland) {
      const cancel = checkingSkland = new AbortController();
      const timer = setTimeout(() => cancel.abort(), 5000);
      try {
        const res = await fetch('/api/readiness', {credentials:'omit', signal:cancel.signal});
        if (!res.ok) return;
        const body = await res.json();
        // A disabled feature omits skland. A temporary outage still has a status page.
        if (cancel === checkingSkland && body?.success && body.data && !sklandAvailable)
          sklandAvailable = typeof body.data.skland?.available === 'boolean';
      } catch { /* Keep the existing sidebar available offline. */ }
      finally { clearTimeout(timer); if (cancel === checkingSkland) checkingSkland = null; }
    }
    const links = find('#rm-skland-links', options);
    if (links) links.parentElement.hidden = !sklandAvailable;
    restoreProfileScroll();
  }
  const sklandSelector = '[data-skland-page],[data-skland-view-tabs],[data-skland-account-select],main,[role="status"],[data-skland-compact-layout],#overview-recruit-title';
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
    for (const panel of area.querySelectorAll('[data-skland-page] [role="tabpanel"]')) {
      panel.toggleAttribute('data-rm-overview', !!find('#overview-recruit-title', panel));
    }
    const inventory = find('[data-skland-page] [role="tabpanel"] > main', area);
    if (inventory) bindInventory(inventory);
    const rooms = find('[data-skland-compact-layout]', area);
    if (rooms) bindRooms(rooms);
    const header = find('[data-skland-page] > header', area);
    const actions = header && find('[data-status-center-actions]', header);
    const identity = header && find('[data-status-center-identity]', header);
    header?.toggleAttribute('data-rm-player', !!identity);
    if (!actions || !identity || !find('[data-skland-account-select]', actions)) {
      header?.removeAttribute('data-rm-folded');
      return;
    }
    let manage = find('#rm-skland-manage', identity);
    if (!manage) {
      manage = toolButton('rm-tool-toggle', 'sliders', '', () => {
        const expand = manage.getAttribute('aria-expanded') !== 'true';
        manage.setAttribute('aria-expanded', String(expand));
        header.toggleAttribute('data-rm-folded', !expand);
      });
      manage.id = 'rm-skland-manage';
      manage.setAttribute('aria-expanded', 'false');
      identity.append(manage);
    }
    if (!actions.id) actions.id = 'rm-skland-accounts';
    header.toggleAttribute('data-rm-folded', manage.getAttribute('aria-expanded') !== 'true');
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
    const heading = find(':scope > div > header h1', main);
    function showCount(text) {
      if (!heading) return;
      let count = find('.rm-stock-count', main);
      if (!count) {
        count = document.createElement('span');
        count.className = 'rm-stock-count';
        count.setAttribute('aria-live','polite');
        heading.parentElement.append(count);
      }
      heading.parentElement.toggleAttribute('data-rm-count', !!text);
      count.hidden = !text;
      if (count.textContent !== text) count.textContent = text;
    }
    function filterItems() {
      clear.hidden = !search.value;
      if (!content.hasAttribute('data-rm-stock-ready')) return;
      const query = search.value.trim().toLocaleLowerCase();
      let matches = 0, manual = 0;
      for (const group of content.querySelectorAll('[data-rm-stock]')) {
        const selected = content.dataset.rmGroup === 'all' || group.dataset.rmStock === content.dataset.rmGroup;
        let count = 0;
        // The website already searches materials, but keeps manual fields and
        // common resources in the list. Only narrow those by the displayed name.
        for (const item of group.querySelectorAll(':scope > .grid > div')) {
          const field = find('input[inputmode="numeric"]', item);
          const fixed = query && (group.dataset.rmStock === 'resources' || field);
          const name = fixed && find('.break-words', item);
          const hide = name && !name.textContent.toLocaleLowerCase().includes(query);
          item.toggleAttribute('data-rm-manual', !!field);
          item.toggleAttribute('data-rm-filtered', !!hide);
          if (!hide && selected && field) manual++;
          if (!hide) count++;
        }
        group.toggleAttribute('data-rm-filtered', !selected || !count);
        if (selected) matches += count;
      }
      // The site always offers editable estimates, even if no inventory was read.
      const unavailable = find(':scope > div.mt-5:not(.grid)', content);
      const noStock = find(':scope > div.py-16', content);
      const filtered = content.dataset.rmGroup !== 'all' || query;
      showCount(unavailable ? t('未读到库存','未讀到庫存','Not loaded') :
        noStock ? t('库存为空','庫存為空','Empty') :
        filtered ? t('显示 ' + matches + ' 项','顯示 ' + matches + ' 項', matches === 1 ? '1 result' : matches + ' results') : '');
      const hint = find('.rm-stock-hint', content);
      if (hint) {
        hint.hidden = !manual || !(filtered || unavailable || noStock);
        if (!hint.hidden) hint.textContent = t('可手填 ' + manual + ' 项，仅用于估算。','可手填 ' + manual + ' 項，僅用於估算。',
          manual === 1 ? '1 manual field for estimates only.' : manual + ' manual fields for estimates only.');
      }
      const empty = find('.rm-stock-empty', content);
      if (empty) {
        empty.hidden = matches > 0;
        empty.textContent = unavailable || noStock ? t('当前没有可手填的项目','目前沒有可手填的項目','No manual fields match') :
          t('没有符合条件的物品','沒有符合條件的物品','No matching items');
      }
    }
    const resources = find('[role="status"]', content)?.parentElement.parentElement;
    const categories = content.querySelectorAll(':scope > section');
    if (!resources || categories.length !== 3) {
      content.removeAttribute('data-rm-stock-ready');
      for (const node of content.querySelectorAll('.rm-stock-hint,.rm-stock-empty,.rm-skland-filters')) node.remove();
      showCount(t('读取中','讀取中','Loading'));
      return;
    }
    content.setAttribute('data-rm-stock-ready', '');
    resources.setAttribute('data-rm-resources', '');
    const choices = [
      ['resources', t('资源','資源','Funds')],
      ['materials', t('材料','材料','Items')],
      ['upgrades', t('模组等','模組等','Upgrades')],
      ['other', t('其他','其他','Other')]
    ];
    for (const group of resources.children) {
      if (find(':scope > h3', group)) group.dataset.rmStock = 'resources';
      group.toggleAttribute('data-rm-save-status', !!find('[role="status"]', group));
    }
    categories.forEach((group, i) => { group.dataset.rmStock = choices[i + 1][0]; });
    sklandFilters(content, resources, t('背包分类','背包分類','Inventory categories'), choices, filterItems);
    if (!find('.rm-stock-hint', content)) {
      const hint = document.createElement('p');
      hint.className = 'rm-stock-hint';
      resources.before(hint);
    }
    let empty = find('.rm-stock-empty', content);
    if (!empty) {
      empty = document.createElement('p');
      empty.className = 'rm-stock-empty';
      empty.setAttribute('aria-live', 'polite');
      categories[2].after(empty);
    }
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
  // A device preference only. The workbench still owns the result, notices,
  // queue state, MAA warnings and the dialog's focus/scroll cleanup.
  const popupKey = 'riic-mobile-schedule-popup';
  let showSchedulePopup = true;
  try { showSchedulePopup = localStorage.getItem(popupKey) !== 'off'; } catch {}
  root.toggleAttribute('data-rm-silent-schedule', !showSchedulePopup);
  function schedulePopupSetting(list) {
    let row = find('#rm-schedule-popup', list);
    if (!row) {
      row = document.createElement('button');
      row.type = 'button';
      row.className = 'rm-row';
      row.id = 'rm-schedule-popup';
      row.setAttribute('role', 'switch');
      row.setAttribute('aria-checked', String(showSchedulePopup));
      row.setAttribute('aria-labelledby', 'rm-popup-name');
      row.setAttribute('aria-describedby', 'rm-popup-help');
      row.innerHTML = '<span class="rm-symbol">' + icon('message') + '</span>' +
        '<span class="rm-caption"><span id="rm-popup-name"></span><small id="rm-popup-help"></small>' +
        '<small role="status" hidden></small></span><span class="rm-toggle" aria-hidden="true"></span>';
      row.onclick = () => {
        showSchedulePopup = !showSchedulePopup;
        root.toggleAttribute('data-rm-silent-schedule', !showSchedulePopup);
        row.setAttribute('aria-checked', String(showSchedulePopup));
        const status = find('[role="status"]', row);
        try {
          localStorage.setItem(popupKey, showSchedulePopup ? 'on' : 'off');
          status.hidden = true;
        } catch {
          status.textContent = t('无法保存，仅本次生效。','無法儲存，僅本次生效。','Could not save. Applies to this session only.');
          status.hidden = false;
        }
      };
      list.prepend(row);
    }
    const name = t('显示「排班已生成」弹窗','顯示「排班已生成」彈窗','Show “Schedule generated” dialog');
    const label = find('#rm-popup-name', row);
    if (label.textContent !== name) {
      label.textContent = name;
      find('#rm-popup-help', row).textContent = t(
        '只影响这台手机。关闭后仍显示排班进度、错误和 MAA 识别提醒。',
        '只影響這台手機。關閉後仍顯示排班進度、錯誤和 MAA 辨識提醒。',
        'Only on this device. Progress, errors and MAA warnings stay visible.');
    }
  }
  function dismissSchedulePopup() {
    if (showSchedulePopup || !find('[data-schedule-notice-pending]')) return;
    for (const dialog of document.querySelectorAll('[role="dialog"][data-slot="dialog-content"]')) {
      if (dialog.hasAttribute('data-closed') || dialog.hasAttribute('data-ending-style') || dialog.hasAttribute('data-rm-silent-notice') ||
          find('input,select,textarea,form,[role="alert"]', dialog)) continue;
      const heading = find('[data-slot="dialog-title"]', dialog)?.textContent.trim();
      if (heading !== '排班已生成' && heading !== 'Schedule generated') continue;
      const close = find('[data-slot="dialog-footer"] [data-slot="dialog-close"]', dialog);
      if (!close || close.disabled) continue;
      // Closing can otherwise play a full-opacity exit animation. Keep the
      // website in charge of unmounting, focus restoration and scroll unlock.
      dialog.setAttribute('data-rm-silent-notice', '');
      close.click();
      requestAnimationFrame(() => {
        if (dialog.isConnected && !dialog.hasAttribute('data-closed') && !dialog.hasAttribute('data-ending-style')) {
          dialog.removeAttribute('data-rm-silent-notice');
        }
      });
      return;
    }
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
      if (group.dataset.settingsGroup === 'scheduling') schedulePopupSetting(list);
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
    if (originPage) returnLog = history.state.riicMobileLog;
    if (originPage && Number.isFinite(history.state?.riicMobileScroll)) profileScroll = history.state.riicMobileScroll;
    restoring = !!originPage;
  }
  function clearReturnMarker() {
    if (!history.state?.riicMobileProfile) return;
    const {riicMobileProfile, riicMobileScroll, riicMobileLog, ...state} = history.state;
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
    if (page === 'docs' || profileGuide) host = docsHeader;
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

  // Leave the site's existing links mounted and preserve their event handlers.
  // Consent forms and account dialogs are never treated as page footers.
  function foldSiteLinks(footer, reset = false) {
    if (!footer || !find('a[href="/terms"]', footer) || !find('a[href="/privacy"]', footer)) return;
    let button = find('.rm-site-toggle', footer);
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'rm-site-toggle';
      button.innerHTML = '<span></span>' + icon('chevron');
      button.setAttribute('aria-expanded', 'false');
      button.onclick = () => {
        const open = button.getAttribute('aria-expanded') !== 'true';
        button.setAttribute('aria-expanded', String(open));
        if (open) requestAnimationFrame(() => {
          if (footer.isConnected) footer.scrollIntoView({block:'nearest', behavior:'instant'});
        });
      };
      footer.prepend(button);
      footer.classList.add('rm-site-links');
    } else if (reset) button.setAttribute('aria-expanded', 'false');
    const name = t('服务条款、隐私与关于','服務條款、隱私與關於','Terms, privacy & about');
    if (button.firstElementChild.textContent !== name) button.firstElementChild.textContent = name;
  }

  // Standalone mobile user guide taking over /docs so instructions always
  // match the Android phone layout without desktop screenshots or shortcuts.
  function guideCatalog() {
    const DOC_GROUPS = [
      {id: 'start', title: ['快速上手', '快速上手', 'Getting started']},
      {id: 'schedule', title: ['排班操作', '排班操作', 'Scheduling']},
      {id: 'tools', title: ['常用工具', '常用工具', 'Tools']},
      {id: 'faq', title: ['设置与答疑', '設定與解答', 'Settings & help']}
    ];
    const saveFolder = {
      title: ['另存到文件夹', '另存到資料夾', 'Save to a folder'],
      body: ['点「选择文件夹」，选好位置，再点「保存」。', '點「選擇資料夾」，選好位置，再點「儲存」。', 'Tap Choose folder, pick a location, then tap Save.'],
      queries: ['改名', '重命名', '选择文件夹', '选文件夹', '另存', '自选位置', '保存位置', '文件夹', '選擇資料夾', '重新命名', '資料夾', 'folder', 'rename', 'choose folder']
    };
    const exportRange = {
      title: ['按钮显示「维护中」？', '按鈕顯示「維護中」？', 'Under maintenance?'],
      body: ['在「我的」里打开「排班与导出」，把「导出图片范围」改成「一班」。', '在「我的」裡開啟「排班與匯出」，把「匯出圖片範圍」改成「一班」。', 'In Me, open Schedule & export and set the image range to One shift.'],
      queries: ['维护中', '维护中怎么办', '导出图片显示维护中', '导出维护中', '导出图片范围', '全班', '全部班次', '維護中', '匯出圖片範圍', 'under maintenance', 'maintenance', 'all shifts'],
      action: {href: '/settings#riic-mobile-scheduling', label: ['去设置导出范围', '前往設定匯出範圍', 'Open export settings']}
    };
    const DOC_ARTICLES = [
      {
        id: 'first-import', group: 'start',
        title: ['3 步完成首次配置与排班', '3 步完成首次配置與排班', '3-step box & layout setup'],
        summary: ['选好干员和基建布局，就能生成第一份排班。', '選好幹員和基建配置，就能產生第一份排班。', 'Import your operators, pick a layout, and generate your first plan on mobile.'],
        keywords: 'box setup 首次 导入 配置 布局 电力 手动 批量',
        steps: [
          ['登录并完成验证，点「自动排班」顶部的「配置 Box 与布局」。', '登入並完成驗證，點「自動排班」頂部的「配置 Box 與佈局」。', 'Sign in and complete verification if prompted. Tap Box & Layout at the top of Auto Schedule.'],
          ['用森空岛或 MAA 导入干员。也可以手动选好干员和练度，点「使用这份 Box」。', '用森空島或 MAA 匯入幹員。也可以手動選好幹員和練度，點「使用這份 Box」。', 'Choose Skland, MAA or manual selection. For manual entry, select your operators, check their levels and apply the Box.'],
          ['核对布局和设施等级。按提示调整电力或换班设置，再点「生成排班」。', '確認佈局和設施等級。依提示調整電力或換班設定，再點「生成排班」。', 'Review the layout and facility levels. Resolve any power or shift warnings, finish setup and tap Generate Schedule.']
        ],
        tip: ['想改练度或自己排班，点「调整方案」。', '想改練度或自己排班，點「調整方案」。', 'Use "Adjust plan" after solving to tweak operator promotion levels or jump directly into Manual editing.'],
        action: {href: '/', label: ['打开自动排班', '開啟自動排班', 'Open Auto Schedule']},
        related: ['sample-plan', 'skland-sync', 'maa-import', 'faq-box']
      },
      {
        id: 'sample-plan', group: 'start',
        title: ['免登录体验示例排班', '免登入體驗範例排班', 'Try a sample schedule without signing in'],
        summary: ['还没导入干员？先用示例试一遍。', '還沒匯入幹員？先用範例試一次。', 'Explore the workflow using the website’s sample roster. The operators and output shown here are examples.'],
        keywords: '免登录 未登录 体验 试用 入门任务 全角色 全干员 例子 demo guest anonymous trial',
        steps: [
          ['在排班页点左上角菜单，打开侧栏底部的「入门任务」。', '在排班頁點左上角選單，開啟側欄底部的「入門任務」。', 'Open the menu at the top left of Schedule and tap the onboarding checklist near the bottom of the sidebar.'],
          ['滑到最下面，点「直接查看示例排班」。', '滑到最下面，點「直接查看範例排班」。', 'Scroll to the bottom of the checklist and tap the sample schedule button. Wait for the result.'],
          ['点班次看谁上岗，点「展开」看每天能产出多少。要用自己的干员，先登录再导入。', '點班次看誰上工，點「展開」看每天能產出多少。要用自己的幹員，先登入再匯入。', 'Switch shifts to see staffing or expand the plan to see daily output. Sign in and import your own Box before planning with your roster.']
        ],
        tip: ['已经登录、导入过干员或排过班，可能就看不到示例了。无需清除数据。', '已登入、匯入過幹員或排過班，可能就看不到範例了。無需清除資料。', 'The sample may be hidden if you are signed in or already have a roster or result. Keep your existing data.'],
        action: {href: '/', label: ['打开自动排班', '開啟自動排班', 'Open Auto Schedule']},
        related: ['production', 'first-import', 'schedule-popup']
      },
      {
        id: 'skland-sync', group: 'start',
        title: ['森空岛同步与角色切换', '森空島同步與角色切換', 'Skland sync & characters'],
        summary: ['在「我的」里同步游戏数据，或切换游戏角色。', '在「我的」裡同步遊戲資料，或切換遊戲角色。', 'Open Overview, Backpack, Base, and Pulls from Me and sync your active character.'],
        keywords: 'skland 森空岛 绑定 扫码 凭据 管理 角色 概览 背包 基建',
        steps: [
          ['点「我的」，在「森空岛」下面点「概览」。这里也能打开背包、基建和抽卡。', '點「我的」，在「森空島」下方點「概覽」。這裡也能開啟背包、基建和抽卡。', 'Open the Me tab and jump directly to Overview, Backpack, Base, or Pulls under Skland.'],
          ['第一次用，先按提示登录或绑定。想切换官服和 B 服角色或解绑，点「管理」。', '第一次使用時，先依提示登入或綁定。想切換角色或解除綁定，點「管理」。', 'Follow the on-screen sign-in or credential prompt. Tap Manage on the character card to switch characters or sign out.'],
          ['同步后，回到「配置 Box 与布局」的第 1 步，选刚同步的干员数据。', '同步後，回到「配置 Box 與佈局」的第 1 步，選剛同步的幹員資料。', 'After syncing, select Skland in Step 1 of Box & Layout to solve with your latest roster.']
        ],
        tip: ['网站没开通森空岛功能时，「我的」里会隐藏这些入口。', '網站未開通森空島功能時，「我的」裡會隱藏這些入口。', 'If Skland is disabled on the site, this section stays hidden. Android Back closes menus and panels layer by layer.'],
        action: {href: '/skland', label: ['前往森空岛', '前往森空島', 'Open Skland']},
        related: ['first-import', 'faq-box', 'gacha-analysis']
      },
      {
        id: 'maa-import', group: 'start',
        title: ['MAA / Mower 排班导入与导出', 'MAA / Mower 排班匯入與匯出', 'MAA & Mower import / export'],
        summary: ['导入干员和导入排班，用的是两个不同的入口。', '匯入幹員和匯入排班，使用的入口不同。', 'Choose the right import for an operator list or a schedule, then save your plan.'],
        keywords: 'maa mower json export import 文件 导出 导入 8mb 作业图',
        steps: [
          ['登录已验证的网站账号，在「配置 Box 与布局」的第 1 步点「MAA」，按提示导入干员数据。', '登入已驗證的網站帳號，在「配置 Box 與佈局」的第 1 步點「MAA」，依提示匯入幹員資料。', 'Sign in with a verified account, tap MAA in step 1 of Box & Layout and follow the prompts to import operators.'],
          ['在「手动排班」点「导入排班文件」。已经开始编辑的话，先打开「更多工具」。', '在「手動排班」點「匯入排班檔案」。已經開始編輯的話，先開啟「更多工具」。', 'To import a MAA or Mower schedule, select Import schedule file in Manual. If already editing, look under More tools.'],
          ['点「导出到 MAA」，选好位置再点「保存」。有多个周期就逐份保存。', '點「匯出到 MAA」，選好位置再點「儲存」。有多個週期就逐份儲存。', 'Tap Export to MAA, choose a folder, then tap Save. Save each cycle separately.']
        ],
        tip: ['导出的文件每份最多 8 MB。想保存排班图，点「导出图片」。', '匯出的檔案每份最多 8 MB。想儲存排班圖，點「匯出圖片」。', 'Each export can be up to 8 MiB. Tap Export image to save a picture of your schedule.'],
        action: {href: '/manual', label: ['打开手动排班', '開啟手動排班', 'Open Manual Schedule']},
        related: ['first-import', 'manual-schedule', 'save-image']
      },
      {
        id: 'first-schedule', group: 'schedule',
        title: ['切换排班、看产出和找房间', '切換排班、看產出和找房間', 'Switch shifts and find rooms'],
        summary: ['点班次旁的「设施」，可以直接跳到想看的房间。', '點班次旁的「設施」，可以直接跳到想看的房間。', 'Return to the top, expand the plan summary or jump straight to a room.'],
        keywords: '自动 排班 摘要 匹配率 产物 吸顶 设施 搜索 返回',
        steps: [
          ['竖屏时，点顶部的「自动排班」或「手动排班」切换。再点底部「排班」可回到页首。', '直向時，點頂部的「自動排班」或「手動排班」切換。再點底部「排班」可回到頁首。', 'In portrait, switch between Auto and Manual at the top. Tap the active Schedule tab again to scroll to the top.'],
          ['点方案右侧的「展开」看产出，再点方案标题看明细。', '點方案右側的「展開」看產出，再點方案標題看明細。', 'Tap Expand on the right of the summary. Tap the plan title for a breakdown of daily output.'],
          ['选好班次，点「设施」，再选房间。往下滑时，班次栏会留在顶部。', '選好班次，點「設施」，再選房間。往下滑時，班次列會留在頂部。', 'The shift bar stays visible as you scroll. Choose a shift, then use Rooms to jump to a facility.']
        ],
        tip: ['搜索房间时按返回键，就能清空搜索词，看到所有房间。', '搜尋房間時按返回鍵，就能清空搜尋詞，看到所有房間。', 'While searching rooms, pressing Android Back clears the search filter before navigating away.'],
        action: {href: '/', label: ['回到自动排班', '回到自動排班', 'Go to Auto Schedule']},
        related: ['room-products', 'production', 'manual-schedule', 'shifts']
      },
      {
        id: 'room-products', group: 'schedule',
        title: ['切换制造站配方和贸易站订单', '切換製造站配方與貿易站訂單', 'Change factory recipes and trading post orders'],
        summary: ['按设施编号找到房间，看高亮按钮确认当前配方或订单。', '依設施編號找到房間，看醒目顯示的按鈕確認目前配方或訂單。', 'Find a room by number and check its highlighted recipe or order.'],
        keywords: '定位设施 制造站 贸易站 贵金属 赤金 作战记录 源石碎片 龙门商法 开采协力 配方 订单 等待排班 製造站 貿易站 作戰記錄 龍門商法 開採協力 factory battle records gold originium shards LMD order',
        steps: [
          ['点「设施」，选「制造站」或「贸易站」。还没排班时，往下滑，点房间分组展开。', '點「設施」，選「製造站」或「貿易站」。還沒排班時，往下滑，點房間分組展開。', 'In the shift bar, tap Rooms and choose Factories or Trading Posts. Before your first schedule, scroll to the group and tap its heading if collapsed.'],
          ['找到要改的制造站，点想生产的物品。图中选的是「作战记录」。', '找到要調整的製造站，點想生產的物品。圖中選的是「作戰記錄」。', 'Check the factory number and tap a recipe. Factory 1 shows Battle Records in blue. The waiting message below means there is no schedule result yet.'],
          ['在贸易站点「龙门商法」或「开采协力」。亮起的就是当前订单。', '在貿易站點「龍門商法」或「開採協力」。亮起的就是目前訂單。', 'At a trading post, tap LMD Order or Originium Order. Both posts shown here have LMD Order selected. Switch shifts to review each room and its operators.']
        ],
        tip: ['看到「等待排班」，说明这个房间还没有排班结果。', '看到「等待排班」，表示這個房間還沒有排班結果。', '“Awaiting schedule” means this room has no schedule yet.'],
        action: {href: '/', label: ['查看自动排班', '查看自動排班', 'Open Auto Schedule']},
        related: ['first-schedule', 'production', 'shifts']
      },
      {
        id: 'production', group: 'schedule',
        title: ['查看基建收成与日产物明细', '查看基建收成與日產物明細', 'View daily base output'],
        summary: ['想知道每天能产出多少，展开方案就能看。', '想知道每天能產出多少，展開方案就能看。', 'Expand the plan for estimates and tap its title for a breakdown. Screenshots show the sample plan.'],
        keywords: '收益 收成 产量 产出 查看产出 查看產出 预计日产物 合成玉 经验 赤金 龙门币 无人机 详情 黑色 output LMD EXP',
        steps: [
          ['排班生成后，点「基建方案」右侧的「展开」。手动排班中点「产出与无人机」。', '排班產生後，點「基建方案」右側的「展開」。手動排班中點「產出與無人機」。', 'Tap Expand beside the base plan. In Manual, tap Output & drones.'],
          ['先看经验、龙门币和合成玉。赤金和源石碎片就在旁边，下面是无人机和换心情的安排。', '先看經驗、龍門幣和合成玉。赤金和源石碎片就在旁邊，下方是無人機和換心情的安排。', 'Check EXP, LMD and Orundum first. Pure Gold and Originium Shards sit beside their products. Drone and morale controls are below.'],
          ['点方案标题看「日产物」明细。按返回键关掉明细，再点「收起」折叠卡片。', '點方案標題看「日產物」明細。按返回鍵關閉明細，再點「收合」收起卡片。', 'Tap the expanded plan title to view the output breakdown. Press Back to close it, then Collapse to return to one row.']
        ],
        tip: ['这里显示的是预计产量。想看游戏里的基建状态，在「我的」里点森空岛下的「基建」。', '這裡顯示的是預計產量。想看遊戲裡的基建狀態，在「我的」裡點森空島下方的「基建」。', 'These are estimates. Check Me → Skland → Base for your synced in-game status.'],
        action: {href: '/', label: ['回到排班', '回到排班', 'Open Schedule']},
        related: ['room-products', 'shifts', 'schedule-popup', 'save-image']
      },
      {
        id: 'save-image', group: 'schedule',
        title: canSaveToAlbum ? ['把排班图保存到相册', '將排班圖儲存到相簿', 'Save a shift to your gallery']
          : ['保存排班图', '儲存排班圖', 'Save a shift image'],
        summary: ['每班存一张长图。', '每班存一張長圖。', 'Save each shift as a single image.'],
        format: 'PNG',
        keywords: '维护中 維護中 under maintenance 导出图片 保存图片 保存相册 存到相册 保存到手机 基建排班 排班图片 保存到相册 相簿 图库 图库里找不到 图片在哪 图片保存在哪 保存排班 导出长图 保存长图 下载排班图 下载图片 选文件夹 保存位置 找不到 截图 图片导出 一班 全部班次 儲存圖片 下載圖片 儲存相簿 相片 排班圖 匯出圖片 png export download save gallery album photos Pictures/RIIC',
        steps: [
          ['在「自动排班」里选好班次。', '在「自動排班」裡選好班次。', 'Choose a shift in Auto.'],
          ['点「导出图片」。', '點「匯出圖片」。', 'Tap Export image.'],
          canSaveToAlbum
            ? ['点「保存到相册」，就能在手机相册里看到排班图。', '點「儲存到相簿」，就能在手機相簿裡看到排班圖。', 'Tap Save to gallery to see your schedule in your photos.']
            : ['选好文件夹，点「保存」。', '選好資料夾，點「儲存」。', 'Choose a folder and tap Save.']
        ],
        extras: canSaveToAlbum ? [saveFolder, exportRange] : [exportRange],
        related: ['first-schedule', 'manual-schedule', 'maa-import']
      },
      {
        id: 'schedule-popup', group: 'schedule',
        title: ['关闭「排班已生成」弹窗', '關閉「排班已生成」彈窗', 'Turn off the “Schedule generated” dialog'],
        summary: ['关掉弹窗，排班生成后就能直接看结果。', '關掉彈窗，排班生成後就能直接看結果。', 'The dialog is on by default. Turn it off to go straight to the result while keeping warnings.'],
        keywords: '通知 弹窗 弹框 提醒 成功 生成 排班结果 关闭 提示 开关 排班弹窗 关闭弹窗 关闭排班弹窗 关闭提醒 弹窗怎么关 取消弹窗 不弹窗 生成提示 排班彈窗 關閉彈窗 關閉提醒 popup alert dismiss dialog',
        steps: [
          ['打开「我的」→「排班与导出」。第一项就是排班弹窗开关。', '開啟「我的」→「排班與匯出」。第一項就是排班彈窗開關。', 'Open Me → Schedule & export. The first switch controls the success dialog. Yellow means on.'],
          ['点一下开关。黄色是开，灰色是关。', '點一下開關。黃色是開，灰色是關。', 'Tap the row to turn the switch gray. Tap Details to see what changes.'],
          ['下次排班，点「展开」就能看产出。想恢复弹窗，再打开开关就行。', '下次排班，點「展開」就能看產出。想恢復彈窗，再打開開關就好。', 'After the next run, expand the plan to see output. Turn the same switch back on to restore the dialog.']
        ],
        tip: ['这个开关默认开启，设置只保存在本机。关掉后仍能看到排队、计算失败和 MAA 识别提醒。', '這個開關預設開啟，設定只存在本機。關掉後仍能看到排隊、計算失敗和 MAA 辨識提醒。', 'This setting is local. Queue status, errors and MAA warnings stay visible.'],
        action: {href: '/settings#riic-mobile-scheduling', label: ['打开排班与导出', '開啟排班與匯出', 'Open schedule & export']},
        related: ['first-schedule', 'appearance']
      },
      {
        id: 'manual-schedule', group: 'schedule',
        title: ['手动选人、安排宿舍与导出作业图', '手動選人、安排宿舍與匯出作業圖', 'Choose operators, fill dorms and export a poster'],
        summary: ['给当前班次安排干员，检查宿舍顺序，再把排班保存为一页图片。', '為目前班次安排幹員，檢查宿舍順序，再將排班儲存為單頁圖片。', 'Assign operators to a shift, check the dorm order, and save your schedule as a single image.'],
        keywords: '手动 选人 宿舍 锁定 作业图 缩放 批量 心情 回放 垃圾桶',
        steps: [
          ['切到「手动排班」。已有排班就点「导入排班文件」，从头创建就点「配置 Box 与布局」。', '切到「手動排班」。已有排班就點「匯入排班檔案」，從頭建立就點「配置 Box 與佈局」。', 'Switch to Manual. Import a schedule file, or start a new plan with Box & Layout.'],
          ['在「排班编辑」选好班次，点房间空位。搜干员名或技能，点头像选人。', '在「排班編輯」選好班次，點房間空位。搜尋幹員名或技能，點頭像選人。', 'In the editor, choose a shift and tap an empty slot. Search by operator or skill, or use filters, then tap a portrait.'],
          ['点「宿舍安排」，按入住顺序选人。选错了再点一次，选好后点「应用宿舍安排」。', '點「宿舍安排」，按入住順序選人。選錯了再點一次，選好後點「套用宿舍安排」。', 'Open Dorm assignments and tap operators in the desired order. Tap again to deselect. Review the order, then apply it.'],
          canSaveToAlbum
            ? ['打开「作业图」，点「导出一页 PNG」，再点「保存到相册」。', '開啟「作業圖」，點「匯出一頁 PNG」，再點「儲存到相簿」。', 'Open the poster. Tap Export single-page PNG, then Save to gallery.']
            : ['打开「作业图」，点「导出一页 PNG」，选好文件夹后点「保存」。', '開啟「作業圖」，點「匯出一頁 PNG」，選好資料夾後點「儲存」。', 'Open the poster. Tap Export single-page PNG, choose a folder and tap Save.']
        ],
        tip: ['点「2×」放大作业图，拖动就能看清每个房间。', '點「2×」放大作業圖，拖曳就能看清每個房間。', 'Tap 2× to zoom in, then drag the poster to see each room.'],
        action: {href: '/manual', label: ['打开手动排班', '開啟手動排班', 'Open Manual Schedule']},
        related: ['dorm-beds', 'maa-import', 'first-schedule', 'shifts']
      },
      {
        id: 'dorm-beds', group: 'schedule',
        title: ['锁定或解锁宿舍床位', '鎖定或解鎖宿舍床位', 'Lock or unlock a dorm bed'],
        summary: ['点上方的格子选人，点下方的锁改变床位状态。', '點上方的格子選人，點下方的鎖改變床位狀態。', 'Tap the slot to choose an operator. Tap the lock below it to change the bed’s status.'],
        keywords: '宿舍锁定 床位锁 锁床 锁住 不能选人 无法选人 自动补位 床位已锁定 宿舍安排 宿舍鎖定 床位鎖 鎖床 自動補位 無法選人 dormitory dorms locked beds auto-fill autofill',
        steps: [
          ['在「手动排班」打开「排班编辑」，选好班次，点「设施」→「宿舍」。', '在「手動排班」開啟「排班編輯」，選好班次，點「設施」→「宿舍」。', 'In Manual, open the schedule editor and select a shift. Tap Rooms beside the shift tabs and choose Dormitories.'],
          ['找到要锁的床位。图里「宿舍 1」的五张床都开着「自动补位」。', '找到要鎖的床位。圖中「宿舍 1」的五張床都開著「自動補位」。', 'Check the dorm number and find the bed. In Dormitory 1, all five beds show Auto-fill with open locks below them.'],
          ['点第三张床下方的锁，变黄就锁好了。再点一次就能解锁。', '點第三張床下方的鎖，變黃就鎖好了。再點一次就能解鎖。', 'Tap the lock under the third bed. The button turns yellow and the lock closes. Tap the same button again to unlock it.']
        ],
        tip: ['点床位选不了人？先点黄色的锁，再点上面的格子。', '點床位選不了人？先點黃色的鎖，再點上面的格子。', 'If the operator picker won’t open, check for a closed lock on a yellow button. Unlock the bed and tap the slot above it.'],
        action: {href: '/manual', label: ['打开手动排班', '開啟手動排班', 'Open Manual Schedule']},
        related: ['manual-schedule', 'shifts', 'room-products']
      },
      {
        id: 'shifts', group: 'schedule',
        title: ['查看轮班、无人机和心情', '查看輪班、無人機和心情', 'Check shifts, drones and morale'],
        summary: ['按班次检查房间安排，再看无人机分配和换心情状态。', '按班次檢查房間安排，再看無人機分配和換心情狀態。', 'Check room staffing, drone assignments and morale swaps for each shift.'],
        keywords: '换班 換班 轮班 班次 无人机 菲亚梅塔 宿舍 心情 243 153 效率 Fiammetta',
        steps: [
          ['在排班页切换班次，对照每班时长，检查各房间的上岗干员和宿舍安排。', '在排班頁切換班次，對照每班時長，檢查各房間的上崗幹員和宿舍安排。', 'Switch shifts, check each shift length and review the operators assigned to each room and dorm.'],
          ['展开摘要查看无人机目标。要自己选择设施时，先关闭「自动分配无人机」，再点目标名称或「未分配」。', '展開摘要查看無人機目標。要自行選擇設施時，先關閉「自動分配無人機」，再點目標名稱或「未分配」。', 'Expand the summary. Turn off Auto-assign drones, then tap the current target or Not assigned to choose a facility.'],
          ['查看「换心情」下的当前班次状态。使用菲亚梅塔时，逐班核对换心情对象和宿舍位置。', '查看「換心情」下的目前班次狀態。使用菲亞梅塔時，逐班核對換心情對象和宿舍位置。', 'Check morale recovery for the current shift. When using Fiammetta, verify the swap target and dorm slot for each shift.']
        ],
        tip: ['在手动排班里打开「心情回放」，可按时间查看干员心情变化。', '在手動排班裡開啟「心情回放」，可按時間查看幹員心情變化。', 'Open morale playback in Manual to review changes over time.'],
        action: {href: '/', label: ['调整轮班配置', '調整輪班配置', 'Configure Rotation']},
        related: ['first-schedule', 'manual-schedule', 'faq-box']
      },
      {
        id: 'tools', group: 'tools',
        title: ['养成规划、专精、公招与技能 Wiki', '養成規劃、專精、公招與技能 Wiki', 'Training, mastery, recruitment & Skills'],
        summary: ['公招计算、技能查询和养成工具都在左上角菜单里。', '公招計算、技能查詢和養成工具都在左上角選單裡。', 'Access Account Health, Training, Mastery, Recruitment, and Skill Wiki from the drawer.'],
        keywords: '侧栏 养成 体检 计算 专精 公招 技能 wiki 助手 练卡',
        steps: [
          ['点左上角菜单。在「养成规划」里找「账号体检」「养成计算」或「专精规划」。', '點左上角選單。在「養成規劃」裡找「帳號體檢」「養成計算」或「專精規劃」。', 'Open the navigation drawer for Health, Training, Mastery, Recruitment, Advice, or Skill Wiki; the bottom dock stays reachable.'],
          ['在「养成计算」里点「目标」「库存」或「汇总」，就能跳到对应位置。', '在「養成計算」裡點「目標」「庫存」或「彙總」，就能跳到對應位置。', 'Jump between Targets, Stock, and Results in Training Planner; Mastery shows your selected operator in the footer before confirming.'],
          ['招募时想看标签组合，点「公招计算」。想查干员技能，点「技能 Wiki」。', '招募時想看標籤組合，點「公招計算」。想查幹員技能，點「技能 Wiki」。', 'In Recruitment, jump straight to Results or back to Edit tags; Skill Wiki pins search and keeps selected filters when collapsing.']
        ],
        tip: ['在「专精规划」选人后，先看底部的干员名，选对了再确认。', '在「專精規劃」選人後，先看底部的幹員名，選對了再確認。', 'Android Back collapses open filters or sync banners first before leaving a tool page.'],
        action: {href: '/skills', label: ['打开技能 Wiki', '開啟技能 Wiki', 'Open Skill Wiki']},
        related: ['skills', 'recruitment', 'gacha-analysis']
      },
      {
        id: 'recruitment', group: 'tools',
        title: ['用公招标签查看组合', '用公招標籤檢視組合', 'Check recruitment tag combinations'],
        summary: ['选出招募界面上的标签，再按时长查看组合和候选干员。', '選出招募畫面上的標籤，再依時長檢視組合與候選幹員。', 'Select the tags shown in the game, then compare candidates by recruitment time.'],
        keywords: '公招 公开招募 标签 筛选 组合 时长 tag recruitment',
        steps: [
          ['在排班页点左上角菜单，在「养成规划」里选「公招计算」。', '在排班頁點左上角選單，在「養成規劃」裡選「公招計算」。', 'From Schedule, open the top-left menu and select Recruitment under Planning.'],
          ['点选招募标签，选中的会变黄。核对招募时长，再点「查看组合」。', '點選招募標籤，選中的會變黃。確認招募時長，再點「查看組合」。', 'Select the tags by category. Selected tags turn yellow. Scroll down, check the timer and tap View combinations.'],
          ['点「调整标签」回到上面。选错了再点一次，想重选就点「清空标签」。', '點「調整標籤」回到上方。選錯了再點一次，想重選就點「清空標籤」。', 'Tap Adjust tags to return. Tap a selected tag to remove it or clear all tags for the next round.']
        ],
        action: {href: '/recruitment', label: ['打开公招计算', '開啟公招計算', 'Open recruitment']},
        related: ['skills', 'tools']
      },
      {
        id: 'skills', group: 'tools',
        title: ['按干员、技能或房间查技能', '依幹員、技能或房間查技能', 'Find base skills by operator or room'],
        summary: ['知道名字就直接搜索。想看某个房间能用的技能，可以先选工作房间。', '知道名字就直接搜尋。想看某個房間能用的技能，可以先選工作房間。', 'Search by name or narrow the skill list to one facility.'],
        keywords: '技能 wiki 查询 工作房间 职业 星级 筛选 搜索 技能效果 skills filter',
        steps: [
          ['在侧栏点「技能 Wiki」。在顶部输入干员名、技能名或效果中的关键词。', '在側欄點「技能 Wiki」。在頂部輸入幹員名、技能名或效果中的關鍵字。', 'Open Skill Wiki from the sidebar. Search for an operator, skill name or effect.'],
          ['点「筛选」，选星级、职业或工作房间。点「收起」可保留条件并腾出空间。', '點「篩選」，選星級、職業或工作房間。點「收合」可保留條件並騰出空間。', 'Tap Filters. Choose rarity, class or room, then collapse the filters to make space for results.'],
          ['点干员右侧的技能查看详情。如果列表为空，先清除筛选，再检查搜索词。', '點幹員右側的技能查看詳情。如果清單為空，先清除篩選，再檢查搜尋詞。', 'Tap a skill beside an operator for details. If the list is empty, clear filters and check your search text.']
        ],
        action: {href: '/skills', label: ['打开技能 Wiki', '開啟技能 Wiki', 'Open Skill Wiki']},
        related: ['recruitment', 'icons']
      },
      {
        id: 'gacha-analysis', group: 'tools',
        title: ['抽卡记录、背包与独立库存', '抽卡記錄、背包與獨立庫存', 'Headhunting pulls & inventory'],
        summary: ['查垫抽进度、导出抽卡记录，或看看还剩多少材料。', '查墊抽進度、匯出抽卡紀錄，或看看還剩多少材料。', 'Browse dual-column gacha banners, import pulls, and estimate material inventory.'],
        keywords: '抽卡 卡池 垫抽 背包 库存 材料 模组 估算 筛选',
        steps: [
          ['在「我的」点「抽卡」，就能看各卡池的垫抽进度。导入或导出记录，点底部的「操作」。', '在「我的」點「抽卡」，就能看各卡池的墊抽進度。匯入或匯出紀錄，點底部的「操作」。', 'View pull counts in 2 columns under Me → Pulls; tap Actions in the bottom bar to import or export records.'],
          ['在「我的」点「背包」，或在侧栏点「库存」。可以搜材料名，也可以按分类找。', '在「我的」點「背包」，或在側欄點「庫存」。可以搜尋材料名稱，也可以按分類找。', 'Backpack and standalone Inventory share category tabs (Funds, Items, Upgrades, Other), search clear, and resource estimates.'],
          ['点「资源估算」看汇总。手填的数量按账号和角色保存在这台手机上。', '點「資源估算」看彙總。手填的數量依帳號和角色存在這台手機上。', 'Manual material counts save locally per account/character; filtered views display the matching item count at the top.']
        ],
        tip: ['从「我的」进去，按返回键就能回到刚才的位置。', '從「我的」進去，按返回鍵就能回到剛才的位置。', 'Returning from Skland or Pulls pages restores your previous scroll position inside the Me tab.'],
        action: {href: '/gacha', label: ['查看抽卡记录', '查看抽卡記錄', 'Open Pulls']},
        related: ['skland-sync', 'tools', 'account-settings']
      },
      {
        id: 'faq-box', group: 'faq',
        title: ['排班不对或同步失败怎么办', '排班不對或同步失敗怎麼辦', 'Troubleshooting schedule & sync issues'],
        summary: ['换了干员但结果没变，或排进了没有的干员？先检查这几处。', '換了幹員但結果沒變，或排進了沒有的幹員？先檢查這幾處。', 'Fix stale results, unowned operators, step-2 wizard jumps, and Skland sync errors.'],
        keywords: 'faq 问题 未拥有 没变 没生效 第2步 同步 失败 限流 繁忙 报错',
        steps: [
          ['换了干员或改了设置，先完成配置，再点一次「生成排班」。', '換了幹員或改了設定，先完成配置，再點一次「生成排班」。', 'Results unchanged after import: finish the setup wizard and tap Generate again to recalculate.'],
          ['直接到了第 2 步？点「1. 干员数据」，看看选的是自己的干员还是「全部干员」。', '直接到了第 2 步？點「1. 幹員資料」，看看選的是自己的幹員還是「全部幹員」。', 'Setup starts at Step 2 or shows unowned operators: tap Step 1 "Operators" at the top of the wizard and verify your active Box.'],
          ['森空岛同步失败时，检查账号和服务器。提示繁忙就稍等一会儿再试。', '森空島同步失敗時，檢查帳號和伺服器。提示忙碌就稍等一下再試。', 'Sync failures or busy solver: verify website login and server selection; pause briefly if rate-limited instead of retrying rapidly.']
        ],
        tip: ['「练卡建议」提示同步失败时，按返回键关掉提示，再到页首重试。', '「練卡建議」提示同步失敗時，按返回鍵關掉提示，再到頁首重試。', 'Dismiss training sync error banners via the close button or Android Back, then retry from the top of the page.'],
        action: {href: '/', label: ['打开排班工作台', '開啟排班工作台', 'Open Workbench']},
        related: ['first-import', 'skland-sync', 'account-settings']
      },
      {
        id: 'account-settings', group: 'faq',
        title: ['账号登录与使用统计', '帳號登入與使用統計', 'Sign-in and usage statistics'],
        summary: ['登录网站账号、检查当前账号，并选择是否分享使用统计。', '登入網站帳號、檢查目前帳號，並選擇是否分享使用統計。', 'Sign in, check which account is active and choose whether to share usage statistics.'],
        keywords: '账号 登录 邮箱 密码 设置 统计 隐私 授权 account log in password',
        steps: [
          ['在「我的」点「登录」，输入邮箱和密码。忘了密码，点「忘记密码」。', '在「我的」點「登入」，輸入信箱和密碼。忘了密碼，點「忘記密碼」。', 'Tap Sign in on the Me tab. Enter your website email and password, or use Forgot password above the password field.'],
          ['登录后回到「我的」，核对账号再同步数据。手机浏览器和应用里的登录状态互相独立。', '登入後回到「我的」，核對帳號再同步資料。手機瀏覽器和應用程式裡的登入狀態互相獨立。', 'Return to Me and verify your account before syncing. The app and your phone browser have separate sign-in sessions.'],
          ['点「我的」里的「使用统计」，可以查看说明、开启或关闭统计。', '點「我的」裡的「使用統計」，可以查看說明、開啟或關閉統計。', 'Under Me, find Usage statistics. Tap the row to review the details and choose whether to enable it.']
        ],
        tip: ['分享截图前，请遮住邮箱、账号 ID 和登录凭据。', '分享螢幕截圖前，請遮住電子郵件、帳號 ID 和登入憑證。', 'Hide your email, account ID and sign-in details before sharing screenshots.'],
        action: {href: '/settings', label: ['前往账号与设置', '前往帳號與設定', 'Open Settings']},
        related: ['appearance', 'icons', 'updates']
      },
      {
        id: 'appearance', group: 'faq',
        title: ['切换夜间模式、语言与查看条款', '切換夜間模式、語言與查看條款', 'Change theme, language or view terms'],
        summary: ['在「我的」切换明暗，在设置里选语言。页底的站点链接默认收起。', '在「我的」切換明暗，在設定裡選語言。頁底的網站連結預設收合。', 'Change the theme from Me, choose a language in Settings and expand the footer for site links.'],
        keywords: '外观 暗色 黑色 深色 白色 浅色 白底 黑底 日间模式 日間模式 白天 夜晚 繁体 简体 English 隐私 服务条款 备案 关于 theme language terms privacy',
        steps: [
          ['在「我的」打开「夜间模式」，排班页的产出卡片就会换成黑底。', '在「我的」開啟「夜間模式」，排班頁的產出卡片就會換成黑底。', 'Tap Me → Dark mode. Back in Schedule, expand the plan to see the black output panel.'],
          ['点「账号与设置」，在「界面与交互」里选语言。指南文字会一起切换，配图仍是简体中文。', '點「帳號與設定」，在「介面與互動」裡選語言。指南文字會一起切換，配圖仍是簡體中文。', 'In Me → Account & settings, choose Simplified Chinese, Traditional Chinese or English. The guide follows your language. Screenshots show the Simplified Chinese interface.'],
          ['滑到页底，点「服务条款、隐私与关于」查看链接。再点一次就能收起。', '滑到頁底，點「服務條款、隱私與關於」查看連結。再點一次就能收起。', 'At the bottom, expand Terms, privacy & about and tap the document you want. Tap the heading again to collapse it.']
        ],
        action: {href: '/settings', label: ['打开设置', '開啟設定', 'Open settings']},
        related: ['schedule-popup', 'account-settings']
      },
      {
        id: 'icons', group: 'faq',
        title: ['离线图标包和预加载怎么选', '離線圖示包和預載入怎麼選', 'Offline icons and preloading'],
        summary: ['离线包用手机里已有的图片，预加载只在非计费 Wi-Fi 下提前下载图片。', '離線包使用手機裡已有的圖片，預載入會提前下載可能用到的圖片。', 'The offline pack reads bundled images. Preloading can fetch other icons ahead of time.'],
        keywords: '图标 头像 流量 图片 预热 加载 离线 wifi 卡顿 offline icons preload',
        steps: [
          ['点「我的」里的「离线图标包」，随时可以开启或关闭。', '點「我的」裡的「離線圖示包」，隨時可以開啟或關閉。', 'Open Me → Offline icon pack and confirm your choice. You can turn it on here even if you declined at first launch.'],
          ['想省流量，开「离线图标包」，关「图标预加载」。登录、打字或滑动时，预加载会暂停。', '想省流量，開「離線圖示包」，關「圖示預載入」。登入、打字或滑動時，預載入會暫停。', 'Preloading pauses during sign-in, typing, scrolling and data saver mode. To reduce data usage, enable the offline pack and turn off preloading.'],
          ['如果干员头像都没显示，打开「账号与设置」→「资源加载」，检查「加载干员图片」是否开启。', '如果幹員頭像都沒顯示，打開「帳號與設定」→「資源載入」，檢查「載入幹員圖片」是否開啟。', 'If portraits are missing, open Account & settings and check that operator images are enabled in Resources.']
        ],
        tip: ['离线图标包只提供图片。打开网站、生成排班和同步账号仍需联网。', '離線圖示包只提供圖片。開啟網站、產生排班與同步帳號仍需連網。', 'Only icons are bundled. Loading the site, running a schedule and syncing still require a connection.'],
        action: {href: '/#riic-mobile-me', label: ['打开我的', '開啟我的', 'Open Me']},
        related: ['connection', 'skills']
      },
      {
        id: 'updates', group: 'faq',
        title: ['检查更新与覆盖安装', '檢查更新與覆蓋安裝', 'Check for updates and install an APK'],
        summary: ['更新前，记得先保存正在编辑的排班。', '更新前，記得先儲存正在編輯的排班。', 'Save your draft before refreshing the interface or installing a new APK.'],
        keywords: '升级 检查更新 apk 下载 安装 版本 热更新 主站 备用源 GitHub update upgrade',
        steps: [
          ['在「我的」点「更新中心」，选择优先下载源，再点「检查更新」。', '在「我的」點「更新中心」，選擇來源後點「檢查更新」。', 'Open Me → Update center, select the preferred source and tap Check for updates.'],
          ['点「更新并刷新」，等页面重新打开，再回到「我的」看版本号。', '點「更新並重新整理」，等頁面重新開啟，再回到「我的」看版本號。', 'For a UI update, save the plan and choose Update and reload. Verify the new version in Me.'],
          ['点「下载安装包」。连不上时，应用会自动换条线路。', '點「下載安裝檔」。無法連線時，應用程式會自動換一條線路。', 'For an app update, tap Download APK. The app tries the other source if the first one fails.'],
          ['下载好后点「查看下载」，打开安装包，按提示覆盖安装。若弹出保存窗口，选好位置再打开文件。', '下載完成後點「查看下載」，開啟安裝檔，依照提示覆蓋安裝。若出現儲存視窗，選好位置再開啟檔案。', 'Tap Open Downloads and open the APK to update. If asked where to save it, open the file in the folder you chose.']
        ],
        tip: ['装不上时，先检查版本和下载来源。别卸载旧版，以免丢失草稿。', '裝不上時，先檢查版本和下載來源。別解除安裝舊版，以免遺失草稿。', 'If installation fails, keep the old app and check the version and source. Uninstalling can erase local drafts.'],
        action: {href: '/#riic-mobile-me', label: ['打开我的', '開啟我的', 'Open Me']},
        related: ['connection', 'icons']
      },
      {
        id: 'connection', group: 'faq',
        title: ['启动进度停住或连接失败', '啟動進度停住或連線失敗', 'Startup stalls or connection fails'],
        summary: ['开头的百分比表示页面加载到了哪一步。生成排班时会单独显示进度。', '開頭的百分比表示頁面載入到哪一步。生成排班時會另外顯示進度。', 'Startup shows page load progress. Scheduling has its own status in the workspace.'],
        keywords: '进度条 百分比 99% 启动 白屏 超时 加载 网络 断网 重试 重连 连接帮助 离线指南 離線指南 HTTP 429 500 502 503 504 loading progress offline retry',
        steps: [
          ['停在 99% 时，工作台还在加载，稍等一下。', '停在 99% 時，工作台還在載入，稍等一下。', 'The app connects to the site, then opens the workspace. At 99%, it is waiting for the interface to be ready.'],
          ['连接失败时，检查网络，点「重新连接」。还打不开，就点「用浏览器打开」试试。', '連線失敗時，檢查網路，點「重新連線」。還打不開，就點「用瀏覽器開啟」試試。', 'On the error screen, check your network and tap Retry. If it still fails, try Open in browser.'],
          ['没网时也能看「连接帮助」和「离线指南」。别清除应用数据，以免丢失草稿。', '沒網路時也能看「連線說明」和「離線指南」。別清除應用程式資料，以免遺失草稿。', 'Tap Connection help for troubleshooting or Offline guide to search the illustrated articles. If only the app fails, check Android System WebView and app updates. Keep app data to protect local drafts.']
        ],
        tip: ['提示 429，稍后再试。提示 5xx，等网站恢复。只有应用打不开时，检查系统 WebView 和应用更新。', '提示 429，稍後再試。提示 5xx，等網站恢復。只有應用程式打不開時，檢查系統 WebView 和應用程式更新。', 'For HTTP 429, wait before retrying. For HTTP 5xx, try again once the site is available.'],
        action: {href: '/', label: ['返回工作台', '返回工作台', 'Back to workspace']},
        related: ['updates', 'icons']
      }
    ];
    const DOC_ISSUES = [
      {
        id: 'unexpected-operators',
        keywords: '没有的干员 没抽到的干员 不认识的干员 沒有的幹員',
        label: ['出现未拥有干员', '出現未擁有幹員', 'Unowned operators'],
        cause: ['排班可能用了另一份干员名单。', '排班可能用了另一份幹員名單。', 'The plan may use a different Box. Check your selected roster and character.'],
        steps: [
          ['点「配置 Box 与布局」，再点顶部的「1. 干员数据」。', '點「配置 Box 與佈局」，再點頂部的「1. 幹員資料」。', 'Open Box & Layout and tap Step 1 "Operators" at the top of the wizard.'],
          ['用森空岛或 MAA 导入自己的干员，也可以手选。确认名单后重新生成排班。', '用森空島或 MAA 匯入自己的幹員，也可以手選。確認名單後重新生成排班。', 'Choose Skland, MAA, or Manual ("Use this Box"), finish the steps, and solve again.']
        ],
        action: {href: '/', label: ['去配置 Box', '去配置 Box', 'Open Box setup']},
        guide: 'first-import'
      },
      {
        id: 'box-not-applied',
        keywords: '导入后结果没变 排班没变 没有变化 没生效 匯入後結果沒變',
        label: ['修改后结果没变', '修改後結果沒變', 'Results unchanged'],
        cause: ['改了干员、布局或设置后，屏幕上仍会显示上一次的结果。', '改了幹員、佈局或設定後，畫面上仍會顯示上一次的結果。', 'Importing operators or editing settings does not automatically recalculate the existing schedule.'],
        steps: [
          ['打开「配置 Box 与布局」，按提示完成最后一步。', '開啟「配置 Box 與佈局」，依提示完成最後一步。', 'Finish all steps in Box & Layout until the confirmation button closes the wizard.'],
          ['回到「自动排班」，再点一次「生成排班」。', '回到「自動排班」，再點一次「生成排班」。', 'Tap Generate on Auto Schedule to recalculate with the updated roster.']
        ],
        action: {href: '/', label: ['回到自动排班', '回到自動排班', 'Open Auto Schedule']},
        guide: 'faq-box'
      },
      {
        id: 'saved-box',
        label: ['从第 2 步开始', '從第 2 步開始', 'Starts at step 2'],
        cause: ['在这台手机上保存过干员名单后，下次配置就从第 2 步开始。', '在這台手機上存過幹員名單後，下次設定就從第 2 步開始。', 'When a saved Box exists locally, the wizard jumps to Step 2 Layout to save time.'],
        steps: [
          ['点顶部的「1. 干员数据」，就能重新选人或修改练度。', '點頂部的「1. 幹員資料」，就能重新選人或修改練度。', 'Tap "1. Operators" in the top step bar inside the setup modal to edit your Box anytime.'],
          ['已经排好班，只想改练度？点「调整方案」→「修改练度」。', '已經排好班，只想改練度？點「調整方案」→「修改練度」。', 'Or tap "Adjust plan → Edit levels" directly on an existing schedule card.']
        ],
        action: {href: '/', label: ['打开配置向导', '開啟配置精靈', 'Open Setup']},
        guide: 'first-import'
      },
      {
        id: 'skland-sync',
        label: ['森空岛同步失败', '森空島同步失敗', 'Skland sync failed'],
        cause: ['先看网站账号有没有登录，再检查游戏角色和授权。', '先看網站帳號有沒有登入，再檢查遊戲角色和授權。', 'Your website session or Skland authorization may have expired, or requests were rate-limited.'],
        steps: [
          ['点「我的」→「概览」，在角色卡上点「管理」。选对服务器和角色，授权过期就重新绑定。', '點「我的」→「概覽」，在角色卡上點「管理」。選對伺服器和角色，授權過期就重新綁定。', 'Open Me → Skland Overview, tap Manage to check your active character, or re-authorize.'],
          ['「练卡建议」提示同步失败时，按返回键关掉提示，稍后在页首重试。', '「練卡建議」提示同步失敗時，按返回鍵關掉提示，稍後在頁首重試。', 'Dismiss sync error banners and wait briefly before retrying instead of tapping repeatedly.']
        ],
        action: {href: '/skland', label: ['前往森空岛', '前往森空島', 'Open Skland']},
        guide: 'skland-sync'
      },
      {
        id: 'busy',
        label: ['排班繁忙或失败', '排班繁忙或失敗', 'Schedule failed'],
        cause: ['先看提示里写的是繁忙、超时还是配置有误。', '先看提示裡寫的是忙碌、逾時還是設定有誤。', 'Read the error first. Service load, rate limits and setup errors have different remedies.'],
        steps: [
          ['提示繁忙或限流时，稍后再试。有倒计时就等它结束。', '提示忙碌或限流時，稍後再試。有倒數就等它結束。', 'For busy or rate-limit notices, wait until any countdown ends before retrying once. Avoid repeated submissions.'],
          ['配置有误就检查干员、设施和班次。连接超时就检查网络。', '設定有誤就檢查幹員、設施和班次。連線逾時就檢查網路。', 'For setup errors, check the operators, facilities and shifts mentioned. For a timeout, check your connection before retrying.']
        ],
        action: {href: '/manual', label: ['前往手动排班', '前往手動排班', 'Open Manual']},
        guide: 'shifts'
      },
      {
        id: 'import-export',
        label: ['文件或更新出错', '檔案或更新出錯', 'Files or updates'],
        cause: ['先看是文件打不开、文件太大，还是更新后又回到了旧版。', '先看是檔案打不開、檔案太大，還是更新後又回到了舊版。', 'Unsupported file format, 8 MiB export cap, or failed UI update automatically rolled back.'],
        steps: [
          ['导入时选 MAA 或 Mower 排班文件。导出时每份最多 8 MB，多个周期要逐份保存。', '匯入時選 MAA 或 Mower 排班檔案。匯出時每份最多 8 MB，多個週期要逐份儲存。', 'In Manual → More tools → Import, pick a valid MAA JSON or Mower file; confirm multi-cycle saves one by one.'],
          ['更新失败会保留原来的界面。点「我的」→「更新中心」→「检查更新」再试。', '更新失敗會保留原本的介面。點「我的」→「檢查更新」再試。', 'Failed UI updates roll back automatically; open Me → Check for updates or install the latest APK.']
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
    // Only website articles have their own HTTP route. All Android-specific
    // articles share /docs so a WebView reload never requests a missing page.
    const webArticles = new Set(['first-import','skland-sync','maa-import','first-schedule',
      'manual-schedule','shifts','gacha-analysis','faq-box']);
    const guideScreens = {
      'first-import': [['home', 8], ['setup', 13]],
      'first-schedule': [['home', 6], ['collapsed', 17, 78], ['collapsed', 32, 75]],
      'room-products': [['rooms', 38, 25], ['recipe', 57, 50], ['orders', 34, 30]],
      'sample-plan': [['sidebar', 91, 30], ['sample', 74, 32], ['collapsed', 25]],
      'production': [['collapsed', 17, 80], ['production', 32], ['details', 23]],
      'save-image': [['collapsed', 30.3, 30], ['collapsed', 44.5, 76],
        ...(canSaveToAlbum ? [['album', 46]] : []), ['save-image', 93, 83], ['settings', 36, 77]],
      'shifts': [['collapsed', 28], ['production', 59, 20], ['production', 59, 75]],
      'skland-sync': [['profile', 31]],
      'maa-import': [['setup', 13], ['manual', 46]],
      'manual-schedule': [['manual', 50], ['slots', 15, 72], ['dorms', 29], ['poster', 61, 76]],
      'dorm-beds': [['bed-room', 37, 82], ['bed-open', 34], ['bed-locked', 34]],
      tools: [['sidebar', 43]],
      'gacha-analysis': [['profile', 31]],
      'account-settings': [['login', 60], ['profile', 9], ['updates', 60]],
      'schedule-popup': [['settings', 11, 79], ['notice', 13, 79], ['collapsed', 19, 78]],
      'icons': [['updates', 40, 62]],
      'appearance': [['profile', 61, 78], ['dark', 57, 76], ['links', 73]],
      'faq-box': [null, ['setup', 9], ['profile', 31]],
      'updates': [['updates', 83]],
      'connection': [['loading', 63, 70], ['offline', 63], ['connect-help', 50]],
      'recruitment': [['sidebar', 43], ['recruitment', 62]],
      'skills': [['skills', 12], ['filters', 33]]
    };
    return { DOC_GROUPS, DOC_ARTICLES, DOC_ISSUES, DOC_SLUG_MAP, DOC_ISSUE_MAP, webArticles, guideScreens };
  }
  function closeGuideImage() {
    if (!zoomView) return false;
    const viewer = zoomView;
    zoomView = null;
    zoomResize?.disconnect();
    zoomResize = null;
    viewer.close();
    viewer.remove();
    return true;
  }
  function setGuideImage(img, file) {
    const night = root.classList.contains('dark') && file !== 'sample' && file !== 'dark';
    const base = localGuide ? 'file:///android_asset/guide/' : '/.riic-mobile/guide/';
    const webp = localGuide && document.documentElement.dataset.guideFormat === 'webp';
    const src = base + file + (night ? '-night' : '') + (webp ? '.webp' : '.png');
    if (img.getAttribute('src') === src) return;
    img.dataset.rmGuideFile = file;
    img.src = src;
  }
  function viewGuideImage(file, caption, step, position, horizontal) {
    if (zoomView) return;
    const viewer = document.createElement('dialog');
    viewer.className = 'rm-guide-viewer';
    viewer.setAttribute('aria-label', caption);
    viewer.innerHTML = '<div><strong></strong><button type="button" aria-pressed="false"><span>2×</span></button>' +
      '<button type="button" autofocus>' + icon('close') + '</button></div>' +
      '<div class="rm-guide-pan"><img alt=""></div>';
    const heading = find('strong', viewer);
    heading.textContent = caption;
    const pan = find('.rm-guide-pan', viewer);
    const img = find('img', pan);
    setGuideImage(img, file);
    img.alt = caption;
    const zoom = find('[aria-pressed]', viewer);
    const zoomText = find('span', zoom);
    zoom.dataset.sizeLabel = t('全图', '全圖', 'Fill');
    const zoomLabel = t('放大两倍', '放大兩倍', 'Zoom to 2×');
    zoom.ariaLabel = zoomLabel;
    const exit = find('[autofocus]', viewer);
    exit.ariaLabel = t('关闭截图', '關閉螢幕截圖', 'Close screenshot');
    exit.onclick = closeGuideImage;
    viewer.oncancel = event => { event.preventDefault(); closeGuideImage(); };
    // In landscape, show the relevant part at full width on opening or rotation.
    let wide = false;
    function scale(expanded, x = horizontal / 100, y = position / 100) {
      if (!img.naturalWidth || zoomView !== viewer) return;
      img.style.removeProperty('width');
      const area = pan.getBoundingClientRect();
      zoom.setAttribute('aria-pressed', String(expanded));
      zoomText.textContent = expanded ? t('全图','全圖','Fit') : wide ? t('适宽','適寬','Fill') : '2×';
      zoom.ariaLabel = expanded ? t('恢复全图', '恢復全圖', 'Fit to screen') :
        wide ? t('按屏幕宽度显示', '依螢幕寬度顯示', 'Fit to width') : zoomLabel;
      if (expanded) {
        img.style.width = (wide ? area.width : img.getBoundingClientRect().width * 2) + 'px';
        const size = img.getBoundingClientRect();
        pan.scrollLeft = x * size.width - area.width / 2;
        pan.scrollTop = y * size.height - area.height / 2;
      } else {
        pan.scrollTo(0, 0);
      }
    }
    let fittedWidth, fittedHeight;
    function fitScreen() {
      if (!img.naturalWidth || zoomView !== viewer) return;
      const {clientWidth: width, clientHeight: height} = viewer;
      if (width && width === fittedWidth && height === fittedHeight) return;
      fittedWidth = width;
      fittedHeight = height;
      heading.textContent = caption;
      if (height && heading.offsetHeight > height / 4) heading.textContent = step;
      wide = pan.clientWidth > pan.clientHeight;
      scale(wide);
    }
    zoom.onclick = () => scale(zoom.getAttribute('aria-pressed') !== 'true');
    img.onclick = event => {
      const rect = img.getBoundingClientRect();
      scale(zoom.getAttribute('aria-pressed') !== 'true',
        (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    };
    surface.append(viewer);
    zoomView = viewer;
    viewer.showModal();
    // Both themes have the same dimensions. Fit on first load or resize only.
    img.onload = () => { img.onload = null; fitScreen(); };
    if (typeof ResizeObserver !== 'undefined') {
      zoomResize = new ResizeObserver(fitScreen);
      zoomResize.observe(viewer);
    }
    fitScreen();
  }
  function addGuideImage(item, article, index, label) {
    const shot = guideScreens[article.id]?.[index];
    if (!shot) return;
    const [file, position, horizontal = 50] = shot;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rm-guide-image';
    if (file === 'save-image') button.classList.add('rm-guide-save');
    if (file === 'album') button.classList.add('rm-guide-album');
    if (article.id === 'save-image' && file === 'collapsed') {
      button.classList.add(index === 0 ? 'rm-guide-choose' : 'rm-guide-export');
    }
    if (article.id === 'dorm-beds') button.classList.add(file === 'bed-room' ? 'rm-guide-shifts' : 'rm-guide-beds');
    const n = index + 1;
    const step = label || t('第 ' + n + ' 步', '第 ' + n + ' 步', 'Step ' + n);
    const caption = step + ' · ' + article.title[lang()];
    button.ariaLabel = t('查看截图', '查看螢幕截圖', 'View screenshot') + ' ' + caption;
    button.setAttribute('aria-haspopup','dialog');
    button.innerHTML = '<img alt="" loading="lazy" decoding="async"><span>' + icon('enlarge') + '</span>';
    const img = find('img', button);
    img.style.objectPosition = 'center ' + position + '%';
    img.onerror = () => button.remove();
    setGuideImage(img, file);
    button.onclick = () => {
      if (img.naturalWidth) viewGuideImage(file, caption, step, position, horizontal);
    };
    item.classList.add('rm-illustrated');
    item.append(button);
  }
  // Reading from Me keeps the live workbench and unsaved editor mounted.
  // A real /docs deep link still has independent URL and Back behavior.
  function openProfileGuide(saved) {
    if (profileGuide || profile.hidden) return;
    profileGuide = true;
    profile.setAttribute('inert', '');
    docsView.hidden = false;
    if (!saved) {
      // Keep the position from before the guide opened. The inactive profile
      // can shrink while its account card is reloading after a settings visit.
      profileScroll = pendingScroll || profile.scrollTop;
      docsOpenGroups.clear();
      docsHistory = [];
      docsSlug = docsQuery = docsIssue = '';
      docsIssueScroll = null;
    }
    pageNavigation();
    renderDocs(true);
    if (saved) restoreGuidePosition(saved);
    else docsView.scrollTop = 0;
    docsTitle.focus({preventScroll:true});
  }
  function closeProfileGuide(refocus = true) {
    if (!profileGuide) return;
    closeGuideImage();
    profileGuide = false;
    docsView.hidden = true;
    docsRendered = false;
    docsBody.replaceChildren();
    profile.removeAttribute('inert');
    pendingScroll = profileScroll;
    restoreProfileScroll();
    if (refocus) find('#rm-open-guide', options)?.focus({preventScroll:true});
    schedule();
  }
  function guideAction(link, href) {
    link.href = href;
    if (!profileGuide) return;
    link.onclick = event => {
      if (href === '/' + mineHash) {
        event.preventDefault();
        closeProfileGuide();
        return;
      }
      const target = ({
        '/': 'calculator', '/manual': 'manual', '/skills': 'skill-query',
        '/recruitment': 'recruitment', '/skland': 'skland', '/gacha': 'gacha',
        '/settings': 'settings', '/settings#riic-mobile-scheduling': 'settings'
      })[href];
      if (!target || (target !== page && !originalMenu() && !find('[data-primary-navigation-page="' + target + '"]'))) return;
      event.preventDefault();
      // Keep reading state only for the in-app settings round trip. Do not
      // put searches or the current article in the URL or persistent storage.
      if (target === 'settings') settingsReader = guidePosition();
      closeProfileGuide(false);
      if (target === 'settings') openSettings(href.includes('#') ? 'scheduling' : 'top');
      else if (target === 'skland') openSkland('/skland');
      else {
        setProfile(false);
        navigate(target);
      }
    };
  }
  function initDocsFromLocation() {
    const rawSlug = location.pathname.split('/')[2] || '';
    const params = new URLSearchParams(location.search);
    const issueParam = params.get('issue') || '';
    const article = !rawSlug && DOC_ARTICLES.find(a => a.id === params.get('guide'));
    const mappedIssue = Object.hasOwn(DOC_ISSUE_MAP, issueParam || rawSlug)
      ? DOC_ISSUE_MAP[issueParam || rawSlug] : '';
    docsOpenGroups.clear();
    docsHistory = [];
    docsQuery = '';
    docsIssueScroll = null;
    if (mappedIssue && (rawSlug === 'faq' || rawSlug === 'faq-box-not-applied' || rawSlug === 'faq-saved-box' || rawSlug === 'faq-sync' || rawSlug === 'faq-busy' || issueParam)) {
      docsSlug = '';
      docsIssue = mappedIssue;
    } else {
      docsSlug = article ? article.id : rawSlug ? (Object.hasOwn(DOC_SLUG_MAP,rawSlug) ? DOC_SLUG_MAP[rawSlug] : 'first-import') : '';
      docsIssue = '';
    }
  }
  function setDocsUrl(slug, issue) {
    if (localGuide || profileGuide) return;
    try {
      const nextUrl = slug ? (webArticles.has(slug) ? '/docs/' + slug : '/docs?guide=' + encodeURIComponent(slug))
        : issue ? '/docs/faq?issue=' + encodeURIComponent(issue) : '/docs';
      history.replaceState(history.state, '', nextUrl);
    } catch {}
  }
  function guidePosition() {
    return {slug: docsSlug, scroll: docsView.scrollTop,
      expanded: Array.from(docsBody.querySelectorAll('.rm-doc-extra'), el => el.hasAttribute('open'))};
  }
  function restoreGuidePosition(entry) {
    docsBody.querySelectorAll('.rm-doc-extra').forEach((el, i) => el.toggleAttribute('open', entry.expanded[i]));
    docsView.scrollTop = entry.scroll;
  }
  function openDoc(slug, recordHistory = true) {
    if (recordHistory && slug !== docsSlug) {
      docsHistory.push(guidePosition());
      if (docsHistory.length > 40) docsHistory.shift();
    }
    if (!slug) docsHistory = [];
    docsSlug = slug;
    setDocsUrl(slug, slug ? '' : docsIssue);
    renderDocs(true);
    docsView.scrollTop = 0;
    const answer = find('.rm-doc-extra[open]', docsBody);
    if (answer) answer.scrollIntoView({block: 'start'});
    (answer ? find('summary', answer) : docsTitle).focus({preventScroll: true});
  }
  function docsBack() {
    if (docsHistory.length) {
      const entry = docsHistory.pop();
      docsSlug = entry.slug;
      setDocsUrl(docsSlug, docsSlug ? '' : docsIssue);
      renderDocs(true);
      restoreGuidePosition(entry);
      docsTitle.focus({preventScroll: true});
      return true;
    }
    if (!docsSlug && docsIssueScroll !== null) {
      const scroll = docsIssueScroll;
      docsIssueScroll = null;
      docsIssue = '';
      setDocsUrl('', '');
      renderDocs(true);
      docsView.scrollTop = scroll;
      return true;
    }
    if (!docsSlug && docsQuery) {
      docsQuery = '';
      docsIssue = '';
      setDocsUrl('', '');
      renderDocs(true);
      docsView.scrollTop = 0;
      return true;
    }
    return false;
  }
  function guideSearchText(text) {
    return text.normalize('NFKC').toLowerCase().replace(/[「」『』“”‘’"]/g, '')
      .replace(/第\s*(\d+)\s*([步班])/g, '第$1$2');
  }
  function guideQuery(input) {
    // People also paste an exported filename or ask a full question.
    return guideSearchText(input).trim().replace(/[?。!]+$/, '').trim()
      .replace(/^(?:请问|請問)?(?:怎样|怎樣|怎么|怎麼|如何)\s*(?=.{2})/, '')
      .replace(/^第\d+班\s*(排班[图圖])(?:\s*\(\d+\))?(?:\.png)?$/, '$1');
  }
  function guideMatches(terms, L) {
    const matches = [];
    for (const item of DOC_ARTICLES) {
      let score = 0;
      if (terms.length) {
        const title = guideSearchText(item.title[L]);
        const translated = guideSearchText(item.title.join(' '));
        const summary = guideSearchText(item.summary[L]);
        const keywords = guideSearchText(item.keywords);
        const detail = guideSearchText([item.tip?.[L], ...item.steps.map(step => step[L]),
          ...(item.extras || []).map(x => [x.title[L], x.body[L], ...x.queries].join(' '))].join(' '));
        if (matchingExtra(item, terms)) score += 6;
        for (const term of terms) {
          if (title.includes(term)) score += 8;
          else if (keywords.includes(term)) score += 4;
          else if (translated.includes(term)) score += 3;
          else if (summary.includes(term)) score += 2;
          else if (detail.includes(term)) score++;
          else { score = -1; break; }
        }
      }
      if (score >= 0) matches.push({item, score});
    }
    // Preserve the original catalog when browsing. In a search, present
    // the strongest hit first while keeping its topic and neighbors together.
    if (terms.length) matches.sort((a, b) => b.score - a.score);
    const groups = new Map();
    for (const {item} of matches) {
      if (!groups.has(item.group)) groups.set(item.group, []);
      groups.get(item.group).push(item);
    }
    return groups;
  }
  function matchingExtra(article, terms) {
    // A general search like "导出图片" should always open at step one.
    if (!terms.length || !article.extras) return;
    const query = terms.join(' ');
    return article.extras.find(extra => extra.queries.includes(query) ||
      extra.title.some(label => guideQuery(label) === query));
  }
  function guideHighlight(node, text, terms) {
    const lower = text.toLowerCase();
    const term = terms.find(word => lower.includes(word));
    if (!term) { node.textContent = text; return; }
    const start = lower.indexOf(term);
    const mark = document.createElement('mark');
    mark.textContent = text.slice(start, start + term.length);
    node.append(text.slice(0, start), mark, text.slice(start + term.length));
  }
  function renderDocs(force) {
    if (!force && docsRendered && docsLocale === lang()) return;
    const L = lang();
    docsLocale = L;
    docsRendered = true;
    const article = docsSlug && DOC_ARTICLES.find(item => item.id === docsSlug);
    docsTitle.textContent = article ? DOC_GROUPS.find(g => g.id === article.group).title[L]
      : localGuide ? t('离线指南', '離線指南', 'Offline guide') : t('使用指南', '使用指南', 'User Guide');
    const totalLabel = find('#rm-docs-total', docsHeader);
    totalLabel.hidden = !!article;
    totalLabel.textContent = DOC_ARTICLES.length + t(' 篇图解', ' 篇圖解', ' guides');
    docsHomeBtn.hidden = !article;
    docsHomeBtn.textContent = t('全部', '全部', 'All');
    docsHomeBtn.ariaLabel = t('返回使用指南目录', '返回使用指南目錄', 'All user guides');
    docsBody.replaceChildren();

    if (article) {
      const wrap = document.createElement('article');
      wrap.className = 'rm-doc-article';
      const head = document.createElement('header');
      head.className = 'rm-doc-head';
      head.innerHTML = '<h2></h2><p></p>';
      find('h2', head).textContent = article.title[L];
      find('p', head).textContent = article.summary[L];
      wrap.append(head);

      const list = document.createElement('ol');
      list.className = 'rm-doc-steps';
      article.steps.forEach((step, idx) => {
        const li = document.createElement('li');
        li.innerHTML = '<span>' + (idx + 1) + '</span><p></p>';
        find('p', li).textContent = step[L];
        addGuideImage(li, article, idx);
        list.append(li);
      });
      wrap.append(list);

      if (article.tip) {
        const tip = document.createElement('div');
        tip.className = 'rm-doc-tip';
        tip.innerHTML = icon('about') + '<div><strong></strong><p></p></div>';
        const title = t('手机端提示', '手機端提示', 'Mobile tip');
        find('strong', tip).textContent = title;
        find('p', tip).textContent = article.tip[L];
        addGuideImage(tip, article, article.steps.length, title);
        wrap.append(tip);
      }

      function addAction(parent, action) {
        if (!action || localGuide) return;
        const cta = document.createElement('a');
        cta.className = 'rm-doc-cta';
        guideAction(cta, action.href);
        cta.textContent = action.label[L];
        cta.insertAdjacentHTML('beforeend', icon('arrow'));
        parent.append(cta);
      }
      if (article.extras) {
        const match = matchingExtra(article, guideQuery(docsQuery).split(/\s+/).filter(Boolean));
        article.extras.forEach((extra, i) => {
          const panel = document.createElement('details');
          panel.className = 'rm-doc-acc rm-doc-extra';
          panel.innerHTML = '<summary class="rm-doc-acc-head"><strong></strong>' + icon('chevron') +
            '</summary><div><p></p></div>';
          find('strong', panel).textContent = extra.title[L];
          const content = find('div', panel);
          find('p', content).textContent = extra.body[L];
          addGuideImage(content, article, article.steps.length + i, extra.title[L]);
          addAction(content, extra.action);
          if (extra === match) panel.setAttribute('open', '');
          wrap.append(panel);
        });
      }
      addAction(wrap, article.action);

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
    searchInput.placeholder = t('搜索指南或问题', '搜尋指南或問題', 'Search guides');
    searchInput.ariaLabel = t('搜索使用指南', '搜尋使用指南', 'Search user guides');
    searchClear.ariaLabel = t('清空搜索', '清空搜尋', 'Clear search');
    searchInput.value = docsQuery;
    searchClear.hidden = !docsQuery;
    const listHost = document.createElement('div');
    listHost.className = 'rm-doc-groups';
    const count = document.createElement('div');
    count.className = 'rm-doc-count';
    count.setAttribute('role', 'status');
    count.setAttribute('aria-atomic', 'true');
    const renderIndex = () => {
      listHost.replaceChildren();
      const q = guideQuery(docsQuery);
      const terms = q ? q.split(/\s+/).filter(Boolean) : [];
      searchClear.hidden = !docsQuery;

      if (!q) {
        const hero = document.createElement('button');
        hero.type = 'button';
        hero.className = 'rm-doc-hero';
        hero.innerHTML = '<div><small></small><strong></strong></div>' + icon('arrow');
        const featured = localGuide ? DOC_ARTICLES.find(item => item.id === 'connection') : DOC_ARTICLES[0];
        find('small', hero).textContent = localGuide ? t('连接帮助', '連線說明', 'Connection help') : t('新手图解', '新手圖解', 'Illustrated guide');
        find('strong', hero).textContent = featured.title[L];
        hero.onclick = () => openDoc(featured.id);
        const shortcuts = document.createElement('div');
        shortcuts.className = 'rm-doc-shortcuts';
        for (const [slug, symbol, label] of [
          ['schedule-popup', 'message', t('排班弹窗','排班彈窗','Alerts')],
          ['production', 'infrastructure', t('基建收成','基建收成','Output')],
          ['sample-plan', 'calendar', t('示例排班','範例排班','Sample')]
        ]) {
          const entry = document.createElement('button');
          entry.type = 'button';
          entry.innerHTML = icon(symbol) + '<span></span>';
          find('span', entry).textContent = label;
          entry.onclick = () => openDoc(slug);
          shortcuts.append(entry);
        }
        if (localGuide) {
          const log = document.createElement('button');
          log.textContent = t('手机版更新日志','手機版更新日誌','Mobile changelog');
          log.onclick = () => openMobilePanel('log');
          log.className = "rm-offline-log";
          listHost.append(log);
        }
        listHost.append(hero, shortcuts);
      }

      const matchedIssues = DOC_ISSUES.filter(issue => {
        if (!terms.length) return true;
        const hay = guideSearchText([issue.label[L], issue.cause[L], issue.keywords, ...issue.steps.map(s => s[L])].join(' '));
        return terms.every(term => hay.includes(term));
      });
      if (matchedIssues.length) {
        const diag = document.createElement('section');
        diag.className = 'rm-doc-diag';
        diag.setAttribute('aria-labelledby', 'rm-doc-diag-title');
        const dh = document.createElement('h2');
        dh.id = 'rm-doc-diag-title';
        dh.textContent = t('常见问题', '常見問題', 'Troubleshooting');
        const pills = document.createElement('div');
        pills.className = 'rm-doc-issues';
        const activeIssue = matchedIssues.find(x => x.id === docsIssue) || (autoIssue && terms.length && matchedIssues.length === 1 ? matchedIssues[0] : null);
        for (const issue of matchedIssues) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'rm-doc-issue-btn';
          const pressed = activeIssue?.id === issue.id;
          b.id = 'rm-doc-issue-' + issue.id;
          b.setAttribute('aria-pressed', String(pressed));
          b.setAttribute('aria-expanded', String(pressed));
          if (pressed) b.setAttribute('aria-controls', 'rm-doc-answer');
          b.textContent = issue.label[L];
          b.onclick = () => {
            const scroll = docsIssueScroll ?? docsView.scrollTop;
            docsIssue = pressed ? '' : issue.id;
            autoIssue = false;
            docsIssueScroll = pressed ? null : scroll;
            setDocsUrl('', docsIssue);
            renderIndex();
            const button = find('#' + b.id, listHost);
            button.focus({preventScroll: true});
            if (pressed) {
              docsView.scrollTop = scroll;
              return;
            }
            // Keep the question visible above its answer, even under the sticky search bar.
            const top = Math.max(docsHeader.getBoundingClientRect().bottom, searchRow.getBoundingClientRect().bottom);
            if (button.getBoundingClientRect().top < top ||
                button.nextElementSibling.getBoundingClientRect().bottom > docsView.getBoundingClientRect().bottom) {
              button.scrollIntoView({block: 'start', behavior: 'instant'});
            }
          };
          pills.append(b);
        }
        diag.append(dh, pills);
        if (activeIssue) {
          const sol = document.createElement('div');
          sol.className = 'rm-doc-solution';
          sol.id = 'rm-doc-answer';
          sol.setAttribute('role', 'region');
          sol.setAttribute('aria-labelledby', 'rm-doc-issue-' + activeIssue.id);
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
          if (activeIssue.action && !localGuide) {
            const go = document.createElement('a');
            go.className = 'rm-doc-cta';
            guideAction(go, activeIssue.action.href);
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
          find('.rm-doc-issue-btn[aria-pressed="true"]', pills).after(sol);
        }
        listHost.append(diag);
      }

      let total = matchedIssues.length;
      const catalogHead = document.createElement('h2');
      catalogHead.className = 'rm-doc-cat-title';
      catalogHead.textContent = q ? t('相关指南', '相關指南', 'Matching guides') :
        t('按功能查阅', '依功能查閱', 'Browse by topic');
      const catalog = document.createElement('div');
      catalog.className = 'rm-doc-catalog';
      const matchedGroups = guideMatches(terms, L);
      for (const [group, items] of matchedGroups) {
        const grp = DOC_GROUPS.find(g => g.id === group);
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
          guideHighlight(find('strong', btn), item.title[L], terms);
          const extra = matchingExtra(item, terms);
          const format = item.format && terms.includes(item.format.toLowerCase()) ? ' · ' + item.format : '';
          guideHighlight(find('small', btn), (extra ? extra.title[L] : item.summary[L]) + format, terms);
          btn.onclick = () => openDoc(item.id);
          cardList.append(btn);
        }
        sec.append(trigger, cardList);
        catalog.append(sec);
      }
      count.textContent = !q ? '' : t('找到 ' + total + ' 条结果', '找到 ' + total + ' 筆結果', total + (total === 1 ? ' result' : ' results'));
      if (matchedGroups.size) listHost.append(catalogHead, catalog);
      if (!total) {
        const empty = document.createElement('p');
        empty.className = 'rm-doc-empty';
        empty.setAttribute('role', 'status');
        empty.textContent = t('没有找到匹配的指南，试试搜「森空岛」「MAA」「宿舍」或「更新」。', '沒有找到符合的指南，試試搜「森空島」「MAA」「宿舍」或「更新」。', 'No matching guides. Try "Skland", "MAA", "dorm", or "update".');
        listHost.append(empty);
      }
      if (localGuide) return;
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
      foldSiteLinks(foot);
      listHost.append(foot);
    };
    const updateSearch = () => {
      docsQuery = searchInput.value;
      if (docsIssue) setDocsUrl('', '');
      docsIssue = '';
      docsIssueScroll = null;
      autoIssue = true;
      renderIndex();
      docsView.scrollTop = 0;
    };
    searchInput.addEventListener('input', updateSearch);
    searchInput.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) searchInput.blur();
    });
    searchClear.onclick = () => {
      searchInput.value = '';
      updateSearch();
      searchInput.focus({preventScroll: true});
    };
    renderIndex();
    docsBody.append(searchRow, count, listHost);
  }

  // Sign-in, recovery and registration share the site's live dialog. Only
  // adjust presentation. Keep the site's fields, actions and focus intact.
  (window.visualViewport || window).addEventListener('resize', () => {
    if (!loginDialog?.isConnected) return;
    const field = document.activeElement;
    if (field?.tagName !== 'INPUT' || !loginDialog.contains(field)) return;
    // Let the site resize the dialog first. Rotation may have changed which
    // container scrolls, even though the same input still owns focus.
    requestAnimationFrame(() => {
      if (field.isConnected && field === document.activeElement) {
        field.scrollIntoView({block: 'center', inline: 'nearest', behavior: 'instant'});
      }
    });
  });
  const emailHints = ['输入邮箱', '輸入電子郵件', 'Email address'];
  function localizeEmailHint(dialog) {
    const email = find('input[type="email"]', dialog);
    if (!email) return;
    const old = email.getAttribute('placeholder');
    const hint = emailHints[lang()];
    if (old !== hint && (old === 'name@example.com' || emailHints.includes(old))) {
      email.setAttribute('placeholder', hint);
    }
  }
  function brandAccountDialog(dialog) {
    if (!dialog) return;
    localizeEmailHint(dialog);
    if (find('.rm-auth-brand', dialog)) return;
    const brand = document.createElement('div');
    brand.className = 'rm-auth-brand';
    brand.setAttribute('aria-hidden','true');
    brand.innerHTML = '<b>RIIC</b><strong>' + t('可露希尔','可露希爾','RIIC') +
      '<span>' + t('基建终端','基建終端','Terminal') + '</span></strong><i></i>';
    dialog.prepend(brand);
    // The site reuses this scroll area for sign-in, registration and recovery.
    // Reset it only when switching forms, never during typing or validation.
    dialog.addEventListener('click', event => {
      const control = event.target.closest('[data-auth-action="secondary"], label + button');
      const form = control?.closest('[data-auth-wizard][data-auth-step="details"]');
      if (!form) return;
      requestAnimationFrame(() => {
        if (!form.isConnected) return;
        form.scrollTop = 0;
        const fields = find('[data-yeye-scroll]', form);
        if (fields) fields.scrollTop = 0;
      });
    }, true);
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
      if (path === '/changelog') link.onclick = event => { event.preventDefault(); openMobilePanel('log'); };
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
  function profileError(status) {
    const label = t('网站账号','網站帳號','Website account');
    card(label + (typeof status === 'number' ? ' · HTTP ' + status : ''),
      navigator.onLine === false ? t('网络已断开','網路已中斷','Offline') :
      status === 'timeout' ? t('请求超时','請求逾時','Timed out') :
      status === 429 ? t('请求频繁','請求頻繁','Rate limited') :
      status === 503 ? t('暂不可用','暫不可用','Unavailable') : t('加载失败','載入失敗','Load failed'));
    action(t('重试','重試','Retry'), refresh);
  }
  async function refresh() {
    if (!profile.hidden && !pendingScroll) pendingScroll = profile.scrollTop;
    clearInfo();
    if (profile.hidden || document.hidden) return;
    if (navigator.onLine === false) { profileError(); restoreProfileScroll(); return; }
    checkSkland();
    const controller = request = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let status;
    info.innerHTML = '<div class="rm-wait" role="status"></div>';
    find('.rm-wait', info).textContent = t('正在读取个人信息…','正在讀取個人資訊…','Loading profile…');
    try {
      const result = await fetch('/api/auth/get-session', {
        credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: {accept: 'application/json'}
      });
      if (!result.ok && result.status !== 401) { status = result.status; throw new Error(); }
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
      profileError(controller.signal.aborted ? 'timeout' : status);
    } finally {
      clearTimeout(timer);
      if (controller === request) restoreProfileScroll();
    }
  }
  function setProfile(show, resume = false) {
    if (!show) closeProfileGuide(false);
    if (show === !profile.hidden) return;
    if (!show) {
      profileScroll = pendingScroll || profile.scrollTop;
      pendingScroll = 0;
    }
    root.toggleAttribute('data-rm-profile', show);
    profile.hidden = !show;
    current(plan, !show && isSchedule(page));
    current(me, show || isMine(page));
    if (show) {
      const saved = resume && settingsReader;
      settingsReader = null;
      profile.scrollTop = 0;
      pendingScroll = resume ? profileScroll : 0;
      title.focus({preventScroll: true});
      pendingSkland = profileTab = '';
      reflectPreload();
      refresh();
      if (saved) openProfileGuide(saved);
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
    settingsReader = null;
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
    if (profileGuide) return closeProfileGuide();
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
    if (!target || target === page || jump) return;
    // Only the explicit mode switch may resume the other list. A newly
    // generated plan or "edit this plan" should still open at its own start.
    returnRoom = previousRoom?.page === target ? previousRoom : null;
    previousRoom = readRoomPosition();
    navigate(target);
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
    if (mobilePanel) { find('header button', mobilePanel).click(); return true; }
    if (closeGuideImage()) return true;
    if (page && !publicPages.includes(page) && find('[data-slot="combobox-content"]')) {
      const input = find('[role="combobox"][aria-expanded="true"]');
      if (input) {
        input.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));
        return true;
      }
    }
    const modal = Array.from(document.querySelectorAll(dialogs)).reverse().find(node => node.getClientRects().length);
    if (modal) {
      const filters = find('.rm-roster-toggle[aria-expanded="true"],.rm-bulk-toggle[aria-expanded="true"]', modal);
      if (filters?.getClientRects().length) { filters.click(); return true; }
      // The site's menus render in a portal. Close only the open menu, keeping
      // the drawer and its underlying page in place for the next Back press.
      if (modal.matches(drawer)) {
        const expanded = find(':is([data-sidebar-account-trigger],[data-game-switcher])[aria-expanded="true"]', modal);
        if (expanded) { expanded.click(); return true; }
      }
      const close = find(':scope > [data-slot="dialog-close"],[data-slot="sheet-close"],[data-slot="drawer-handle"] > button', modal) ||
        (modal.matches(drawer) && find('[data-sidebar="trigger"]', modal));
      const loading = modal.hasAttribute('data-website-account-dialog-loading') && !find('form', modal);
      if (close && !close.disabled && close.getClientRects().length &&
          !close.matches('[type="submit"],[aria-disabled="true"],[data-hold-to-confirm]') &&
          !modal.hasAttribute('data-ending-style') &&
          (loading || (!modal.matches('[aria-busy="true"]') && !find('[aria-busy="true"]', modal)))) close.click();
      return true;
    }
    if (profileGuide) {
      if (!docsBack()) closeProfileGuide();
      return true;
    }
    if (!profile.hidden) { setProfile(false); me.focus({preventScroll:true}); return true; }
    if (find('[data-agent-floating-panel]')) { find('[data-agent-floating-trigger]')?.click(); return true; }
    if (page === 'calculator' && lockedViews.size) {
      exportNotice();
      return true;
    }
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
    if (!group || roomSelect.disabled || !roomJump.isConnected) return;
    const board = roomJump.closest('[data-manual-editor-board],[data-app-scroll-area]');
    const target = Array.from(board.querySelectorAll(roomHeading))
      .find(el => el.closest('[data-list-room-group]').dataset.listRoomGroup === group);
    if (!target) return;
    if (target.getAttribute('aria-expanded') === 'false') target.click();
    const token = shiftAnchor = { target };
    const align = () => {
      if (token !== shiftAnchor || !roomArea || !target.isConnected || roomSelect.disabled) return;
      const delta = target.getBoundingClientRect().top - roomTop();
      if (Math.abs(delta) > 1) roomArea.scrollTop += delta;
      queueRoom();
    };
    requestAnimationFrame(() => {
      if (token !== shiftAnchor || !target.isConnected || roomSelect.disabled) return;
      target.focus({preventScroll:true});
      align();
      // Allow expanding rooms and late portraits to settle unless the user moved.
      setTimeout(align, 320);
    });
  };
  // The site names the file on tap but snapshots the live board after loading images.
  // Follow its actual export state, including failures and replaced toolbar controls.
  let exportToolbar;
  const lockedViews = new Map();
  const exportPortraits = [];
  let exportingBoard;
  function prepareExportBoard(board) {
    if (board === exportingBoard) return;
    for (const room of exportingBoard?.querySelectorAll('[data-rm-export-feedback]') || []) {
      room.removeAttribute('data-rm-export-feedback');
    }
    for (const img of exportPortraits) {
      if (img.getAttribute('loading') === 'eager') img.setAttribute('loading', 'lazy');
    }
    exportPortraits.length = 0;
    exportingBoard = board;
    if (!board) return;
    // html2canvas omits issue buttons. Keep each affected header at its measured
    // size even when portraits are off, without adding space to other rooms.
    for (const button of board.querySelectorAll('[data-list-room-group] [data-schedule-room] > span.absolute[data-html2canvas-ignore]')) {
      button.parentElement.setAttribute('data-rm-export-feedback', '');
    }
    if (board.hasAttribute('data-hide-images') || !canLoadImages()) return;
    // The exporter waits for the actual <img> nodes. A cached URL alone doesn't
    // wake the browser's lazy loader for portraits far below the viewport.
    for (const img of board.querySelectorAll('img[data-operator-portrait][loading="lazy"][src]')) {
      if (img.complete || img.closest('[hidden]') || !normalizeIconUrl(img.getAttribute('src'))) continue;
      exportPortraits.push(img);
      img.setAttribute('loading', 'eager');
    }
  }
  function syncExportControls() {
    const wasLocked = lockedViews.size > 0;
    const busy = exportToolbar?.isConnected && find('[data-calculator-export-actions] button[aria-busy="true"]', exportToolbar);
    const board = busy && find('[data-plan-board]', exportToolbar.parentElement);
    prepareExportBoard(board);
    const pending = new Set(busy ? exportToolbar.querySelectorAll(
      '[data-shift-tabs], [role="tablist"], select, button:not([aria-busy="true"])') : []);
    if (board) pending.add(board);
    for (const [control, disabledHere] of lockedViews) {
      if (pending.has(control)) continue;
      control.removeAttribute('inert');
      if (disabledHere) control.disabled = false;
      lockedViews.delete(control);
    }
    for (const control of pending) {
      if (control.hasAttribute('inert')) continue;
      const disabledHere = control.tagName === 'SELECT' && !control.disabled;
      if (disabledHere) control.disabled = true;
      control.setAttribute('inert', '');
      lockedViews.set(control, disabledHere);
    }
    if (wasLocked !== (lockedViews.size > 0)) {
      for (const target of [me, switcher.lastElementChild]) {
        if (lockedViews.size) target.setAttribute('aria-disabled', 'true');
        else target.removeAttribute('aria-disabled');
      }
      if (!lockedViews.size) find('#rm-feedback[data-rm-export]')?.remove();
    }
  }
  // inert was introduced after WebView 101. Retain keyboard scrolling and Back,
  // but don't let activation events change the board being captured.
  if (!('inert' in root)) for (const type of ['click','pointerdown','keydown']) {
    document.addEventListener(type, event => {
      if (!lockedViews.size || event.key === 'Tab' || event.key === 'Escape' ||
          !lockedViews.has(event.target.closest?.('[inert]'))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }
  const exportChanges = new MutationObserver(syncExportControls);
  function bindExportControls(area) {
    const toolbar = page === 'calculator' && area && find('[data-schedule-toolbar]', area);
    if (toolbar === exportToolbar) {
      if (lockedViews.size) syncExportControls();
      return;
    }
    exportChanges.disconnect();
    exportToolbar = toolbar;
    if (toolbar) exportChanges.observe(toolbar, {childList:true, subtree:true, attributes:true, attributeFilter:['aria-busy']});
    syncExportControls();
  }
  let roomArea, roomBoard, roomFrame = 0, shiftAnchor, lastRoom, previousRoom, returnRoom;
  function roomTop() {
    const header = Math.max(roomArea.getBoundingClientRect().top,
      find('[data-app-topbar]', roomArea)?.getBoundingClientRect().bottom ?? 57);
    const row = roomJump.parentElement;
    const style = getComputedStyle(row);
    return style.position === 'sticky' ? (parseFloat(style.top) || header) + row.offsetHeight + 10 : header + 7;
  }
  function readRoomPosition() {
    if (!roomArea || !roomBoard || !roomJump.isConnected || !roomArea.scrollTop) return null;
    const top = roomTop();
    for (const group of roomBoard.querySelectorAll('[data-plan-board] [data-list-room-group]')) {
      const bounds = group.getBoundingClientRect();
      if (bounds.top > top + 10) break;
      if (bounds.bottom <= top + 6) continue;
      // After the heading scrolls away, different cards within the same
      // facility group can change height independently when the device turns.
      let anchor = group;
      if (bounds.top < top - 24) {
        for (const card of group.querySelectorAll('[data-schedule-room]')) {
          if (card.getBoundingClientRect().bottom > top + 32) { anchor = card; break; }
        }
      }
      return { page, width: window.innerWidth, key: group.dataset.listRoomGroup,
        id: anchor.dataset.scheduleRoom, offset: anchor.getBoundingClientRect().top - top,
        label: find('h3', group)?.textContent.trim() };
    }
    return null;
  }
  function reflectRoom() {
    roomFrame = 0;
    // Search and accessibility actions may scroll without a pointer or key.
    if (shiftAnchor?.original && roomArea?.scrollTop !== shiftAnchor.top) shiftAnchor = null;
    lastRoom = readRoomPosition();
    // The final rooms can be too short to reach the top of the viewport.
    // Keep the user's choice until they scroll, even if scrollTop is clamped.
    const target = shiftAnchor?.target;
    const current = target?.isConnected && roomArea && roomArea.scrollHeight - roomArea.clientHeight - roomArea.scrollTop <= 1
      ? find('h3', target)?.textContent.trim() : lastRoom?.label;
    const label = current || t('设施','設施','Rooms');
    // Replacing the text node makes OverlayScrollbars remeasure the full board.
    const caption = find('span', roomJump).firstChild;
    if (caption && caption.nodeValue !== label) caption.nodeValue = label;
    const accessible = t('定位设施', '定位設施', 'Jump to facility');
    const name = current ? accessible + ' · ' + current : accessible;
    if (roomSelect.getAttribute('aria-label') !== name) roomSelect.setAttribute('aria-label', name);
  }
  function queueRoom() {
    if (!roomFrame) roomFrame = requestAnimationFrame(reflectRoom);
  }
  function saveShiftAnchor(e) {
    const tab = e.target.closest?.('[data-shift-tabs] [role="tab"]');
    if (!tab || !isSchedule(page) || lockedViews.size) return;
    // Reveal the selected duration without scrolling the board or its sticky header.
    requestAnimationFrame(() => {
      const row = tab.closest('[data-shift-tabs]');
      if (!row?.isConnected || tab.getAttribute('aria-selected') !== 'true' || row.scrollWidth <= row.clientWidth) return;
      const box = row.getBoundingClientRect(), item = tab.getBoundingClientRect();
      if (item.left < box.left) row.scrollLeft += Math.floor(item.left - box.left);
      else if (item.right > box.right) row.scrollLeft += Math.ceil(item.right - box.right);
    });
    if (!roomBoard?.contains(tab) || tab.getAttribute('aria-selected') === 'true') return;
    restoreRoom(readRoomPosition());
  }
  let resumeAnchor;
  function restoreRoom(position, rotating = false) {
    if (!position || !roomArea || position.page !== page || keyboardOpen || !profile.hidden) return;
    const area = roomArea;
    if (rotating) {
      // The manual toolbar changes height a frame later. Native anchoring
      // would move this scroller again and look like a requested jump.
      resumeAnchor?.();
      const s = area.style, key = 'overflow-anchor';
      const prior = s.getPropertyValue(key), priority = s.getPropertyPriority(key);
      s.setProperty(key, 'none', 'important');
      const resume = resumeAnchor = () => {
        if (resumeAnchor !== resume) return;
        resumeAnchor = null;
        if (s.getPropertyValue(key) === 'none' && s.getPropertyPriority(key) === 'important')
          s.setProperty(key, prior, priority);
      };
      setTimeout(resume, 320);
    }
    const token = shiftAnchor = rotating ? { original: position, top: area.scrollTop } : {};
    const restore = () => {
      if (shiftAnchor !== token || area !== roomArea || !area.isConnected || position.page !== page ||
          keyboardOpen || !profile.hidden || lockedViews.size || (rotating && area.scrollTop !== token.top)) return;
      const group = Array.from(roomBoard.querySelectorAll('[data-plan-board] [data-list-room-group]'))
        .find(node => node.dataset.listRoomGroup === position.key);
      if (!group) return;
      const next = position.id ? Array.from(group.querySelectorAll('[data-schedule-room]'))
        .find(card => card.dataset.scheduleRoom === position.id) : group;
      if (!next || !next.getClientRects().length) return;
      const rect = next.getBoundingClientRect();
      const target = roomTop() + Math.max(position.offset, 32 - rect.height);
      if (Math.abs(rect.top - target) > 1) area.scrollTop += rect.top - target;
      if (rotating) token.top = area.scrollTop;
      queueRoom();
    };
    requestAnimationFrame(() => requestAnimationFrame(restore));
    setTimeout(restore, 260);
  }
  document.addEventListener('click', saveShiftAnchor, true);
  for (const type of ['pointerdown','wheel','keydown']) {
    document.addEventListener(type, () => { shiftAnchor = returnRoom = null; }, {capture:true, passive:true});
  }
  window.addEventListener('resize', () => {
    if (lastRoom && lastRoom.width !== window.innerWidth && !modalOpen) {
      // A shorter card may clamp the offset. Keep the original until the user moves.
      restoreRoom(shiftAnchor?.original || lastRoom, true);
    }
    queueRoom();
  });
  function bindRoomJump(area) {
    const toolbar = area && (page === 'calculator' || page === 'manual') && find('[data-schedule-toolbar]', area);
    if (toolbar) toolbar.toggleAttribute('data-rm-shifts', toolbar.querySelectorAll('[data-shift-tabs] [role="tab"]').length > 1);
    const board = page === 'calculator' ? area : page === 'manual' && area &&
      find('[data-manual-editor-board][data-board-mode="edit"]', area);
    const controls = board && find('[data-schedule-view-controls]', board);
    const tabs = controls && (find('[data-shift-tabs]', controls)?.parentElement ||
      find('[data-manual-shift-actions]', controls) || controls);
    const groups = tabs && Array.from(board.querySelectorAll(roomHeading));
    const nextArea = groups && groups.length >= 2 ? area : null;
    if (roomArea !== nextArea) {
      roomArea?.removeEventListener('scroll', queueRoom);
      roomArea = nextArea;
      roomArea?.addEventListener('scroll', queueRoom, {passive:true});
      shiftAnchor = lastRoom = null;
    }
    roomBoard = nextArea && board;
    if (!nextArea) { roomJump.remove(); return; }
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
    if (roomJump.parentNode !== tabs) {
      if (tabs === controls) tabs.prepend(roomJump);
      else tabs.append(roomJump);
    }
    if (returnRoom?.page === page) {
      restoreRoom(returnRoom);
      returnRoom = null;
    }
    queueRoom();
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
    const dialog = training
      ? find('[data-slot="dialog-content"] [data-search-control] + [data-slot="tabs"]')?.closest('[data-slot="dialog-content"]')
      : find('[data-mastery-target-picker]');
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
  const schedulePicker = '[data-manual-operator-picker],[data-dorm-operator-grid],[data-manual-operbox-picker],[data-skill-filter-row]';
  let boxFooter;
  function syncBoxFooter(box) {
    const apply = box && find('[data-manual-operbox-apply]', box);
    const footer = box && find('[data-setup-footer]', box.closest('[data-setup-dialog]'));
    if (boxFooter) {
      if (apply === boxFooter.apply && boxFooter.button.parentElement === footer &&
          boxFooter.next === footer.children[1]) return;
      boxFooter.watch.disconnect();
      boxFooter.apply.removeAttribute('data-rm-forward');
      boxFooter.next.removeAttribute('data-rm-forward');
      boxFooter.button.remove();
      boxFooter = null;
    }
    if (!apply || !footer || footer.children.length !== 2 || !footer.lastElementChild.disabled) return;
    const next = footer.lastElementChild;
    const button = toolButton('rm-box-apply', 'check', '', () => {
      if (next.disabled && apply.isConnected && !apply.disabled && button.getClientRects().length) apply.click();
    });
    const count = find('[aria-live="polite"] strong', box);
    const update = () => {
      next.toggleAttribute('data-rm-forward', next.disabled);
      apply.toggleAttribute('data-rm-forward', next.disabled);
      button.disabled = apply.disabled;
      button.lastElementChild.textContent = apply.textContent.trim();
      if (count) button.ariaDescription = count.textContent;
    };
    const watch = new MutationObserver(update);
    watch.observe(next, {attributeFilter:['disabled']});
    watch.observe(apply, {attributeFilter:['disabled'], childList:true, subtree:true, characterData:true});
    if (count) watch.observe(count, {childList:true, subtree:true, characterData:true});
    update();
    footer.append(button);
    boxFooter = {apply, button, next, watch};
  }

  // Keep the native choices, dorm selection order, filters and pagination.
  function bindSchedulePickers() {
    const box = find('[data-setup-dialog] #setup-import-options [data-manual-operbox-picker][data-density="compact"]');
    if (box) pickControls(box, 'box');
    syncBoxFooter(box?.dataset.rmPick ? box : null);
    // Older WebViews throw on relational selectors, aborting the whole install.
    for (const body of document.querySelectorAll('[data-manual-operator-picker],[data-slot="dialog-body"]')) {
      if (body.hasAttribute('data-manual-operator-picker')) pickControls(body, 'room');
      else if (find('[data-dorm-operator-grid]', body)) pickControls(body, 'dorm');
    }
  }
  function pickControls(body, kind) {
    if (find('.rm-roster-toggle', body)) return;
    const box = kind === 'box';
    const search = find('[data-search-control]', body);
    const scroller = body.closest('[data-slot="scroll-area-viewport"]');
    const actions = box && find('[data-manual-operbox-actions]', body);
    const rowSelector = box
      ? '[data-manual-operbox-rarity-filter],[data-manual-operbox-profession-filter]' : '[data-skill-filter-row]';
    let rows = [...body.querySelectorAll(rowSelector)];
    if (!search || !scroller || !rows.length || (box && (!actions || actions.children.length !== 4))) return;
    body.dataset.rmPick = kind;
    // Keep the same picker layout and disclosure state without CSS :has().
    const dialog = body.closest('[data-slot="dialog-content"]');
    if (!box && dialog) dialog.dataset.rmPicker = kind;
    if (kind === 'room') {
      find('[data-manual-operator-choice],[data-manual-operator-placeholder]', body)?.parentElement.classList.add('rm-pick-grid');
    } else {
      for (const row of rows) {
        if (row.parentElement.parentElement === body) row.parentElement.classList.add('rm-pick-row');
      }
    }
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
    let rowSerial = 0;
    function linkRows() {
      for (const row of rows) {
        if (row.id) continue;
        let id;
        do { id = 'rm-' + kind + '-row-' + rowSerial++; } while (find('#' + id));
        row.id = id;
      }
      if (rows.length) toggle.setAttribute('aria-controls', rows.map(row => row.id).join(' '));
      else toggle.removeAttribute('aria-controls');
      if (box) return;
      const room = kind === 'room' && find('.flex > div > [data-skill-filter-row]', body)?.parentElement?.parentElement;
      if (room) { room.classList.add('rm-room-filter'); room.prepend(summary); }
      else body.firstElementChild.after(summary);
    }
    linkRows();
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
    // Room and skill rows can arrive after the rarity row. Keep the search and
    // toggle in place and ignore our own summary, button and result-grid writes.
    const includesRow = node => node.matches(rowSelector) || (node.childElementCount && node.querySelector(rowSelector));
    const changes = new MutationObserver(records => {
      if (kind === 'room') {
        if (!body.contains(toggle)) { changes.disconnect(); return; }
        if (records.some(r => r.type === 'childList' &&
          (hasMatch(r.addedNodes, includesRow) || hasMatch(r.removedNodes, includesRow)))) {
          rows = [...body.querySelectorAll(rowSelector)];
          linkRows();
        } else if (!records.some(r => r.target.closest?.(rowSelector))) return;
      }
      update();
    });
    const options = {subtree:true,childList:true,attributeFilter:['aria-selected']};
    if (kind === 'room') changes.observe(body, options);
    else for (const row of rows) changes.observe(row, options);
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
  function revealTarget(el) {
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex','-1');
    el.focus({preventScroll:true});
    el.scrollIntoView({block:'start'});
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
      summary.append(toolButton('rm-show-results', 'chevron', '', () => revealTarget(results)));
      find('h2', results)?.after(toolButton('rm-show-tags', 'chevron', t('调整标签','調整標籤','Edit tags'),
        () => revealTarget(next)));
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
  let chunkErrorUntil = 0;
  window.addEventListener('vite:preloadError', () => { if (page) chunkErrorUntil = Date.now() + 5000; });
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
      if (page && !next && Date.now() < chunkErrorUntil && !find('[data-workbench-shell]')) {
        const title = find('body > div > div > strong');
        if (title?.textContent === 'Something went wrong!' && title.nextElementSibling?.tagName === 'BUTTON') {
          const retry = document.createElement('button');
          retry.id = 'rm-reload';
          retry.type = 'button';
          retry.textContent = t('页面加载中断，重新加载','頁面載入中斷，重新載入','Page failed to load. Reload');
          retry.onclick = () => {
            if (navigator.onLine !== false) location.reload();
            else retry.textContent = t('请联网后重新加载','請連網後重新載入','Reconnect and reload');
          };
          title.parentElement.after(retry);
        }
      }
      if (next && next !== 'skland') { pendingSkland = ''; profileTab = ''; }
      setProfile(false);
      page = next;
      if (page && page !== 'manual' && page !== 'calculator') previousRoom = returnRoom = null;
      if (page === 'manual' || page === 'calculator') lastSchedule = page;
      if (restoring && page && page === originPage) {
        restoring = false;
        originPage = '';
        setProfile(true, true);
        if (Array.isArray(returnLog?.versions)) openMobilePanel('log', returnLog);
        returnLog = null;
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
      } else if (!profileGuide) {
        closeGuideImage();
        docsView.hidden = true;
        docsRendered = false;
      }
      if (page && page !== 'settings') settingsReader = null;
      if (isSchedule(page) && location.hash === mineHash) {
        history.replaceState(history.state, '', location.pathname + location.search);
        setProfile(true);
      }
      if (page === 'settings' && location.hash === '#riic-mobile-scheduling') {
        history.replaceState(history.state, '', location.pathname + location.search);
        settingsTarget = 'scheduling';
      }
    }
    const changed = locale !== lang();
    if (changed) { locale = lang(); labels(); }
    if (profileGuide && changed) renderDocs(false);
    bindExportControls(area);
    if (page === 'docs') {
      docsView.hidden = false;
      renderDocs(changed || pageChanged || !docsRendered);
      pageNavigation();
      current(plan, false);
      current(me, true);
      if (preloadEnabled && siteImagesEnabled()) queueBaseIcons();
      return;
    }
    if (page === 'manual' && area) {
      for (const input of area.querySelectorAll('[data-mood-simulation] [role="combobox"]')) {
        const trigger = input.parentElement?.querySelector('button');
        const label = input.getAttribute('aria-label') || input.labels?.[0]?.textContent.trim();
        if (trigger && label && !trigger.getAttribute('aria-label')) trigger.setAttribute('aria-label', label);
      }
    }
    if (page === 'changelog' && area && !find('.rm-log-tabs', area)) {
      const content = find('[data-app-content]', area) || area;
      content.prepend(logTabs(true));
    }
    bindSummary(area);
    bindRoomJump(area);
    bindPoster(area);
    if (!page) return;
    foldSiteLinks(find('footer.workbench-footer, main > footer.app-content-track'), pageChanged);
    dismissSchedulePopup();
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
    const loginWasOpen = !!loginDialog;
    loginDialog = open ? find('[data-website-account-dialog]') : null;
    if (open) { brandAccountDialog(loginDialog); bindRoster(); }
    if (open && isSchedule(page)) bindSchedulePickers();
    else if (boxFooter) syncBoxFooter(null);
    if (open && !modalOpen) revealDrawerItem();
    if (open !== modalOpen) root.toggleAttribute('data-rm-modal', open);
    if (!profile.hidden && !open && (modalOpen || changed)) refresh();
    if (!loginDialog && preloadEnabled && siteImagesEnabled()) {
      queueBaseIcons();
      if (loginWasOpen) schedulePreload(250);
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
    return node.matches(dialogs + ',[data-app-scroll-area],[data-app-topbar],[data-workbench-shell],footer.workbench-footer,[data-schedule-notice-pending]') ||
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
        (node.matches(summarySelector + ',[data-plan-board],[data-list-room-group],[data-shift-tabs],[data-schedule-view],[data-schedule-toolbar],[data-manual-editor-board]') ||
        (!summary?.isConnected && node.childElementCount && node.querySelector(summarySelector)) ||
        (!roomJump.isConnected && node.childElementCount && node.querySelector('[data-shift-tabs],[data-list-room-group]')))) ||
      (!observedPage?.isConnected && (node.matches('main,[data-docs-topbar],#about-content') ||
        node.querySelector('[data-app-scroll-area],main,#about-content')));
  }
  let imageScanTimer = 0;
  function queueImageScan() {
    if (imageScanTimer || loginDialog?.isConnected || !preloadEnabled || !siteImagesEnabled()) return;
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
      // The account dialog may replace the email field without reopening.
      if (loginDialog && record.type === 'childList' && record.addedNodes.length && loginDialog.contains(record.target)) {
        localizeEmailHint(loginDialog);
      }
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
    if (document.hidden) cancelPreloads();
    else if (preloadEnabled && siteImagesEnabled()) schedulePreload(250);
  });
  keyboard(keyboardOpen);
  sync();
  window[key] = {keyboard, back, uiVersion, usage, offlineIcons, updateResult, network, clearIconHistory};
})
