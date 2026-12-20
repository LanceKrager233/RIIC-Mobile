// Invoked by MainActivity only on the production workbench.
(function installMobile(css, keyboardOpen) {
  if (window !== window.top || location.origin !== 'https://riic.autos') return;
  const key = Symbol.for('riic.mobile.ui');
  if (window[key]) { window[key].keyboard(keyboardOpen); return; }

  // The app hydrates the entire document. Wait before adding siblings or
  // children to the server-rendered markup, even if WebView finished loading.
  const hydrated = '[data-workbench-hydrated="true"] [data-app-scroll-area]';
  if (!document.querySelector(hydrated)) {
    const pending = {keyboard(open) { keyboardOpen = open; }, back() { return false; }};
    window[key] = pending;
    const ready = new MutationObserver(() => {
      if (!document.querySelector(hydrated)) return;
      ready.disconnect();
      delete window[key];
      installMobile(css, keyboardOpen);
    });
    ready.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['data-workbench-hydrated']});
    return;
  }

  const root = document.documentElement;
  const find = (selector, scope = document) => scope.querySelector(selector);
  const lang = () => /^en/i.test(root.lang) ? 2 : /TW|Hant|HK/i.test(root.lang) ? 1 : 0;
  const t = (cn, tw, en) => [cn, tw, en][lang()];
  const glyph = {
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4M16.5 3v4M3 10.5h18M7.5 15h3M14 15h2.5M7.5 18h3"/>',
    person: '<circle cx="12" cy="7.5" r="4.2"/><path d="M4.5 21v-1.5a5.5 5.5 0 0 1 5.5-5.4h4a5.5 5.5 0 0 1 5.5 5.4V21"/>',
    menu: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    eye: '<path d="M2 12s3.4-7 10-7 10 7 10 7-3.4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    hide: '<path d="m3 3 18 18M9.5 5.3Q11 5 12 5c6.6 0 10 7 10 7s-.9 2-2.9 3.9M5.3 7C3.2 9 2 12 2 12s3.4 7 10 7c1.7 0 3.2-.4 4.5-1M10 10a3 3 0 0 0 4 4"/>',
    copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    settings: '<path d="m9.6 2.5-.8 2.4-2 1.1-2.4-.4-2.1 3.6 1.6 1.9v2l-1.6 1.8 2.1 3.6 2.4-.4 2 1.1.8 2.3h4.8l.8-2.3 2-1.1 2.4.4 2.1-3.6-1.6-1.8v-2l1.6-1.9-2.1-3.6-2.4.4-2-1.1-.8-2.4Z"/><circle cx="12" cy="12" r="3.4"/>',
    sliders: '<path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>',
    moon: '<path d="M20.8 14.5A9.2 9.2 0 0 1 9.5 3.2 9.2 9.2 0 1 0 20.8 14.5Z"/><path d="M16 3v5m-2.5-2.5h5"/>',
    guide: '<path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14"/>',
    history: '<path d="M3 5v5h5M3.4 10a9 9 0 1 1 .7 6M12 7v5l3 2"/>',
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
  const pageElement = () => find('[data-workbench-shell]:not([data-docs-shell]) [data-app-scroll-area]');
  const originalMenu = () => find('[data-app-topbar] [data-sidebar="trigger"]') ||
    find('[data-agent-chat] [data-sidebar="trigger"]') || find('[data-sidebar="trigger"]');
  const isSchedule = page => ['calculator', 'manual', 'mower'].includes(page);
  const isMine = page => ['settings', 'changelog'].includes(page);
  let page = '', locale = -1, modalOpen = false, request, jump, frame, observedPage;
  let settingsTarget = '', originPage = '', restoring = false;
  function keyboard(open) { root.toggleAttribute('data-rm-ime', open); }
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
          try { history.replaceState({...history.state, riicMobileProfile: page}, ''); } catch {}
        };
      } else {
        item.type = 'button';
        item.onclick = action;
      }
      parent.append(item);
      return item;
    }
    const prefs = group(t('常用设置', '常用設定', 'Preferences'));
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
    const help = group(t('帮助与关于', '說明與關於', 'Help & information'));
    row(help, 'guide', t('使用指南','使用指南','User guide'), '/docs');
    row(help, 'history', t('更新日志','更新日誌','Changelog'), '/changelog');
    row(help, 'about', t('关于我们','關於我們','About us'), '/about');
  }

  function reflectTheme() {
    find('[role="switch"]', options)?.setAttribute('aria-checked', String(root.classList.contains('dark')));
  }
  new MutationObserver(reflectTheme).observe(root, {attributes:true, attributeFilter:['class']});
  function openSettings(target) {
    settingsTarget = target;
    if (page !== 'settings') originPage = page;
    setProfile(false);
    if (page === 'settings') positionSettings();
    else navigate('settings');
  }
  function positionSettings() {
    if (!settingsTarget || page !== 'settings') return;
    const target = find(settingsTarget === 'top' ? '[data-settings-header]' : '[data-settings-group="scheduling"]');
    if (!target) return;
    settingsTarget = '';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (target.isConnected) target.scrollIntoView({block:'start', behavior:'instant'});
    }));
  }
  // Restore the profile when returning from a separate document in WebView.
  if (performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
    originPage = history.state?.riicMobileProfile || '';
    restoring = !!originPage;
  }
  function clearReturnMarker() {
    if (!history.state?.riicMobileProfile) return;
    const {riicMobileProfile, ...state} = history.state;
    try { history.replaceState(state, ''); } catch {}
  }
  clearReturnMarker();
  window.addEventListener('pageshow', event => {
    if (event.persisted) clearReturnMarker();
  });
  window.addEventListener('popstate', () => { restoring = !!originPage; });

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
  async function refresh() {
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
    } finally { clearTimeout(timer); }
  }
  function setProfile(show) {
    if (show === !profile.hidden) return;
    root.toggleAttribute('data-rm-profile', show);
    profile.hidden = !show;
    current(plan, !show && isSchedule(page));
    current(me, show || isMine(page));
    if (show) {
      profile.scrollTop = 0;
      title.focus({preventScroll: true});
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
    originPage = '';
    settingsTarget = '';
    const wasProfile = !profile.hidden;
    setProfile(false);
    if (!isSchedule(page)) navigate('calculator');
    else if (!wasProfile) {
      const area = pageElement();
      const scroller = area && (find('[data-overlayscrollbars-viewport]', area) || area);
      scroller?.scrollTo({top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    }
  };
  me.onclick = () => {
    if (profile.hidden) setProfile(true);
    else profile.scrollTop = 0;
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
  document.addEventListener('click', event => {
    if (!profile.hidden && event.target.closest?.('[data-primary-navigation-page], [data-sidebar-account-trigger], [data-onboarding-trigger]')) setProfile(false);
  }, true);

  function back() {
    const modal = Array.from(document.querySelectorAll(dialogs)).pop();
    if (modal) {
      const close = find('[data-slot="dialog-close"],[data-slot="sheet-close"],[data-slot="drawer-handle"] > button', modal) ||
        (modal.matches(drawer) && find('[data-sidebar="trigger"]', modal));
      if (close && !close.disabled) close.click();
      return true;
    }
    if (find('[data-agent-floating-panel]')) { find('[data-agent-floating-trigger]')?.click(); return true; }
    if (!profile.hidden) { setProfile(false); return true; }
    if (find('[data-calculator-more-tools][open]')) { find('[data-calculator-more-tools]').open = false; return true; }
    // The site's Escape shortcut can also cancel a running calculation.
    // Use the existing search control to clear the filter and restore focus.
    if (page === 'calculator' && matchMedia('(max-width: 767px)').matches &&
        find('[data-calculator-setup-group] > button[aria-expanded="true"]')) {
      const clear = find('[data-calculator-controls] label > input + button');
      if (clear?.getClientRects().length && !clear.disabled) { clear.click(); return true; }
    }
    return false;
  }
  // Keep the original result mounted. Its buttons, drawer and drone controls
  // belong to the site, and must retain their state across folds.
  const summarySelector = 'section[data-plan-result-summary]';
  const fold = document.createElement('button');
  fold.type = 'button';
  fold.className = 'rm-summary-toggle';
  fold.innerHTML = '<strong></strong><span class="rm-match"></span><span class="rm-fold-label"></span>' + icon('chevron');
  const summaryChanges = new MutationObserver(updateFold);
  let summary = null;
  function updateFold() {
    if (!summary) return;
    const open = summary.dataset.rmSummary === 'open';
    const name = find('[data-plan-primary-details-trigger] strong', summary)?.textContent.trim() ||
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
    const next = page === 'calculator' ? find(summarySelector, area) : null;
    if (next !== summary) {
      summaryChanges.disconnect();
      if (summary) delete summary.dataset.rmSummary;
      fold.remove();
      summary = next;
    }
    if (!summary) return;
    // Only enhance the known layout. Leave a redesigned site fully usable.
    const grid = find(':scope > [data-animation-revision]', summary);
    if (fold.parentNode !== summary && grid && find('[data-plan-primary-details-trigger]', grid)) {
      if (!grid.id) grid.id = 'rm-summary-body';
      fold.setAttribute('aria-controls', grid.id);
      summary.prepend(fold);
      summary.dataset.rmSummary = 'closed';
      summaryChanges.observe(grid, {childList:true, subtree:true, attributeFilter:['aria-valuenow']});
    }
    updateFold();
  }
  const pageChanges = new MutationObserver(schedule);
  function sync() {
    frame = 0;
    finishJump();
    const area = pageElement();
    if (area !== observedPage) {
      pageChanges.disconnect();
      observedPage = area;
      if (area) pageChanges.observe(area, {attributes:true, attributeFilter:['data-app-scroll-area']});
    }
    const next = area?.dataset.appScrollArea || '';
    if (page !== next) {
      setProfile(false);
      page = next;
      if (restoring && page && page === originPage) {
        restoring = false;
        originPage = '';
        setProfile(true);
      } else if (page && page !== 'settings') {
        settingsTarget = '';
        originPage = '';
        restoring = false;
      }
      surface.hidden = !page;
      if (page) root.dataset.rmPage = page;
      else root.removeAttribute('data-rm-page');
    }
    const changed = locale !== lang();
    if (changed) { locale = lang(); labels(); }
    bindSummary(area);
    if (!page) return;
    positionSettings();
    const bar = find('[data-app-topbar] > .app-content-track', area);
    if (bar && (page === 'calculator' || page === 'manual')) {
      bar.removeAttribute('data-rm-label');
      if (switcher.parentElement !== bar) bar.append(switcher);
      for (const button of switcher.children) current(button, button.dataset.mode === page);
    } else {
      if (switcher.isConnected) switcher.remove();
      if (bar) bar.dataset.rmLabel = document.title.split(' · ')[0] || 'RIIC';
    }
    current(plan, profile.hidden && isSchedule(page));
    current(me, !profile.hidden || isMine(page));
    const open = !!find(dialogs);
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
          record.target.matches?.('[data-workbench-shell],[data-slot="sidebar-inset"],[data-base-ui-portal]') ||
          (record.type === 'childList' && [...record.addedNodes, ...record.removedNodes].some(node =>
              node.nodeType === 1 && (node.matches(dialogs + ',[data-app-scroll-area],[data-app-topbar],[data-workbench-shell]') ||
              (page === 'calculator' && (node.matches(summarySelector) ||
                (!summary?.isConnected && node.childElementCount && node.querySelector(summarySelector)))) ||
              (!observedPage?.isConnected && node.querySelector('[data-app-scroll-area]')))))) {
        schedule();
        return;
      }
    }
  });
  observer.observe(document.body, {childList:true, subtree:true});
  observer.observe(root, {attributes:true, attributeFilter:['lang']});
  if (document.querySelector('title')) new MutationObserver(schedule).observe(document.querySelector('title'), {childList:true});
  document.addEventListener('visibilitychange', () => { if (!profile.hidden) refresh(); });
  window[key] = {keyboard, back};
  keyboard(keyboardOpen);
  sync();
})
