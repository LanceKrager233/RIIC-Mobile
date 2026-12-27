import { useRef, useState, type ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { DialogFrame } from "@ef/components/DialogFrame";
import { useWorkspace } from "@ef/state";
import { useAccount } from "@ef/account";
import { useCopy } from "./labels";
import { useOnline } from "./access";
import { useStorageCheck } from "./workspace";
import { archivePending } from "./workspace-storage";

const target = "https://riic.autos/#riic-mobile-me";

// Keep the current screen intact if the online workbench is unavailable,
// the local solver is still running, or the current draft is only in memory.
export function SwitchGame({ children, onLeave }: { children: ReactNode; onLeave?: () => void }) {
  const online = useOnline();
  const { busy, ready, storageError, repairStorage } = useWorkspace();
  const current = useStorageCheck();
  const account = useAccount();
  const cancel = useRef<HTMLButtonElement>(null);
  const [warning, setWarning] = useState("");
  const t = useCopy();
  function reason() {
    // The normal save waits 250ms. Before switching, flush through the same
    // provider and verify the stored value, including quota and read failures.
    if (ready && !storageError && archivePending() && current()) repairStorage();
    if (!ready || storageError || archivePending() || !current()) return t("本机存档有异常，切换游戏可能丢失未保存的修改。建议先在「备份与导入」导出配置。",
      "本機存檔有異常，切換遊戲可能遺失未儲存的修改。建議先在「備份與匯入」匯出設定。",
      "Unsaved changes could be lost. Export your setup in Backup and import before switching.");
    if (account.busy) return t("账号操作正在进行，请稍后再切换。", "帳號操作正在進行，請稍後再切換。",
      "Please wait until the account action finishes.");
    if (busy) return t("切换游戏会停止正在进行的排班计算。", "切換遊戲會停止正在進行的排班計算。",
      "Switching games stops the current schedule calculation.");
    if (!online) return t("明日方舟需要联网。你可以继续使用终末地的本机名单和排班。",
      "明日方舟需要網路連線。你可以繼續使用終末地的本機名單與排班。",
      "Arknights needs a connection. Your local Endfield roster and schedules are available offline.");
    return "";
  }
  return <>
    <a href={target} onClick={event => {
      const message = reason();
      if (!message) return onLeave?.();
      event.preventDefault();
      setWarning(message);
    }}>{children}</a>
    <Dialog.Root open={!!warning} onOpenChange={visible => { if (!visible) setWarning(""); }}>
      <Dialog.Portal>
        <Dialog.Backdrop forceRender className="ef-dialog-backdrop rm-switch-mask" />
        <DialogFrame title={t("切换到明日方舟", "切換到明日方舟", "Switch to Arknights")}
          className="rm-review rm-switch" closeLabel={t("关闭", "關閉", "Close")} initialFocus={cancel}
          footer={<>
            <Dialog.Close data-rm-cancel ref={cancel}>{t("留在终末地", "留在終末地", "Stay in Endfield")}</Dialog.Close>
            {!account.busy && <a href={target} onClick={onLeave}>
              {t("仍要切换", "仍要切換", "Switch anyway")}
            </a>}
          </>}>
          <Dialog.Description>{warning}</Dialog.Description>
        </DialogFrame>
      </Dialog.Portal>
    </Dialog.Root>
  </>;
}
