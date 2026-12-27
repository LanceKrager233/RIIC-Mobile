import { createContext, isValidElement, useContext, useRef, useState, type ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Download } from "lucide-react";
import type { Workspace } from "@riic/endfield-solver/model.mjs";
import { Action as SharedAction, type ActionProps } from "@riic/endfield-ui";
import { DialogFrame } from "@ef/components/DialogFrame";
import { operatorName } from "@ef/i18n/game-data";
import { downloadJson as saveJson, useWorkspace as useSharedWorkspace } from "@ef/state";
import { restoreSklandRoster } from "@ef/skland-workspace";
import { useAccount } from "@ef/account";
import { useCopy } from "./labels";
import { useStorageCheck } from "./workspace";
import { useSessionCheck } from "./access";

export { ActionContent, actionClassName } from "@riic/endfield-ui";

// The dialog can restore a synced roster even when the local roster is empty.
// Only the standalone roster file needs at least one operator for re-import.
export function Action(props: ActionProps) {
  const { workspace } = useSharedWorkspace();
  const exporting = isValidElement(props.icon) && props.icon.type === Download;
  return <SharedAction {...props} disabled={props.disabled || (exporting && !workspace.operators.length)} />;
}

export function downloadJson(name: "endfield-roster.json", roster: Pick<Workspace, "operators">) {
  if (roster.operators.length) saveJson(name, roster);
}

type Change = { before: Workspace; after: Workspace; names: string[]; restore: boolean; owner?: string };
const ChangeRequest = createContext<((change: Change) => void) | null>(null);

// Only the paired roster editor and its dialog receive this adapter. The real
// workspace still owns persistence, slot reconciliation and result invalidation.
export function useWorkspace() {
  const shared = useSharedWorkspace();
  const { session } = useAccount();
  const request = useContext(ChangeRequest);
  if (!request) throw new Error("Roster change provider is missing");
  const update: typeof shared.update = next => {
    const before = shared.workspace;
    const restore = next === restoreSklandRoster;
    if (typeof next === "function" && !restore) return shared.update(next);
    const after = typeof next === "function" ? next(before) : next;
    if (before === after) return;
    const owned = new Set(after.operators.map(entry => entry.name));
    const names = before.manual?.flatMap(room => [...room.a, ...room.b]).filter(name => name && !owned.has(name)) ?? [];
    if (!names.length && !restore) return shared.update(after);
    request({ before, after, names, restore, owner: session?.user.id });
  };
  return { ...shared, update };
}

export function RosterChanges({ children }: { children: ReactNode }) {
  const { workspace, update, locale, busy } = useSharedWorkspace();
  const { session } = useAccount();
  const verifyStorage = useStorageCheck();
  const checking = useSessionCheck();
  const [change, request] = useState<Change>();
  const cancel = useRef<HTMLButtonElement>(null);
  const close = () => request(undefined);
  const t = useCopy();
  const current = change && workspace === change.before && session?.user.id === change.owner;
  const locked = busy || !current || (change.restore && checking);
  return <ChangeRequest.Provider value={request}>
    {children}
    {change && <Dialog.Root open onOpenChange={visible => { if (!visible) close(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop forceRender className="ef-dialog-backdrop rm-roster-mask" />
        <DialogFrame className="rm-review rm-roster-review" initialFocus={cancel} closeLabel={t("关闭", "關閉", "Close")}
          title={change.restore ? t("恢复同步名单", "還原同步名單", "Restore synced roster") :
            t("移除已排班干员", "移除已排班幹員", "Remove assigned operator")}
          description={!current ? t("名单已有变化，请返回核对。", "名單已有變更，請返回核對。", "The roster changed. Review it again.") :
            change.restore ? t("将用上次同步的名单、精英化与技能覆盖本机调整。", "將用上次同步的名單、精英化與技能覆寫本機調整。", "The last synced roster, Elite levels and skills will replace your edits.") :
            t("移除后，对应手动工位会留空。", "移除後，對應手動工位會留空。", "Their manual slots will be left empty.")}
          footer={<>
            <button type="button" data-rm-cancel onClick={close} ref={cancel}>{t("取消", "取消", "Cancel")}</button>
            <button type="button" data-rm-import disabled={locked}
              onClick={() => { if (!locked && verifyStorage()) { close(); update(change.after); } }}>
              {change.restore ? t("确认恢复", "確認還原", "Restore") : t("确认移除", "確認移除", "Remove")}
            </button>
          </>}>
          {current && change.restore && <p>
            {t("上次用于排班的同步名单", "上次用於排班的同步名單", "Last synced roster used for scheduling")}
            {" · "}{change.before.operators.length} → {change.after.operators.length}
          </p>}
          {current && change.restore && checking && <p role="status">
            {t("正在核对 RIIC 登录状态…", "正在核對 RIIC 登入狀態…", "Checking your RIIC session…")}
          </p>}
          {current && change.names.length > 0 && <p className="rm-transfer-warning">
            {t("将空出工位", "將空出工位", "Vacated slots")}　{change.names.map(name => operatorName(name, locale)).join(locale === "en" ? ", " : "、")}
          </p>}
        </DialogFrame>
      </Dialog.Portal>
    </Dialog.Root>}
  </ChangeRequest.Provider>;
}
