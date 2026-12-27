import { type ComponentProps, isValidElement, useCallback, useLayoutEffect, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { LogOut, RefreshCw } from "lucide-react";
import { Action as SharedAction, type ActionProps } from "@riic/endfield-ui";
import { useAccount } from "@ef/account";
import { DialogFrame as Frame } from "@ef/components/DialogFrame";
import { WEBSITE_SESSION_CHANGE_EVENT, WEBSITE_SIGN_OUT_EVENT } from "@ef/state";
import { useSessionCheck } from "./access";
import { useRefreshGuard } from "./skland-state";
import { useCopy } from "./labels";

export { ActionContent, actionClassName, Notice } from "@riic/endfield-ui";

// Account connection and sync details are portalled outside the page.
// Preserve the underlying form and QR controller, hiding all its content
// and controls until the shared website identity has been verified.
export function DialogFrame(props: ComponentProps<typeof Frame>) {
  const checking = useSessionCheck();
  const t = useCopy();
  return <Frame {...props} data-rm-verifying={checking ? "" : undefined}>
    {checking && <p className="rm-session-wait" role="status">
      {t("正在核对 RIIC 登录状态…", "正在核對 RIIC 登入狀態…", "Checking your RIIC session…")}
    </p>}
    {props.children}
  </Frame>;
}

// SklandPage also uses a red action to cancel a running sync. Only the
// account control has the LogOut icon. The page still owns the request.
export function Action(props: ActionProps) {
  if (isValidElement(props.icon) && props.icon.type === RefreshCw) return <Refresh {...props} />;
  const disconnect = props.variant === "red" && isValidElement(props.icon) && props.icon.type === LogOut;
  return disconnect ? <Disconnect {...props} /> : <SharedAction {...props} />;
}

function Refresh({ onClick, ...props }: ActionProps) {
  const reset = useRefreshGuard(!!props.disabled);
  return <SharedAction {...props} onClick={event => { reset(); onClick?.(event); }} />;
}

type Review = {
  run: NonNullable<ActionProps["onClick"]>;
  session: NonNullable<ReturnType<typeof useAccount>["session"]>;
  trigger: HTMLButtonElement;
  label: string;
};

function accountLabel(trigger: HTMLButtonElement) {
  return trigger.closest(".ef-skland-controls")?.querySelector<HTMLInputElement>("#skland-account")?.value.trim() ?? "";
}

function Disconnect({ onClick, disabled, ...props }: ActionProps) {
  const t = useCopy();
  const { session, pending, busy, failed } = useAccount();
  const cancel = useRef<HTMLButtonElement>(null);
  const [review, setReview] = useState<Review>();
  const active = useRef<Review | null>(null);
  const verifying = useSessionCheck();
  const blocked = verifying || disabled || !onClick || !session || pending || failed || !!busy;
  const close = useCallback(() => {
    active.current = null;
    setReview(undefined);
  }, []);

  // The paired page creates the handler inline and looks up the active ID
  // when it runs. Never carry approval into a new render, even for namesakes.
  const current = review && !blocked && review.run === onClick && review.session === session;
  useLayoutEffect(() => {
    if (!review) return;
    if (!current) return close();
    const reset = [WEBSITE_SESSION_CHANGE_EVENT, WEBSITE_SIGN_OUT_EVENT, "focus", "pagehide", "pageshow"];
    for (const event of reset) window.addEventListener(event, close);
    document.addEventListener("visibilitychange", close);
    return () => {
      for (const event of reset) window.removeEventListener(event, close);
      document.removeEventListener("visibilitychange", close);
    };
  }, [close, current, review]);

  return <>
    <SharedAction {...props} aria-haspopup="dialog" disabled={blocked} onClick={event => {
      if (blocked || active.current || !session || !onClick) return;
      const trigger = event.currentTarget;
      active.current = { trigger, label: accountLabel(trigger), session, run: onClick };
      setReview(active.current);
    }} />
    {review && current && <Dialog.Root open onOpenChange={open => { if (!open) close(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="ef-dialog-backdrop" />
        <Frame className="rm-review rm-skland-disconnect" initialFocus={cancel}
          finalFocus={() => review.trigger.isConnected && !review.trigger.disabled ? review.trigger : false}
          title={t("退出森空岛账号？", "登出森空島帳號？", "Sign out of Skland?")}
          closeLabel={t("关闭", "關閉", "Close")}
          description={t("退出后，其他已连接的森空岛账号可能会自动同步。RIIC 网站账号仍保持登录。",
            "登出後，其他已連線的森空島帳號可能會自動同步。RIIC 網站帳號仍會保持登入。",
            "Another connected Skland account may sync automatically. You will stay signed in to RIIC.")}
          footer={<>
            {/* In landscape the original trigger can sit under the right button.
                A second tap in the same spot must cancel, never approve. */}
            <button type="button" style={{ color: "var(--rm-alert)", borderColor: "currentColor" }}
              onClick={event => {
                const { trigger } = review;
                const valid = active.current === review && trigger.isConnected && !trigger.disabled &&
                  accountLabel(trigger) === review.label;
                close();
                if (valid) review.run(event);
              }}>
              {t("确认退出", "確認登出", "Sign out")}
            </button>
            <button type="button" data-rm-cancel ref={cancel} onClick={close}>{t("取消", "取消", "Cancel")}</button>
          </>}>
          {review.label && <p><strong><bdi>{review.label}</bdi></strong></p>}
        </Frame>
      </Dialog.Portal>
    </Dialog.Root>}
  </>;
}
