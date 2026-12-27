(() => {
  if (window !== window.top || location.origin !== 'https://dj.riic.autos') return;
  const routes = [
    ['/', '自动排班', '自動排班', 'Auto', 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 15h3'],
    ['/manual', '手动排班', '手動排班', 'Manual', 'M14 5l5 5M4 20l5-1L21 7l-5-5L4 14z'],
    ['/skills', '技能 Wiki', '技能 Wiki', 'Skills', 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14'],
    ['/skland', '森空岛', '森空島', 'Skland', 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 6 0 0 1 16 0v2']
  ];
  const root = document.documentElement;
  function mount() {
    const main = document.querySelector('[data-slot="sidebar-inset"]:has([data-app-scroll-area="endfield"])');
    if (!main || document.body.dataset.appHydrated !== 'true') return false;
    if (main.querySelector('#rm-ef-nav')) return true;
    const style = document.createElement('style');
    style.textContent = `
      #rm-ef-head,#rm-ef-nav {display:flex;align-items:center;flex:none;color:var(--ef-ink);background:var(--ef-raised)}
      #rm-ef-head {order:-1;height:52px;padding:0 14px 0 56px;border-bottom:1px solid var(--ef-line);gap:10px}
      #rm-ef-head strong {font-size:16px;letter-spacing:1px}
      #rm-ef-head small {font:700 11px Bender,sans-serif;color:var(--ef-muted);letter-spacing:1px}
      #rm-ef-head a {margin-left:auto;display:flex;align-items:center;gap:6px;min-height:44px;font-size:13px;font-weight:600}
      #rm-ef-head a:before {content:"⇄";font-size:20px}
      main.ef-theme [data-endfield-mobile-navigation] {top:4px;left:6px;border:0;background:transparent}
      #rm-ef-nav {border-top:1px solid var(--ef-line);padding-bottom:env(safe-area-inset-bottom)}
      #rm-ef-nav a {flex:1;display:grid;justify-items:center;align-content:center;gap:3px;min-height:60px;font-size:12px;color:var(--ef-muted)}
      #rm-ef-nav svg {width:40px;height:26px;padding:3px;border-radius:6px}
      #rm-ef-nav [aria-current] {color:var(--ef-ink);font-weight:700}
      #rm-ef-nav [aria-current] svg {background:#ffe35a;color:#232119}
      @media(min-width:768px){#rm-ef-head{padding-left:16px}}
      @media(max-height:490px){#rm-ef-nav a{min-height:44px;display:flex;align-items:center;justify-content:center}}
    `;
    const head = document.createElement('div');
    head.id = 'rm-ef-head';
    head.innerHTML = '<strong></strong><small>ENDFIELD</small><a href="https://riic.autos/#riic-mobile-me"></a>';
    const nav = document.createElement('nav');
    nav.id = 'rm-ef-nav';
    for (const [path,,,, d] of routes) {
      const link = document.createElement('a');
      link.href = path;
      link.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8"><path d="' + d + '"/></svg><span></span>';
      nav.append(link);
    }
    function reflect() {
      const lang = /^en/i.test(root.lang) ? 3 : /TW|Hant|HK/i.test(root.lang) ? 2 : 1;
      head.firstChild.textContent = ['', '终末地', '終末地', 'Endfield'][lang];
      head.children[1].hidden = lang === 3;
      head.lastChild.textContent = lang === 3 ? 'Arknights' : '明日方舟';
      nav.ariaLabel = head.firstChild.textContent;
      Array.from(nav.children).forEach((link, i) => {
        link.lastChild.textContent = routes[i][lang];
        if (link.pathname === location.pathname) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    }
    reflect();
    document.head.append(style);
    main.append(head, nav);
    new MutationObserver(reflect).observe(root, {attributes:true, attributeFilter:['lang']});
    new MutationObserver(reflect).observe(document.head, {childList:true, subtree:true, characterData:true});
    window.addEventListener('pageshow', reflect);
    window.addEventListener('popstate', reflect);
  }
  if (mount() === false) {
    const observer = new MutationObserver(() => { if (mount() !== false) observer.disconnect(); });
    observer.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['data-app-hydrated']});
  }
})();
