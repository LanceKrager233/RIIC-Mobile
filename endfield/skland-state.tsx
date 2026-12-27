import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Download, RefreshCw } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useAccount } from "@ef/account";
import { downloadJson, useWorkspace as useSharedWorkspace } from "@ef/state";
import { DialogFrame } from "@ef/components/DialogFrame";
import { operatorName } from "@ef/i18n/game-data";
import type { SklandSyncReport } from "@ef/skland-sync-report";
import type { Workspace } from "@riic/endfield-solver/model.mjs";
import { sklandFeedbackText, type SklandFeedbackKey } from "@ef/skland-feedback-text";
import { SKLAND_DISCOVERY } from "./skland-client";
import { needsReview, vacatedSlots } from "./sync-review";
import { assignmentCount, portable } from "./backup-data";
import { useStorageCheck } from "./workspace";
import { useCopy } from "./labels";
import "./skland-state.css";

export { WEBSITE_SIGN_OUT_EVENT, WEBSITE_SESSION_CHANGE_EVENT } from "@ef/state";

type Shared = ReturnType<typeof useSharedWorkspace>;
type Sync = {
  before: Workspace;
  after: Workspace;
  report: SklandSyncReport;
  character: string;
  lost: number;
  publish: () => void;
};
type Effects = {
  report?: Parameters<Shared["reportSklandSync"]>;
  snapshot?: Parameters<Shared["setSklandSnapshot"]>[0];
};
const Review = createContext<((decision?: Sync) => void) | null>(null);

// The paired refresh button is disabled for all outstanding Skland requests.
// Discard any previous approval as soon as a new sync is requested, even if
// it later fails. Never allow a refresh and an old "Apply" to race.
const Refreshing = createContext<((busy: boolean) => void) | null>(null);
export function useRefreshGuard(busy: boolean) {
  const update = useContext(Refreshing);
  const reset = useContext(Review);
  useLayoutEffect(() => { update?.(busy); }, [busy, update]);
  return () => reset?.();
}

// Only SklandPage receives this hook. The paired Web client computes the
// proposed workspace, match status and complete report. Delay publication of
// that exact proposal until approval. Its read-only character view can stay open.
export function useWorkspace() {
  const shared = useSharedWorkspace();
  const review = useContext(Review);
  if (!review) throw new Error("Skland review provider is missing");
  let staging: Effects | undefined;
  const update: Shared["update"] = propose => {
    if (typeof propose !== "function") throw new Error("Expected a Skland sync callback");
    shared.update(before => {
      const effects: Effects = {};
      staging = effects;
      let after: Workspace;
      try { after = propose(before); }
      finally { staging = undefined; }
      const args = effects.report;
      if (!args?.[1] || !("snapshot" in effects)) throw new Error("Incomplete Skland sync");
      const report = args[1];
      const publish = () => {
        shared.reportSklandSync(...args);
        shared.setSklandSnapshot(effects.snapshot ?? null);
      };
      if (!needsReview(before, after, report)) {
        review();
        publish();
        return after;
      }
      const lost = vacatedSlots(before, after);
      shared.setSklandSyncActivity(null);
      shared.setSklandSyncReport(null);
      shared.setSklandSyncDetailsOpen(false);
      shared.setSklandSnapshot(null);
      const role = typeof effects.snapshot === "object" && effects.snapshot?.role;
      const character = role ? [role.name, role.serverName].filter(Boolean).join(" · ") : "";
      review({ before, after, report, character, lost, publish });
      return before;
    });
  };
  const reportSklandSync: Shared["reportSklandSync"] = (...args) => {
    if (staging) staging.report = args;
    else shared.reportSklandSync(...args);
  };
  const setSklandSnapshot: Shared["setSklandSnapshot"] = value => {
    if (staging) staging.snapshot = value;
    else {
      review();
      shared.setSklandSnapshot(value);
    }
  };
  return { ...shared, update, reportSklandSync, setSklandSnapshot };
}

