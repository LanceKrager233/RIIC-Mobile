import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { STORAGE_KEY } from "@riic/endfield-solver/model.mjs";
import { downloadJson, useWorkspace, WorkspaceProvider, WEBSITE_SESSION_CHANGE_EVENT, WEBSITE_SIGN_OUT_EVENT } from "@ef/state";
import { portable, type Portable } from "./backup-data";
import { useCopy } from "./labels";

// A failed session refresh is not a change of user. Only invalidate previews,
// undo snapshots and filters when the shared account has actually changed.
export function useSessionEpoch() {
  const [epoch, setEpoch] = useState(0);
  useLayoutEffect(() => {
    const changed = () => setEpoch(previous => previous + 1);
    window.addEventListener(WEBSITE_SESSION_CHANGE_EVENT, changed);
    window.addEventListener(WEBSITE_SIGN_OUT_EVENT, changed);
    return () => {
      window.removeEventListener(WEBSITE_SESSION_CHANGE_EVENT, changed);
      window.removeEventListener(WEBSITE_SIGN_OUT_EVENT, changed);
    };
  }, []);
  return epoch;
}

const StorageCheck = createContext<() => boolean>(() => false);
export function useStorageCheck() {
  return useContext(StorageCheck);
}

function StorageWatcher({ pause, children }: { pause: (before: Portable) => void; children: ReactNode }) {
  const { workspace, ready, storageError } = useWorkspace();
  const baseline = useRef<{ saved: string | null; pending: string } | null>(null);
  // A file picker may outlive the page's original view of disk. Recheck before
  // committing or undoing even if the storage event has not been delivered.
  // Both the last saved copy and a debounced provider write are valid.
  function verify() {
    if (!ready || !baseline.current) return false;
    try {
      const actual = localStorage.getItem(STORAGE_KEY);
      if (actual === baseline.current.pending) baseline.current.saved = actual;
      if (actual === baseline.current.saved) return true;
    } catch { /* Block destructive changes if the comparison is impossible. */ }
    pause(portable(workspace));
    return false;
  }
  useLayoutEffect(() => {
    if (!ready) return;
    const pending = JSON.stringify(workspace);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (baseline.current && !storageError && saved !== baseline.current.saved &&
          saved !== baseline.current.pending && saved !== pending) {
        pause(portable(workspace));
        return;
      }
      baseline.current = { saved, pending };
    } catch { baseline.current = null; }
    const timer = window.setTimeout(() => {
      if (!baseline.current) return;
      try {
        if (localStorage.getItem(STORAGE_KEY) === pending) baseline.current.saved = pending;
      } catch { /* The provider will surface a storage failure. */ }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [workspace, ready, storageError, pause]);
  useLayoutEffect(() => {
    if (!ready) return;
    const changed = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== null && event.key !== STORAGE_KEY)) return;
      if (event.newValue !== JSON.stringify(workspace)) pause(portable(workspace));
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [workspace, ready, pause]);
  return <StorageCheck.Provider value={verify}>{children}</StorageCheck.Provider>;
}

// If another Android window wrote the archive, unmount the stale provider so
// its pending save and pagehide handler cannot overwrite the other window.
export function MobileWorkspace({ children }: { children: ReactNode }) {
  const [previous, pause] = useState<Portable>();
  const t = useCopy();
  if (previous) return <main className="rm-ef-error rm-conflict">
    <h1>{t("本机配置已在其他窗口更改", "本機設定已在其他視窗變更", "Setup changed in another window")}</h1>
    <p role="alert">{t("本页已暂停保存。可以先导出本页的配置，再读取最新版本。", "此頁已暫停儲存。可以先匯出本頁設定，再讀取最新版本。", "Saving has stopped here. You can export this copy before loading the latest setup.")}</p>
    <button type="button" onClick={() => downloadJson("endfield-workspace.json", previous)}>
      {t("导出本页配置", "匯出本頁設定", "Export this copy")}</button>
    <button type="button" onClick={() => location.reload()}>
      {t("重新读取本机配置", "重新讀取本機設定", "Load latest setup")}</button>
  </main>;
  return <WorkspaceProvider><StorageWatcher pause={pause}>{children}</StorageWatcher></WorkspaceProvider>;
}
