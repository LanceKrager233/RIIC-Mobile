import { useLayoutEffect, useRef } from "react";
import { Action } from "@riic/endfield-ui";
import { useAccount } from "@ef/account";
import { useWorkspace as useSharedWorkspace } from "@ef/state";
import { RestoreAccountButton as Restore } from "@ef/components/RestoreAccountButton";
import { SklandFeedbackError } from "@ef/skland-feedback";
import { useSessionCheck } from "./access";
import { useStorageCheck } from "./workspace";
import { useCopy } from "./labels";

// Scope the lifetime of the paired controller and its AbortController to
// the verified website user. Invalidate the nested Android confirmation too.
export function RestoreAccountButton() {
  const { session, pending, busy } = useAccount();
  const { workspace, storageError, t } = useSharedWorkspace();
  const checking = useSessionCheck() || pending || !!busy;
  const copy = useCopy();
  useLayoutEffect(() => () => {
    window.dispatchEvent(new Event("riic:endfield:cancel-account-restore"));
  }, [workspace, session?.user.id, checking, storageError]);
  if (!workspace.rosterSource || (session && !checking && !storageError)) {
    return <Restore key={session?.user.id} />;
  }
  return <div className="mt-3">
    <Action size="sm" disabled>{t("RestoreAccountButton.restoreActualAccount")}</Action>
    <p className="ef-settings-description" role="status">{storageError || (checking
      ? copy("正在核对 RIIC 登录状态…", "正在核對 RIIC 登入狀態…", "Checking your RIIC session…")
      : copy("请先在森空岛页面确认 RIIC 账号，再恢复配置。", "請先在森空島頁面確認 RIIC 帳號，再還原設定。",
        "Check your RIIC account on the Skland page before restoring."))}</p>
  </div>;
}

// This adapter only wraps RestoreAccountButton. A delayed response must not
// replace a draft edited since confirmation or write after the dialog closed.
export function useWorkspace() {
  const shared = useSharedWorkspace();
  const current = useStorageCheck();
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const update: typeof shared.update = proposal => shared.update(before => {
    if (!mounted.current || shared.workspace !== before || !current()) {
      throw new SklandFeedbackError(before.rosterSource !== shared.workspace.rosterSource
        ? "RestoreAccountButton.theAccountChangedRetry"
        : "RestoreAccountButton.accountDataCannotBeRestoredLocalSettingsWereKept");
    }
    return typeof proposal === "function" ? proposal(before) : proposal;
  });
  return { ...shared, update };
}
