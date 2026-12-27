// Mobile controls follow the live board. Facility names, operators and results
// continue to come from the page, including disabled or unbuilt facilities.
export default function installSchedule(main, area, t) {
  const pageSelector = '.ef-schedule-page';
  const tabSelector = '.ef-manual-page > [data-slot="tabs"]';
  const jump = document.createElement('label');
  const caption = document.createElement('span');
  const select = document.createElement('select');
  const tip = document.createElement('span');
  const edit = document.createElement('button');
  const start = document.createElement('button');
  const instructions = document.createElement('p');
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
    if (board.hasAttribute('data-manual-board') && !restoreFrame && !restoreTimer) {
      savedPosition = sticky
        ? { key: room.key, offset: room.node.getBoundingClientRect().top - top, pinned: !!pinned }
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

  // A newly mounted editor may grow once its evaluation arrives. Restore only
  // the same room on the same page, and never scroll against a new gesture.
  function restore(position) {
    cancelRestore();
    const anchor = board;
    const apply = () => {
      if (!anchor?.isConnected || anchor !== board) return;
      const room = rooms.find(item => item.key === position.key);
      if (room) {
        const rect = room.node.getBoundingClientRect();
        area.scrollTop += rect.top - stickyLine() - Math.max(position.offset, 44 - rect.height);
        if (position.pinned) pin(room);
      } else if (position.scroll != null) {
        area.scrollTop = position.scroll;
      }
    };
    restoreFrame = requestAnimationFrame(() => {
      restoreFrame = 0;
      apply();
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
      guide = target || null;
      guide?.append(instructions, start);
    }
    if (!guide) return;
    const offline = window.navigator.onLine === false;
    guide.setAttribute('data-rm-guide', offline ? 'offline' : 'online');
    instructions.textContent = offline
      ? t('勾选已有干员，设置精英化阶段和技能。离线也能生成排班，无需登录。',
        '勾選已有幹員，設定精英化階段與技能。離線也能產生排班，無需登入。',
        'Choose your operators, elite stages and skills. You can generate schedules offline without signing in.')
      : t('手动选择干员，设置精英化阶段和技能。也可从森空岛同步干员和设施等级。',
        '手動選擇幹員，設定精英化階段與技能。也可從森空島同步幹員與設施等級。',
        'Select your operators, elite stages and skills, or sync your roster and facility levels from Skland.');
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
        'Restore operator progress and skills from Skland and clear the manual draft. Complete facility data restores levels. Production preferences stay the same.');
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
  const portals = new MutationObserver(syncDialog);
  portals.observe(document.body, { childList: true });
  portals.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ef-manual-draft'] });
  const onResize = () => {
    if (area.clientWidth !== lastWidth) {
      lastWidth = area.clientWidth;
      queueRefresh();
    }
  };
  document.body.addEventListener('click', checkReplacement, true);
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
    active.open = false;
    active.querySelector('summary')?.focus({ preventScroll: true });
    return true;
  }
  function destroy() {
    observer.disconnect();
    portals.disconnect();
    dismissConfirmation();
    document.body.removeEventListener('click', checkReplacement, true);
    for (const trigger of document.querySelectorAll('[data-rm-picker]')) {
      trigger.removeAttribute('data-rm-picker');
      trigger.removeAttribute('aria-label');
    }
    caution.remove();
    area.removeEventListener('scroll', measure);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('online', syncGuide);
    window.removeEventListener('offline', syncGuide);
    guide?.removeAttribute('data-rm-guide');
    instructions.remove();
    start.remove();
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
