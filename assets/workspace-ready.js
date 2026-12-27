// A cached UI is only on trial once the website itself has finished mounting.
// Keep the public paths aligned with the phone UI's hydration predicate.
(() => {
  if (window !== window.top || location.origin !== "https://riic.autos" || !document.body) return false;
  const path = location.pathname.split("/")[1];
  return (["about", "docs", "privacy", "terms", "wishes", "wishes2", "plush", "plan"].includes(path) &&
      document.body.dataset.appHydrated === "true") ||
    !!document.querySelector('[data-workbench-hydrated="true"] [data-app-scroll-area]');
})()
