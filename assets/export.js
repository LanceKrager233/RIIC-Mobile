(() => {
  const endfield = location.origin === "https://dj.riic.autos";
  if (window !== window.top || (!endfield && location.origin !== "https://riic.autos")) return false;
  const installed = Symbol.for("riic.mobile.export");
  if (window[installed]) return true;

  // The native bar background follows the same class as the mobile header and dock.
  let port, lastTheme;
  function syncTheme() {
    if (!port) return;
    const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
    if (lastTheme === theme) return;
    port.postMessage("riic:theme:" + theme);
    lastTheme = theme;
  }
  new MutationObserver(syncTheme).observe(document.documentElement, { attributeFilter: ["class"] });
  window.addEventListener("message", event => {
    if (!event.isTrusted || (event.source && event.source !== window)) return;
    if (event.data !== "riic:export" || event.ports.length !== 1) return;
    if (port) port.close();
    port = event.ports[0];
    lastTheme = undefined;
    syncTheme();
  });

  // downloadText revokes its URL immediately after a detached anchor's click.
  // Keep the Blob until revocation and start the read before click returns.
  const blobs = new Map();
  const create = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;
  URL.createObjectURL = function (file) {
    const url = create.call(URL, file);
    if (file instanceof Blob) blobs.set(url, file);
    return url;
  };
  URL.revokeObjectURL = function (url) {
    blobs.delete(String(url));
    return revoke.call(URL, url);
  };

  function save(link) {
    if (!port || !link || !link.download || !link.href.startsWith("blob:" + location.origin + "/")) return false;
    const blob = blobs.get(link.href);
    if (!blob) return false;
    const schedulePng = endfield && link.download === "endfield-schedule.png";
    if (endfield) {
      if (!navigator.userActivation?.isActive) return true;
      const allowed = schedulePng ? blob.type === "image/png" :
        /^endfield-(roster|schedule|workspace|storage-backup)\.json$/.test(link.download) &&
          /^application\/json(?:;|$)/i.test(blob.type);
      if (!blob.size || !allowed) {
        port.postMessage("!error");
        return true;
      }
    }
    const name = link.download.replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029/\\]/g, "_");
    const channel = port;
    if (blob.size > 8 * 1024 * 1024) {
      channel.postMessage("!size");
      return true;
    }
    const fail = () => channel.postMessage("!error");
    try {
      const reader = new FileReader();
      reader.onload = () => {
        const data = reader.result;
        const encoded = data.slice(data.lastIndexOf(",") + 1);
        // Report a mislabeled image before EndfieldRoutes rejects the PNG header.
        if (schedulePng && !encoded.startsWith("iVBORw0KGgoAAAAN")) return fail();
        channel.postMessage(name + "\n" + encoded);
      };
      reader.onabort = reader.onerror = fail;
      reader.readAsDataURL(blob);
    } catch {
      fail();
    }
    return true;
  }

  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!save(this)) return click.call(this);
  };
  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || !event.target.closest) return;
    if (save(event.target.closest("a[download]"))) event.preventDefault();
  });
  window[installed] = true;
  return true;
})()
