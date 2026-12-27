import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowRight, CloudOff, LogIn, RefreshCw, UsersRound } from "lucide-react";
import { requestAccountSignIn } from "@riic/shell/account-sign-in";
import { useAccount } from "@ef/account";
import { useWorkspace } from "@ef/state";
import { useRosterDialog } from "@ef/components/RosterDialog";
import { useCopy } from "./labels";
import "./access.css";

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const changed = () => setOnline(navigator.onLine);
    window.addEventListener("online", changed);
    window.addEventListener("offline", changed);
    changed();
    return () => {
      window.removeEventListener("online", changed);
      window.removeEventListener("offline", changed);
    };
  }, []);
  return online;
}

// The Endfield proxy requires the shared website session before any Skland
// action. Don't ask for Skland credentials or consent before that step.
export function AccountAccess({ children }: { children: ReactNode }) {
  const skland = useRouterState({ select: state => state.location.pathname === "/skland" });
  const { session } = useAccount();
  return skland && !session ? <SklandEntry /> : children;
}

function SklandEntry() {
  const { pending, failed, refresh } = useAccount();
  const { workspace, ready, busy } = useWorkspace();
  const { openRoster } = useRosterDialog();
  const t = useCopy();
  const online = useOnline();
  const [retrying, setRetrying] = useState(false);
  async function retry() {
    if (retrying || pending || !online) return;
    setRetrying(true);
    try { await refresh(); } finally { setRetrying(false); }
  }
  const checking = pending || retrying;
  const count = workspace.operators.length;
  return <section className="ef-page rm-access" data-rm-skland-access="">
    <h1>{t("登录森空岛", "登入森空島", "Sign in to Skland")}</h1>
    {!online ? <div className="rm-access-offline">
      <CloudOff aria-hidden size={22} />
      <div><h2>{t("当前离线", "目前離線", "You are offline")}</h2>
        <p>{t("联网后可同步角色、练度和设施。现在可以编辑名单或使用本机排班。", "連線後可同步角色、練度與設施。現在可以編輯名單或使用本機排班。", "Connect to sync your character, training and facilities. You can still edit your roster and schedule on this device.")}</p>
      </div>
    </div> : <ol>
      <li>
        <h2>{t("登录 RIIC 网站账号", "登入 RIIC 網站帳號", "Sign in to RIIC")}</h2>
        <p>{t("两款游戏共用一个网站账号，名单和排班分别保存。", "兩款遊戲共用一個網站帳號，名單與排班分別儲存。", "Both games use one RIIC account. Each keeps its own roster and schedule.")}</p>
        {failed && !checking && <p role="alert">{t("暂时无法确认登录状态，请检查网络后重试。", "暫時無法確認登入狀態，請檢查網路後重試。", "Could not check your sign-in status. Check your connection and retry.")}</p>}
        <div className="rm-access-actions">
          <button type="button" disabled={checking} aria-haspopup="dialog"
            onClick={event => requestAccountSignIn(event.currentTarget)}>
            <LogIn aria-hidden size={16} />{t("登录 / 注册", "登入 / 註冊", "Sign in / Register")}
          </button>
          <button type="button" disabled={checking} aria-busy={checking} onClick={retry}>
            <RefreshCw size={15} aria-hidden />{checking ? t("检查中", "檢查中", "Checking") : t("刷新状态", "重新整理", "Refresh")}
          </button>
        </div>
      </li>
      <li><h2>{t("关联森空岛角色", "關聯森空島角色", "Connect a Skland character")}</h2>
        <p>{t("登录后按提示授权，再用森空岛 App 扫码或导入凭证。", "登入後依提示授權，再用森空島 App 掃碼或匯入憑證。", "After signing in, review the consent options and connect with the Skland app or your credentials.")}</p>
      </li>
    </ol>}
    <div className="rm-access-local">
      <h2>{t("本机名单", "本機名單", "Local roster")}<small>
        {t(count + " 名干员", count + " 名幹員", count + " operators")}</small></h2>
      <button type="button" aria-haspopup="dialog" disabled={!ready || busy}
        onClick={event => openRoster(event.currentTarget)}><UsersRound size={17} aria-hidden />
        {t("编辑名单", "編輯名單", "Edit roster")}</button>
      <Link to={count ? "/" : "/backup"}>{count ? t("去排班", "前往排班", "Schedule") :
        t("导入名单", "匯入名單", "Import roster")}<ArrowRight size={15} aria-hidden /></Link>
    </div>
  </section>;
}
