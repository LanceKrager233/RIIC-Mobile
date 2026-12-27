import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { STORAGE_KEY } from "@riic/endfield-solver/model.mjs";
import { downloadJson, useWorkspace, WorkspaceProvider, WEBSITE_SESSION_CHANGE_EVENT, WEBSITE_SIGN_OUT_EVENT } from "@ef/state";
import { emptySetup, portable, type Portable } from "./backup-data";
import { useCopy } from "./labels";
import { checkArchive } from "./archive-check";
import { bindDevice } from "./device";
import { Recovery } from "./recovery";
import { archiveIsCurrent, archivePending, planArchive, readArchive, STORAGE_CONFLICT, unreadableOriginal } from "./workspace-storage";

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

const StorageCheck = createContext<{ verify: () => boolean; original?: string; blankFallback: boolean }>({
  verify: () => false, blankFallback: false
});
export function useArchiveStatus() {
  return useContext(StorageCheck);
}
export function useStorageCheck() {
  return useArchiveStatus().verify;
}

function StorageWatcher({ pause, children }: {
  pause: (before: Portable | null) => void;
  children: ReactNode;
}) {
  const { workspace, ready, storageError, repairStorage } = useWorkspace();
  const [loaded, setLoaded] = useState(false);
  // Check before a conflict invalidates the original. A blank fallback
  // isn't a backup of the unreadable archive, but real edits still count.
  const original = useMemo(() => storageError ? unreadableOriginal() : undefined, [storageError]);
  const blankFallback = !!original && emptySetup(workspace);
  useLayoutEffect(() => {
    // Android can stop a background WebView before its next timer or pagehide.
    // Ask the paired provider to save only an already-planned, valid change.
    const background = () => {
      if (document.hidden && ready && loaded && !storageError && archivePending() && archiveIsCurrent()) {
        repairStorage();
      }
    };
    document.addEventListener("visibilitychange", background);
    return () => document.removeEventListener("visibilitychange", background);
  }, [ready, loaded, storageError, repairStorage]);
  // The initial read and the provider's own restore are separate. Don't offer
  // to export a copy during startup until we know this is the user's draft.
  useLayoutEffect(() => {
    if (ready) planArchive(JSON.stringify(workspace));
    const conflict = () => pause(loaded && !blankFallback ? portable(workspace) : null);
    const changed = (event: StorageEvent) => {
      if (event.key === null || event.key === STORAGE_KEY) archiveIsCurrent();
    };
    window.addEventListener(STORAGE_CONFLICT, conflict);
    window.addEventListener("storage", changed);
    if (ready && !loaded) {
      if (archiveIsCurrent()) setLoaded(true);
      else pause(null);
    }
    return () => {
      window.removeEventListener(STORAGE_CONFLICT, conflict);
      window.removeEventListener("storage", changed);
    };
  }, [workspace, ready, blankFallback, loaded, pause]);
  return <StorageCheck.Provider value={{ verify: () => loaded && archiveIsCurrent(), original, blankFallback }}>
    {children}
  </StorageCheck.Provider>;
}

// If another Android window wrote the archive, unmount the stale provider so
// its pending save and pagehide handler cannot overwrite the other window.
export function MobileWorkspace({ children }: { children: ReactNode }) {
  const [previous, pause] = useState<Portable | null>();
  const confirmReload = useRef<HTMLDialogElement>(null);
  const [initial] = useState(() => {
    let raw: string | null;
    try { raw = readArchive(); }
    catch { return undefined; }
    return { protectedCopy: checkArchive(raw) };
  });
  const t = useCopy();
  useLayoutEffect(() => {
    if (initial && previous === undefined) return;
    document.documentElement.dataset.efMobile = "recovery";
    document.body.dataset.appHydrated = "true";
  }, [initial, previous]);
  // Conflict handling unmounts the workbench. Keep the draft guard alive
  // while its only remaining copy is on the recovery screen.
  useLayoutEffect(() => {
    if (previous) return bindDevice(() => false, () => true);
  }, [previous]);
  if (!initial || previous === null) return <main id="rm-ef-conflict" className="rm-ef-error rm-conflict">
    <h1>{t("无法确认本机存档", "無法確認本機存檔", "Could not verify local data")}</h1>
    <p role="alert">{t("存档无法读取或已在其他窗口更改。已暂停加载和保存，请关闭其他窗口，检查存储权限后重试。",
      "存檔無法讀取或已在其他視窗變更。已暫停載入和儲存，請關閉其他視窗並檢查儲存權限後重試。",
      "Local data could not be read or changed in another window. Loading and saving are paused. Close other windows and check storage access before retrying.")}</p>
    <a href="https://riic.autos/#riic-mobile-me">{t("返回明日方舟", "返回明日方舟", "Back to Arknights")}</a>
    <button type="button" onClick={() => location.reload()}>{t("重新读取", "重新讀取", "Retry")}</button>
  </main>;
  if (initial.protectedCopy) return <Recovery archive={initial.protectedCopy} />;
  if (previous) return <main id="rm-ef-conflict" className="rm-ef-error rm-conflict">
    <h1>{t("无法确认本机存档", "無法確認本機存檔", "Could not verify local data")}</h1>
    <p role="alert">{t("存档已变更或无法读取，已暂停保存。可先导出本页草稿，再读取本机最新存档。导出的草稿不含原始存档和同步备份。", "存檔已變更或無法讀取，已暫停儲存。可先匯出此頁草稿，再讀取本機最新存檔。匯出的草稿不含原始存檔和同步備份。", "Local data changed or could not be read. Saving is paused. You can export this page’s draft before reloading. It excludes the original archive and synced backup.")}</p>
    <button type="button" onClick={() => downloadJson("endfield-workspace.json", previous)}>
      {t("导出本页草稿", "匯出此頁草稿", "Export page draft")}</button>
    <button type="button" onClick={() => confirmReload.current?.showModal()}>
      {t("重新读取本机配置", "重新讀取本機設定", "Load latest setup")}</button>
    <dialog ref={confirmReload} aria-labelledby="rm-discard-title" aria-describedby="rm-discard-note">
      <h2 id="rm-discard-title">{t("放弃本页草稿？", "放棄本頁草稿？", "Discard this draft?")}</h2>
      <p id="rm-discard-note">{t(
        "重新读取后，未导出的修改将无法找回。本机存档不会被覆盖。",
        "重新讀取後，未匯出的變更將無法復原。本機存檔不會被覆寫。",
        "Unsaved edits will be lost unless you exported a copy. Your stored setup will remain unchanged."
      )}</p>
      <button type="button" data-rm-cancel onClick={() => confirmReload.current?.close()}>
        {t("保留草稿", "保留草稿", "Keep draft")}</button>
      <button type="button" onClick={() => location.reload()}>
        {t("放弃草稿并重新读取", "放棄草稿並重新讀取", "Discard and reload")}</button>
    </dialog>
  </main>;
  return <WorkspaceProvider><StorageWatcher pause={pause}>{children}</StorageWatcher></WorkspaceProvider>;
}
