import { connectUpdates, reportResult } from "./updates-state";

// Only consume Back if a visible layer can handle it. A confirmation must
// keep ownership of its decision; never turn a Back press into a submit.
const key = Symbol.for("riic.endfield.ui");
function lastVisible(selector: string) {
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).reverse()
    .find(node => node.getClientRects().length && !node.closest('[hidden],[inert],[data-ending-style]'));
}
function dismiss(node: HTMLElement) {
  // A tap on a combobox arrow leaves focus on the trigger outside the list.
  // Escaping that trigger can also dismiss its parent roster or settings dialog.
  const active = document.activeElement;
  const target = active instanceof HTMLElement && node.contains(active) ? active : node;
  target.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", code:"Escape", bubbles:true, cancelable:true}));
}
// A previous Endfield URL can still be a different document after a reload.
// Only skip the exit check when the WebView confirms an in-page transition.
function backStaysInDocument() {
  const nav = (window as Window & { navigation?: {
    currentEntry?: { index: number };
    entries(): { index: number; sameDocument: boolean }[];
  } }).navigation;
  const index = nav?.currentEntry?.index;
  return !!nav && index !== undefined && index > 0 &&
    nav.entries().some(item => item.index === index - 1 && item.sameDocument);
}

export function bindDevice(closeDetail: () => boolean, hasUnsaved: () => boolean, canLeaveForUpdate?: () => boolean) {
  const root = document.documentElement;
  const device = {
    updates: connectUpdates,
    updateResult: reportResult,
    // A UI-only update leaves this document. Never use back() as a probe:
    // it may close an editor or navigate. Recovery views don't opt in.
    canApplyUpdate() {
      return !document.hidden && !lastVisible('dialog[open],[role="dialog"],[role="alertdialog"]') &&
        canLeaveForUpdate?.() === true;
    },
    keyboard(open: boolean) {
      root.toggleAttribute("data-ef-ime", open);
      if (open && document.activeElement?.matches("input,textarea,[contenteditable]")) {
        const field = document.activeElement;
        requestAnimationFrame(() => { if (document.activeElement === field) field.scrollIntoView({block:"nearest"}); });
      }
    },
    back(previousIsEndfield = false) {
      const modal = lastVisible('dialog[open]') ?? lastVisible('[role="dialog"],[role="alertdialog"]');
      const cancel = modal?.querySelector<HTMLButtonElement>('[data-rm-cancel]');
      // Reviews own Back even if a picker from the previous layer is still
      // mounted. A disabled cancellation must never fall through to navigation.
      if (cancel && modal?.matches('dialog[open],.rm-review,[role="alertdialog"]')) {
        if (!cancel.disabled) cancel.click();
        return true;
      }
      const picker = lastVisible('[role="listbox"],[role="menu"],[data-slot="popover-content"],[role="combobox"][aria-expanded="true"]');
      if (picker) { dismiss(picker); return true; }
      const filter = lastVisible('.rm-filter-button[aria-expanded="true"]');
      if (filter && (!modal || modal.contains(filter))) { filter.click(); return true; }
      if (modal) {
        const enlarged = modal.querySelector<HTMLButtonElement>('.rm-image-area button[aria-pressed="true"]');
        if (enlarged) { enlarged.click(); return true; }
        const close = cancel ?? modal.querySelector<HTMLButtonElement>('.ef-dialog-close,[data-slot="sheet-close"],[data-slot="dialog-close"],[data-sidebar="trigger"]');
        if (close && !close.disabled) close.click();
        else dismiss(modal);
        return true;
      }
      if (closeDetail()) return true;
      if (previousIsEndfield && backStaysInDocument()) return false;
      return hasUnsaved() ? "unsaved" : false;
    }
  };
  Object.defineProperty(window, key, { value:device, configurable:true });
  return () => { Reflect.deleteProperty(window, key); };
}
