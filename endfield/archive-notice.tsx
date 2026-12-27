import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, FolderSync, RotateCcw, X } from "lucide-react";
import { useWorkspace } from "@ef/state";
import { useAccount } from "@ef/account";
import { RESULT_STORAGE_KEY } from "@ef/result-cache";
import { CACHE_STATUS } from "./workspace-storage";
import { useCopy } from "./labels";
import "./archive-notice.css";

function LocalDataHelp() {
  const { workspace, storageError, locale } = useWorkspace();
  const { session } = useAccount();
  const t = useCopy();
  const [host, attach] = useState<HTMLElement>();
  useLayoutEffect(() => {
    const page = document.querySelector("[data-app-content]");
    if (!page) return;
    const observer = new MutationObserver(find);
    function find() {
      const description = page?.querySelector<HTMLElement>('[data-settings-group="local-data"] > .ef-settings-description');
      if (description) {
        observer.disconnect();
        attach(description);
      }
    }
    observer.observe(page, { childList:true, subtree:true });
    find();
    return () => observer.disconnect();
  }, [locale, session?.user.id]);
  const sensitive = !!(workspace.rosterSource || workspace.sklandRoster || storageError);
  if (!host) return null;
  return createPortal(<span className="rm-setup-help">
    {sensitive && <strong>{t("本页导出的完整存档可能包含角色标识或同步备份，请勿公开分享。",
      "此頁匯出的完整存檔可能包含角色識別碼或同步備份，請勿公開分享。",
      "Full backups on this page may contain character IDs or synced data. Keep them private.")}</strong>}
    <Link to="/backup">
      <FolderSync aria-hidden size={17} />
      {t("导入或导出不含账号标识的配置", "匯入或匯出不含帳號識別碼的設定", "Import or export a setup without account IDs")}
      <ArrowRight aria-hidden size={15} />
    </Link>
  </span>, host);
}

// Before the shared provider discards an obsolete result, remember only that
// there was one. The provider remains the sole reader of the cached payload.
export function ArchiveNotice({ path }: { path: string }) {
  const { workspace, ready, storageError, result, busy } = useWorkspace();
  const t = useCopy();
  const [pendingFailure, setPendingFailure] = useState(false);
  useLayoutEffect(() => {
    const status = (event: Event) => setPendingFailure(!(event as CustomEvent<boolean>).detail);
    window.addEventListener(CACHE_STATUS, status);
    return () => window.removeEventListener(CACHE_STATUS, status);
  }, []);
  const [hadCache] = useState(() => {
    try { return localStorage.getItem(RESULT_STORAGE_KEY) !== null; }
    catch { return false; }
  });
  const [reason, setReason] = useState<"invalid" | "changed">();
  const initialized = useRef(false);
  const previous = useRef({ result, workspace });
  useLayoutEffect(() => {
    if (!ready) return;
    if (result || busy) setReason(undefined);
    else if (!initialized.current && hadCache && !storageError) setReason("invalid");
    else if (previous.current.result && previous.current.workspace !== workspace) setReason("changed");
    previous.current = { result, workspace };
    initialized.current = true;
  }, [ready, result, busy, workspace, storageError, hadCache]);
  if (path === "/settings") return <LocalDataHelp />;
  if (pendingFailure && !storageError) return <aside className="rm-archive rm-archive-warning" role="alert">
    <AlertTriangle aria-hidden size={18} />
    <span>{!result ? t("配置已保存，旧结果未能清理，请按新配置重新生成。",
      "設定已儲存，舊結果未能清除，請依新設定重新產生。", "Setup saved. The old result could not be cleared. Generate a new schedule.") :
      t("本机配置已保存，排班结果缓存未能更新。请先导出需要保留的结果。",
      "本機設定已儲存，排班結果快取未能更新。請先匯出需要保留的結果。",
      "Setup saved, but the cached schedule could not be updated. Export any result you need to keep.")}
      {result && path !== "/backup" && <> <Link to="/backup">{t("前往导出", "前往匯出", "Export")}</Link></>}</span>
  </aside>;
  if (path === "/backup") return null;
  if (storageError && path !== "/") return <aside className="rm-archive rm-archive-warning" role="alert">
    <AlertTriangle aria-hidden size={18} />
    <span>{storageError} <Link to="/settings">{t("前往设置", "前往設定", "Open settings")}</Link></span>
  </aside>;
  if (path !== "/" || !reason || busy || result || storageError) return null;
  return <aside className="rm-archive" role="status">
    <RotateCcw aria-hidden size={17} />
    <span>{reason === "invalid" ? t("上次排班结果已失效，请按当前名单和配置重新生成。",
      "上次排班結果已失效，請依目前名單與設定重新產生。", "The previous result is out of date. Generate a schedule using your current roster and setup.")
      : t("配置有变化，请重新生成排班。", "設定已變更，請重新產生排班。", "Your setup changed. Generate a new schedule.")}</span>
    <button type="button" aria-label={t("关闭提示", "關閉提示", "Dismiss")} onClick={() => setReason(undefined)}><X aria-hidden size={17}/></button>
  </aside>;
}