export function SyncDecisions({ children, waiting }: { children: ReactNode; waiting: boolean }) {
  const { workspace, update, busy, locale, storageError, t: translate } = useSharedWorkspace();
  const account = useAccount();
  const verify = useStorageCheck();
  const t = useCopy();
  const [refreshing, setRefreshing] = useState(false);
  const [failure, setFailure] = useState<SklandFeedbackKey>();
  const [retrying, setRetrying] = useState(false);
  useLayoutEffect(() => {
    // Only replace the first discovery, never an already loaded profile
    // after a transient foreground failure.
    let initialized = false;
    function discovery(event: Event) {
      const reason = (event as CustomEvent<SklandFeedbackKey | null>).detail;
      if (!reason) initialized = true;
      else if (!initialized) setFailure(reason);
    }
    window.addEventListener(SKLAND_DISCOVERY, discovery);
    return () => window.removeEventListener(SKLAND_DISCOVERY, discovery);
  }, []);
  useLayoutEffect(() => {
    if (!waiting) return;
    // The account/role picker portal is a sibling of the shell. Only hide
    // selectors owned by this page, leaving unrelated roster filters alone.
    const popups = new Set<HTMLElement>();
    for (const name of ["skland-account", "skland-role"]) {
      const controls = document.getElementById(name)?.getAttribute("aria-controls")?.split(/\s+/) ?? [];
      for (const id of controls) {
        const popup = document.getElementById(id)?.closest<HTMLElement>('[data-slot="combobox-content"]');
        if (popup) { popups.add(popup); popup.setAttribute("data-rm-verifying", ""); }
      }
    }
    return () => { for (const popup of popups) popup.removeAttribute("data-rm-verifying"); };
  }, [waiting]);
  const reopen = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<Sync>();
  const live = useRef<Sync | undefined>(undefined);
  const [open, show] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  function review(next?: Sync) {
    live.current = next;
    setPending(next);
    // A delayed response may arrive while a drawer or roster confirmation
    // is open. Leave the review available without stealing its focus.
    show(!!next && !document.querySelector('[role="dialog"],[role="alertdialog"],dialog[open]'));
  }
  const current = pending && pending.before === workspace;
  const locked = !current || waiting || refreshing || busy || !!storageError || !account.session || account.pending || account.failed || !!account.busy;
  function apply() {
    if (locked || !pending || live.current !== pending || !verify()) return;
    review();
    update(before => {
      if (before !== pending.before) return before;
      pending.publish();
      return pending.after;
    });
  }
  const report = pending?.report;
  const count = pending && assignmentCount(pending.before);
  const cleared = pending?.before.manual && !pending.after.manual;
  const lost = pending?.lost;
  if (failure) return <section className="ef-page rm-access rm-sync-unavailable" data-rm-discovery-error="">
    <h1>{t("暂时无法读取森空岛账号", "暫時無法讀取森空島帳號", "Could not load Skland accounts")}</h1>
    <p role="alert">{sklandFeedbackText(failure, translate)}</p>
    <p>{t("本机名单和排班仍可用。暂时无需重新绑定。", "本機名單與排班仍可使用。暫時無需重新綁定。",
      "Your local roster and schedules are available. You don’t need to reconnect your account.")}</p>
    <div className="rm-access-local">
      <button type="button" aria-busy={retrying || waiting} disabled={retrying || waiting || !!account.busy}
        onClick={async () => {
          if (retrying || waiting || account.busy) return;
          setRetrying(true);
          try { if (await account.refresh()) setFailure(undefined); }
          finally { setRetrying(false); }
        }}>
        <RefreshCw aria-hidden size={16} />{t("重试读取账号", "重試讀取帳號", "Retry accounts")}
      </button>
      <Link to="/">{t("去排班", "前往排班", "Schedule")}</Link>
    </div>
  </section>;
  return <Review.Provider value={review}><Refreshing.Provider value={setRefreshing}>
    {waiting && !open && <p className="rm-session-wait" role="status">
      {t("正在核对 RIIC 登录状态…", "正在核對 RIIC 登入狀態…", "Checking your RIIC session…")}
    </p>}
    {pending && !waiting && <aside hidden={open} className="rm-skland-local" role="status">
      <span>{current ? t("仅查看角色数据，已保留本机排班。", "僅檢視角色資料，已保留本機排班。",
        "Viewing character data only. Local setup kept.") : t("配置已变化，请重新同步。", "設定已變更，請重新同步。", "Setup changed. Sync again.")}</span>
      {current && <button ref={reopen} disabled={waiting || refreshing} onClick={() => show(true)}>{t("核对变更", "核對變更", "Review changes")}</button>}
    </aside>}
    <div className="rm-session-content" aria-busy={waiting}>
      {children}
    </div>
    {pending && report && open && <Dialog.Root open onOpenChange={show}>
      <Dialog.Portal>
        <Dialog.Backdrop forceRender className="ef-dialog-backdrop rm-sync-mask" />
        <DialogFrame className="rm-review rm-sync-review" initialFocus={cancel}
          data-rm-verifying={waiting ? "" : undefined}
          finalFocus={() => reopen.current ?? false} closeLabel={t("关闭", "關閉", "Close")}
          title={t("更新本机排班配置？", "更新本機排班設定？", "Update local setup?")}
          description={t("已读取森空岛角色数据。保留本机配置仍可查看角色和仓库。",
            "已讀取森空島角色資料。保留本機設定仍可檢視角色和倉庫。",
            "Skland data loaded. You can view the character and inventory without replacing your local setup.")}
          footer={<>
            <button type="button" data-rm-cancel ref={cancel} onClick={() => show(false)}>
              {t("保留本机", "保留本機", "Keep local")}</button>
            <button type="button" data-rm-import disabled={locked} onClick={apply}>
              {t("应用同步", "套用同步", "Apply sync")}</button>
          </>}>
          {!waiting && pending.character && <p className="rm-sync-character"><bdi>{pending.character}</bdi></p>}
          {cleared ? <p className="rm-transfer-warning">{t("应用后将清空手动排班，当前已排 " + count + " 个工位。",
            "套用後將清空手動排班，目前已排 " + count + " 個工位。",
            "Applying clears the manual draft (" + count + (count === 1 ? " staffed slot)." : " staffed slots)."))}</p> :
            !!lost && <p className="rm-transfer-warning">{t("人员或设施有变化，手动排班将空出 " + lost + " 个工位。",
              "人員或設施有變更，手動排班將空出 " + lost + " 個工位。",
              lost === 1 ? "One manual slot will be vacated." : lost + " manual slots will be vacated.")}</p>}
          <div className="rm-transfer-counts">
            <div><span>{t("干员总数", "幹員總數", "Roster size")}</span><strong>{report.beforeCount} → {report.afterCount}</strong></div>
            <div><span>{t("新增", "新增", "Added")} {report.added.length} · {t("练度变更", "練度變更", "Training changed")} {report.updated.length}
              {" · "}{t("设施变更", "設施變更", "Facilities changed")} {report.facilities.length}</span></div>
          </div>
          {report.added.length > 0 && <details>
            <summary>{t("将加入干员", "將加入幹員", "Added operators")} ({report.added.length})</summary>
            <p>{report.added.map(op => operatorName(op.name, locale)).join(locale === "en" ? ", " : "、")}</p>
          </details>}
          {report.removed.length > 0 && <details>
            <summary>{t("将移除干员", "將移除幹員", "Removed operators")} ({report.removed.length})</summary>
            <p>{report.removed.map(op => operatorName(op.name, locale)).join(locale === "en" ? ", " : "、")}</p>
          </details>}
          {report.updated.length > 0 && <details>
            <summary>{t("练度变更", "練度變更", "Training changed")} ({report.updated.length})</summary>
            {report.updated.map(op => <p key={op.name}>{operatorName(op.name, locale)}　{
              op.before.elite === op.after.elite ? t("技能节点变更", "技能節點變更", "Skill nodes changed") :
                "E" + op.before.elite + " → E" + op.after.elite}</p>)}
          </details>}
          {waiting && <p className="rm-session-wait" role="status">{t("正在核对 RIIC 登录状态…", "正在核對 RIIC 登入狀態…", "Checking your RIIC session…")}</p>}
          {current && !waiting && <button className="rm-sync-backup" type="button"
            onClick={() => downloadJson("endfield-workspace.json", portable(pending.before))}>
            <Download aria-hidden size={16}/>{t("导出本机配置", "匯出本機設定", "Export local setup")}</button>}
          {!current && <p role="alert">{t("本机配置已变更，请重新同步。", "本機設定已變更，請重新同步。", "Setup changed. Sync again.")}</p>}
          {storageError && <p role="alert">{storageError}</p>}
        </DialogFrame>
      </Dialog.Portal>
    </Dialog.Root>}
  </Refreshing.Provider></Review.Provider>;
}
