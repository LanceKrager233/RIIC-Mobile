import { connectUpdates, reportResult } from "./updates-state";

// Only consume Back if a visible layer can handle it. A confirmation must
// keep ownership of its decision; never turn a Back press into a submit.
const key = Symbol.for("riic.endfield.ui");
function lastVisible(selector: string) {
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).reverse()
    .find(node => node.getClientRects().length && !node.closest('[hidden],[inert],[data-ending-style]'));
}
function dismiss(node: HTMLElement) {
  const target = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
    ? document.activeElement : node;
  target.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", code:"Escape", bubbles:true, cancelable:true}));
}
export function bindDevice(closeDetail: () => boolean) {
  const root = document.documentElement;
  const device = {
    updates: connectUpdates,
    updateResult: reportResult,
    keyboard(open: boolean) {
      root.toggleAttribute("data-ef-ime", open);
      if (open && document.activeElement?.matches("input,textarea,[contenteditable]")) {
        const field = document.activeElement;
        requestAnimationFrame(() => { if (document.activeElement === field) field.scrollIntoView({block:"nearest"}); });
      }
    },
    back() {
      const picker = lastVisible('[role="listbox"],[role="menu"],[data-slot="popover-content"],[role="combobox"][aria-expanded="true"]');
      if (picker) { dismiss(picker); return true; }
      const modal = lastVisible('[role="dialog"],[role="alertdialog"],dialog[open]');
      const filter = lastVisible('.rm-filter-button[aria-expanded="true"]');
      if (filter && (!modal || modal.contains(filter))) { filter.click(); return true; }
      if (modal) {
        const close = modal.querySelector<HTMLButtonElement>('[data-rm-cancel],.ef-dialog-close,[data-slot="sheet-close"],[data-slot="dialog-close"],[data-sidebar="trigger"]');
        if (close && !close.disabled) close.click();
        else dismiss(modal);
        return true;
      }
      if (closeDetail()) return true;
      return false;
    }
  };
  Object.defineProperty(window, key, { value:device, configurable:true });
  return () => { Reflect.deleteProperty(window, key); };
}
