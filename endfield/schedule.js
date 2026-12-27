// Mobile controls follow the live board. Facility names, operators and results
// continue to come from the page, including disabled or unbuilt facilities.
export default function installSchedule(main, area, t, openBackup) {
  const pageSelector = '.ef-schedule-page';
  const tabSelector = '.ef-manual-page > [data-slot="tabs"]';
  const jump = document.createElement('label');
  const caption = document.createElement('span');
  const select = document.createElement('select');
  const tip = document.createElement('span');
  const edit = document.createElement('button');
  const start = document.createElement('button');
  const instructions = document.createElement('p');
  const importRoster = document.createElement('a');
  importRoster.className = 'ef-text-action rm-ef-import';
  importRoster.href = '/backup';
  importRoster.textContent = t('导入名单', '匯入名單', 'Import roster');
  importRoster.onclick = event => {
    if (!openBackup || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openBackup();
  };
  start.type = 'button';
  start.className = 'rm-ef-start';
  start.setAttribute('aria-haspopup', 'dialog');
  start.textContent = t('选择干员', '選擇幹員', 'Choose operators');
  instructions.className = 'rm-ef-start-copy';
  const caution = document.createElement('p');
  caution.className = 'rm-ef-level-warning';
  caution.textContent = t('降低设施等级可能移除已排工位。调整总控中枢会重设其他设施等级和培养位。',
    '降低設施等級可能移除已排工位。調整總控中樞會重設其他設施等級和培養位。',
    'Lower levels can remove assigned slots. Changing the control center resets other facilities and growth plots.');
  jump.className = 'rm-ef-jump';
  caption.setAttribute('aria-hidden', 'true');
  jump.append(caption, select);
  tip.className = 'rm-ef-roster-hint';
  tip.setAttribute('role', 'status');
  edit.type = 'button';
  edit.className = 'rm-ef-return-edit';

  let page, toolbar, board, rooms = [], current, lastWidth = area.clientWidth;
  let simulation = false, savedPosition = null, frame = 0, renderFrame = 0;
  let restoreFrame = 0, restoreTimer = 0;
  let inputAnchor;

  function stickyLine() {
    return area.getBoundingClientRect().top + toolbar.getBoundingClientRect().height;
  }

  // At the bottom of a tall phone, or when two rooms share a tablet row,
  // multiple rooms may be visible at the same scroll position. Keep the
  // explicit selection until the user scrolls away.
  let pinned;
  function pin(room) {
    pinned?.node.removeAttribute('data-rm-jump');
    pinned = room && { node: room.node, scroll: area.scrollTop };
    room?.node.setAttribute('data-rm-jump', '');
  }

  function updatePosition() {
    frame = 0;
    if (!board?.isConnected || !rooms.length || !toolbar.isConnected) return;
    const top = stickyLine();
    const sticky = toolbar.getBoundingClientRect().bottom <= top + 2;
    if (pinned && (!pinned.node.isConnected || Math.abs(pinned.scroll - area.scrollTop) > 2)) pin();
    const room = (pinned && rooms.find(item => item.node === pinned.node)) ||
      rooms.find(item => item.node.getBoundingClientRect().bottom > top + 8) || rooms[rooms.length - 1];
    if (current !== room) {
      current = room;
      caption.textContent = room.name;
      select.setAttribute('aria-label', t('定位设施', '定位設施', 'Jump to facility') + ' · ' + room.name);
    }
    if (area.clientWidth === lastWidth && !restoreFrame && !restoreTimer) {
      const box = room.node.getBoundingClientRect();
      savedPosition = sticky
        ? { key: room.key, offset: box.top - top, pinned: !!pinned, width: lastWidth, height: box.height }
        : { scroll: area.scrollTop };
    }
  }
  function measure() {
    if (!frame && board) frame = requestAnimationFrame(updatePosition);
  }
  function cancelRestore() {
    cancelAnimationFrame(restoreFrame);
    clearTimeout(restoreTimer);
    restoreFrame = restoreTimer = 0;
  }

  // Evaluation or rotation can change the height of several rooms at once.
  // Restore only the same board, and never scroll against a new gesture.
  function restore(position) {
    cancelRestore();
    const anchor = board;
    const apply = () => {
      if (!anchor?.isConnected || anchor !== board) return;
      const room = rooms.find(item => item.key === position.key);
      if (room) {
        const rect = room.node.getBoundingClientRect();
        // A bottom-aligned room on a tall phone may otherwise land below
        // the viewport in landscape. Keep the reading fraction for long cards.
        const offset = position.width === area.clientWidth ? position.offset
          : position.pinned || position.offset >= 0 ? 5
          : position.offset * rect.height / Math.max(1, position.height);
        area.scrollTop += rect.top - stickyLine() - Math.max(offset, 44 - rect.height);
        if (position.pinned) pin(room);
      } else if (position.scroll != null) {
        area.scrollTop = position.scroll;
      }
    };
    restoreFrame = requestAnimationFrame(() => {
      restoreFrame = 0;
      apply();
      measure();
    });
    restoreTimer = setTimeout(() => {
      restoreTimer = 0;
      apply();
      measure();
    }, 260);
  }

  select.onchange = () => {
    cancelRestore();
    const value = select.value;
    select.selectedIndex = 0;
    if (value === 'top') {
      pin();
      area.scrollTop = 0;
    } else {
      const room = rooms.find(item => item.key === value);
      if (!room?.node.isConnected) return;
      area.scrollTop += room.node.getBoundingClientRect().top - stickyLine() - 5;
      pin(room);
    }
    measure();
  };

  edit.onclick = () => {
    page?.querySelector(tabSelector + ' [role="tab"]')?.click();
  };

  // Open the same roster editor as the toolbar. Its data and the solver
  // are available offline, so no account is required for the first run.
  start.onclick = () => page?.querySelector('.ef-title [data-roster-edit]:enabled')?.click();
  let guide;
  function syncGuide() {
    const target = document.documentElement.hasAttribute('data-ef-empty') ? page?.querySelector('.ef-schedule-empty') : null;
    if (target !== guide) {
      guide?.removeAttribute('data-rm-guide');
      instructions.remove();
      start.remove();
      importRoster.remove();
      guide = target || null;
      guide?.append(instructions, start, importRoster);
    }
    if (!guide) return;
    const offline = window.navigator.onLine === false;
    guide.setAttribute('data-rm-guide', offline ? 'offline' : 'online');
    instructions.textContent = offline
      ? t('选择干员或导入名单，核对精英化和技能。离线排班无需登录。',
        '選擇幹員或匯入名單，核對精英化與技能。離線排班無需登入。',
        'Choose operators or import a saved roster. Check elite stages and skills, then schedule offline without signing in.')
      : t('选择干员或导入本地名单。也可从森空岛同步干员和设施等级。',
        '選擇幹員或匯入本機名單。也可從森空島同步幹員與設施等級。',
        'Choose operators or import a saved roster. You can also sync operators and facility levels from Skland.');
  }

  // Native selects work with the Android picker and external keyboards.
  // These are navigation actions: selecting an item never starts a simulation.
  function sectionMenu(text, title) {
    const label = document.createElement('label');
    const span = document.createElement('span');
    const field = document.createElement('select');
    label.className = 'rm-ef-section-menu';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = text;
    field.setAttribute('aria-label', title);
    label.append(span, field);
    return (host, items, before) => {
      if (!host || items.length < 2) {
        label.remove();
        field.onchange = null;
        return;
      }
      const placeholder = new Option(title, '');
      placeholder.disabled = true;
      field.replaceChildren(placeholder, ...items.map(item => new Option(item.label, item.key)));
      field.selectedIndex = 0;
      field.onchange = () => {
        const target = items.find(item => item.key === field.value);
        field.selectedIndex = 0;
        target?.go();
      };
      if (label.parentElement === host) return;
      if (before) host.insertBefore(label, before);
      else host.append(label);
    };
  }

  const replayMenu = sectionMenu(t('前往', '前往', 'Go to'), t('定位回放内容', '定位回放內容', 'Jump to replay section'));
  const reportMenu = sectionMenu(t('设施', '設施', 'Rooms'), t('定位报告设施', '定位報告設施', 'Jump to report section'));

  // Keep the full translated tab names for accessibility. At large text
  // sizes only the replay view needs shorter captions beside its menu.
  let replayTabs;
  function replayLabels(tabs) {
    if (replayTabs?.root === tabs) return;
    if (replayTabs) {
      replayTabs.root.removeAttribute('data-rm-replay-tabs');
      for (const button of replayTabs.buttons) {
        button.removeAttribute('data-rm-short');
        if (replayTabs.named.has(button)) button.removeAttribute('aria-label');
      }
      replayTabs = null;
    }
    if (!tabs) return;
    const buttons = Array.from(page.querySelectorAll(tabSelector + ' [role=tab]'));
    if (buttons.length !== 2) return;
    const named = new Set();
    const labels = [t('编辑', '編輯', 'Edit'), t('回放', '回放', 'Replay')];
    buttons.forEach((button, index) => {
      button.setAttribute('data-rm-short', labels[index]);
      if (!button.hasAttribute('aria-label')) {
        button.setAttribute('aria-label', button.textContent.trim());
        named.add(button);
      }
    });
    tabs.setAttribute('data-rm-replay-tabs', '');
    replayTabs = { root: tabs, buttons, named };
  }

  function visitReplay(node) {
    cancelRestore();
    const detail = node.matches('details');
    if (detail) node.open = true;
    const place = () => {
      if (!simulation || !node.isConnected || (detail && !node.open)) return;
      area.scrollTop += node.getBoundingClientRect().top - stickyLine() - 6;
    };
    restoreFrame = requestAnimationFrame(() => {
      restoreFrame = 0;
      place();
      if (detail) node.querySelector('summary')?.focus({ preventScroll: true });
    });
    // Settings and statistics mount after the native toggle event.
    if (detail) restoreTimer = setTimeout(() => { restoreTimer = 0; place(); }, 180);
  }

  function syncReplay(tabs) {
    const panel = simulation && page.querySelector('#manual-simulation');
    replayLabels(panel ? tabs : undefined);
    if (!panel || !tabs) return replayMenu(null);
    const items = [{
      key: 'controls', label: t('回放控制', '回放控制', 'Playback controls'), go: () => visitReplay(panel)
    }];
    const charts = panel.querySelector('#moodCharts');
    if (charts) items.push({
      key: 'charts', label: t('心情与产率', '心情與產率', 'Morale and rates'), go: () => visitReplay(charts.closest('.rm-ef-replay') ?? charts)
    });
    for (const detail of panel.querySelectorAll(':scope > details.ef-step-report')) {
      const label = detail.querySelector('summary')?.textContent.trim();
      if (label) items.push({ key: label, label, go: () => visitReplay(detail) });
    }
    replayMenu(tabs, items);
  }

  function syncReport() {
    const body = document.querySelector('.ef-report-body');
    const header = body?.parentElement?.querySelector('.ef-dialog-header');
    if (!header) return reportMenu(null);
    function visit(room) {
      body.querySelector('[data-rm-report-room]')?.removeAttribute('data-rm-report-room');
      if (!room) { body.scrollTop = 0; return; }
      room.setAttribute('data-rm-report-room', '');
      body.scrollTop += room.getBoundingClientRect().top - body.getBoundingClientRect().top - 6;
    }
    const items = [{ key: 'top', label: t('报告概览', '報告概覽', 'Overview'), go: () => visit(null) }];
    for (const room of body.querySelectorAll('article.ef-result')) {
      const label = room.querySelector('h3')?.textContent.trim();
      if (label) items.push({ key: String(items.length), label, go: () => visit(room) });
    }
    reportMenu(header, items, header.querySelector('.ef-dialog-close'));
  }

  function labelPickers(root) {
    for (const trigger of root.querySelectorAll('.ef-field-control button[aria-haspopup="listbox"]')) {
      if (trigger.hasAttribute('aria-label') && !trigger.hasAttribute('data-rm-picker')) continue;
      const label = trigger.closest('.ef-field')?.querySelector('label')?.textContent.trim();
      if (!label) continue;
      const room = trigger.closest('[data-facility]')?.querySelector('h3')?.textContent.trim();
      trigger.setAttribute('aria-label', [room, label].filter(Boolean).join(' · '));
      trigger.setAttribute('data-rm-picker', '');
    }
  }

  // Production controls live in a portal outside the page scroller.
  function syncDialog() {
    syncReport();
    const dialog = document.querySelector('.ef-production-dialog');
    if (dialog) labelPickers(dialog);
    const levels = dialog?.querySelector('[data-facility-settings]');
    if (levels && document.documentElement.hasAttribute('data-ef-manual-draft')) {
      if (levels.previousElementSibling !== caution) levels.before(caution);
    } else {
      caution.remove();
    }
  }

  // The copy action also exists in replay, where the board is unmounted.
  // Read only the draft flag from MobileFrame, including time-only drafts.
  const copySelector = '.ef-manual-actions > button.ef-action--white:not([aria-haspopup]):enabled:last-child';
  const restoreSelector = '.ef-production-dialog [data-facility-settings] + div > button.ef-action:enabled';
  let confirmation = null, confirmedAction = null;

  function escapeConfirmation(event) {
    // The production dialog also listens for Escape. Close only its child.
    if (event.key !== 'Escape' || !confirmation) return;
    event.preventDefault();
    event.stopPropagation();
    dismissConfirmation();
  }

  function dismissConfirmation() {
    if (!confirmation) return false;
    window.removeEventListener('keydown', escapeConfirmation, true);
    window.removeEventListener('riic:endfield:cancel-account-restore', dismissConfirmation);
    confirmation.close();
    confirmation.remove();
    confirmation = null;
    return true;
  }

  function checkReplacement(event) {
    const copy = event.target.closest?.(copySelector);
    const source = copy || event.target.closest?.(restoreSelector);
    if (!source || source === confirmedAction) return;
    const draft = document.documentElement.hasAttribute('data-ef-manual-draft');
    if (copy && !draft) return;
    event.preventDefault();
    event.stopPropagation();
    if (confirmation) return;

    const modal = document.createElement('dialog');
    modal.className = 'rm-ef-replace';
    const title = document.createElement('h2');
    title.id = 'rm-ef-replace-title';
    title.textContent = copy ? t('覆盖手动排班？', '覆蓋手動排班？', 'Replace manual schedule?')
      : t('恢复账号实际配置？', '恢復帳號實際配置？', 'Restore account settings?');
    const warning = document.createElement('p');
    warning.id = 'rm-ef-replace-warning';
    warning.textContent = copy
      ? t('当前双班结果将替换已安排的干员和换班时间。', '目前雙班結果將取代已安排的幹員與換班時間。',
        'The two-shift result will replace your operator assignments and shift times.')
      : t('从森空岛恢复干员练度和技能，清除手动排班草稿。设施数据完整时也会恢复等级。生产偏好保留。',
        '從森空島恢復幹員練度與技能，清除手動排班草稿。設施資料完整時也會恢復等級。生產偏好保留。',
        'Restore operator progress and skills from Skland and clear the manual draft. Facility levels update only if the data is complete. Production preferences stay the same.');
    modal.setAttribute('aria-labelledby', title.id);
    modal.setAttribute('aria-describedby', warning.id);
    const actions = document.createElement('div');
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.autofocus = true;
    cancel.setAttribute('data-rm-cancel', '');
    cancel.textContent = t('取消', '取消', 'Cancel');
    cancel.onclick = dismissConfirmation;
    const replace = document.createElement('button');
    replace.type = 'button';
    replace.textContent = copy ? t('覆盖排班', '覆蓋排班', 'Replace schedule')
      : draft ? t('恢复并清除草稿', '恢復並清除草稿', 'Restore and clear draft') : t('恢复配置', '恢復配置', 'Restore settings');
    replace.onclick = () => {
      if (confirmation !== modal || !dismissConfirmation() || !source.isConnected ||
        !source.matches(copy ? copySelector : restoreSelector)) return;
      // Preserve the original React action and its validation. Authorize
      // just this dispatch on the original button, never a later action.
      confirmedAction = source;
      try { source.click(); } finally { confirmedAction = null; }
    };
    modal.oncancel = event => { event.preventDefault(); dismissConfirmation(); };
    actions.append(cancel, replace);
    modal.append(title, warning, actions);
    const host = copy ? document.body : source.closest('.ef-production-dialog');
    host.append(modal);
    confirmation = modal;
    if (!copy) window.addEventListener('riic:endfield:cancel-account-restore', dismissConfirmation);
    window.addEventListener('keydown', escapeConfirmation, true);
    modal.showModal();
  }

  function refresh() {
    const next = area.querySelector(pageSelector);
    const wasEditing = page === next && board?.hasAttribute('data-manual-board');
    if (page !== next) {
      dismissConfirmation();
      cancelRestore();
      savedPosition = null;
      simulation = false;
      forgetInput();
      page = next;
    }
    syncGuide();
    const wasSimulation = simulation;
    const manual = page?.classList.contains('ef-manual-page');
    const tabs = page?.querySelector(tabSelector);
    simulation = manual && !!page.querySelector('fieldset[data-manual-assignments][hidden]');
    if (simulation && wasEditing && !wasSimulation && tabs) {
      // A short replay replaces a potentially very tall board. Browser scroll
      // clamping can land at its bottom and hide the simulation controls.
      cancelRestore();
      restoreFrame = requestAnimationFrame(() => {
        restoreFrame = 0;
        if (!simulation || !tabs.isConnected) return;
        area.scrollTop = 0;
        if (area.clientHeight < 400) {
          area.scrollTop = Math.max(0, tabs.getBoundingClientRect().top - area.getBoundingClientRect().top);
        }
      });
    }
    if (manual && tabs) {
      labelPickers(page);
      const heading = page.querySelector('.ef-title-copy');
      if (tip.parentElement !== heading) heading?.append(tip);
      tip.textContent = t('先编辑名单，再安排工位', '先編輯名單，再安排工位', 'Add operators to start');
    } else {
      tip.remove();
    }
    const empty = simulation && page.querySelector('#manual-simulation .ef-empty');
    if (empty) {
      edit.textContent = t('返回编辑排班', '返回編輯排班', 'Back to editor');
      if (edit.parentElement !== empty) empty.append(edit);
    } else {
      edit.remove();
    }

    syncReplay(tabs);
    board = page?.querySelector('[data-manual-board], [data-schedule-board]');
    toolbar = manual ? tabs : page?.querySelector('.ef-result-toolbar');
    current = null;
    if (!board || !toolbar) {
      pin();
      jump.remove();
      rooms = [];
      return;
    }
    // The grid places the growth chamber above manufacturing on phones. Use
    // the visual order instead of assuming the DOM order or a fixed room list.
    rooms = Array.from(board.querySelectorAll('.ef-facility-tile[data-facility]'), node => ({
      node, key: node.dataset.facility, name: node.querySelector('h3')?.textContent.trim()
    })).filter(item => item.name).sort((a, b) =>
      a.node.offsetTop - b.node.offsetTop || a.node.offsetLeft - b.node.offsetLeft);
    if (rooms.length >= 2) {
      if (jump.parentElement !== toolbar) toolbar.append(jump);
      const placeholder = new Option(t('定位设施', '定位設施', 'Jump to facility'), '');
      placeholder.disabled = true;
      select.replaceChildren(placeholder, new Option(t('回到顶部', '回到頂部', 'Back to top'), 'top'),
        ...rooms.map(room => new Option(room.name, room.key)));
      select.selectedIndex = 0;
    } else {
      jump.remove();
    }
    if (manual && wasSimulation && !simulation && savedPosition) restore(savedPosition);
    measure();
  }

  function queueRefresh() {
    if (!renderFrame) renderFrame = requestAnimationFrame(() => {
      renderFrame = 0;
      refresh();
    });
  }

  // Ignore chart ticks, animated counters and our own captions.
  const observer = new MutationObserver(changes => {
    if (changes.some(({ target }) => target.matches?.(
      '.ef-page-content,.ef-schedule-page,.ef-schedule-result,[data-manual-assignments],.ef-ship-board,' +
      '#manual-simulation > .ef-section,#manual-simulation .ef-step-report,.ef-facility-tile > header h3'
    ))) queueRefresh();
  });
  observer.observe(area, { childList: true, subtree: true });
  // Android can resize the WebView either side of its keyboard callback.
  // Save the room before either event clamps the scroll range at the bottom.
  const typing = () => document.documentElement.hasAttribute('data-ef-ime');
  function rememberInput({ target }) {
    if (!typing() && board?.isConnected && target.matches?.('input,textarea')) {
      inputAnchor = { board, position: savedPosition };
    }
  }
  function forgetInput() { inputAnchor = null; }
  function showInput() {
    const field = document.activeElement;
    if (field?.matches?.('.ef-manual-hour input,#manual-simulation input')) {
      field.scrollIntoView({ block: 'nearest' });
    }
  }
  const portals = new MutationObserver((changes = []) => {
    if (changes.some(change => change.attributeName === 'data-ef-ime')) {
      if (typing()) showInput();
      else {
        if (inputAnchor?.board === board && inputAnchor?.position) restore(inputAnchor.position);
        forgetInput();
      }
    }
    syncDialog();
  });
  portals.observe(document.body, { childList: true });
  portals.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ef-manual-draft', 'data-ef-ime'] });
  const onResize = () => {
    if (area.clientWidth !== lastWidth) {
      lastWidth = area.clientWidth;
      queueRefresh();
      // A facility or product selected in landscape may be off the right
      // edge in portrait. Reveal it horizontally without moving the page.
      if (simulation) for (const active of page.querySelectorAll('#moodCharts [role=tab][aria-selected=true]')) {
        const row = active.closest('[role=tablist]');
        if (!row || row.scrollWidth <= row.clientWidth) continue;
        const tab = active.getBoundingClientRect(), bounds = row.getBoundingClientRect();
        if (tab.right > bounds.right) row.scrollLeft += tab.right - bounds.right + 2;
        else if (tab.left < bounds.left) row.scrollLeft += tab.left - bounds.left - 2;
      }
      if (board?.isConnected && savedPosition?.key) restore(savedPosition);
    } else if (typing()) showInput();
  };
  document.body.addEventListener('click', checkReplacement, true);
  document.body.addEventListener('focusin', rememberInput, true);
  document.body.addEventListener('pointerdown', rememberInput, true);
  area.addEventListener('touchmove', forgetInput, { passive: true });
  area.addEventListener('wheel', forgetInput, { passive: true });
  area.addEventListener('scroll', measure, { passive: true });
  window.addEventListener('resize', onResize);
  window.addEventListener('online', syncGuide);
  window.addEventListener('offline', syncGuide);
  const inputs = ['pointerdown', 'touchstart', 'keydown', 'wheel'];
  for (const type of inputs) main.addEventListener(type, cancelRestore, { capture: true, passive: true });

  function back() {
    if (dismissConfirmation()) return true;
    if (!simulation) return false;
    const opened = Array.from(page.querySelectorAll('#manual-simulation details[open]'));
    const active = opened.find(item => item.contains(document.activeElement)) ||
      opened.find(item => {
        const box = item.getBoundingClientRect();
        const view = area.getBoundingClientRect();
        return box.bottom > view.top && box.top < view.bottom;
      });
    if (!active) return false;
    cancelRestore();
    active.open = false;
    active.querySelector('summary')?.focus({ preventScroll: true });
    return true;
  }
  function destroy() {
    observer.disconnect();
    portals.disconnect();
    dismissConfirmation();
    document.body.removeEventListener('click', checkReplacement, true);
    document.body.removeEventListener('focusin', rememberInput, true);
    document.body.removeEventListener('pointerdown', rememberInput, true);
    area.removeEventListener('touchmove', forgetInput);
    area.removeEventListener('wheel', forgetInput);
    for (const trigger of document.querySelectorAll('[data-rm-picker]')) {
      trigger.removeAttribute('data-rm-picker');
      trigger.removeAttribute('aria-label');
    }
    caution.remove();
    replayLabels();
    replayMenu(null);
    reportMenu(null);
    document.querySelector('[data-rm-report-room]')?.removeAttribute('data-rm-report-room');
    area.removeEventListener('scroll', measure);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('online', syncGuide);
    window.removeEventListener('offline', syncGuide);
    guide?.removeAttribute('data-rm-guide');
    instructions.remove();
    start.remove();
    importRoster.remove();
    for (const type of inputs) main.removeEventListener(type, cancelRestore, true);
    cancelAnimationFrame(frame);
    cancelAnimationFrame(renderFrame);
    cancelRestore();
    pin();
    jump.remove();
    tip.remove();
    edit.remove();
  }
  refresh();
  syncDialog();
  return { refresh, back, destroy };
}
