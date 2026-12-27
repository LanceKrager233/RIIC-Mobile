import { createContext, Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowRight, CloudOff, LogIn, RefreshCw, UsersRound } from "lucide-react";
import { requestAccountSignIn } from "@riic/shell/account-sign-in";
import { useAccount } from "@ef/account";
import { useWorkspace } from "@ef/state";
import { useRosterDialog } from "@ef/components/RosterDialog";
import { CHECK_WEBSITE_SESSION, holdSklandResponses, forgetSklandOwner } from "./skland-client";
import { SyncDecisions } from "./skland-state";
import { useSessionEpoch } from "./workspace";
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

type AccessState = {
  waiting: boolean;
  paused: boolean;
  checking: boolean;
  retry: () => void;
  direct: boolean;
};
const Guard = createContext<AccessState | null>(null);
export function useSessionCheck() {
  const guard = useContext(Guard);
  if (!guard) throw new Error("Missing session guard");
  return guard.waiting || guard.checking;
}

// Settings contain temporary password, reveal and confirmation states.
// Recreate those local controls on identity changes, never the workspace.
export function AccountView({ children }: { children: ReactNode }) {
  const { session } = useAccount();
  return <Fragment key={session ? "account-" + session.user.id : "guest"}>{children}</Fragment>;
}

// Keep foreground checks and rejected requests alive across route changes.
// The matched page still owns the role selection and review dialog.
export function AccountAccess({ children }: { children: ReactNode }) {
  const { session, refresh, busy } = useAccount();
  const guard = useContext(Guard);
  const t = useCopy();
  const epoch = useSessionEpoch();
  if (!guard) throw new Error("Missing Skland session guard");
  const { waiting, paused, direct } = guard;
  // A direct launch already checked the website session. A later visit
  // must not use a stale bootstrap after a cookie change in another page.
  const [entry, setEntry] = useState(() => !session || paused ? "ready" :
    waiting ? "foreground" : direct ? "ready" : "refresh");
  useLayoutEffect(() => {
    if (entry === "foreground" && !waiting) setEntry("ready");
    if (entry !== "refresh") return;
    if (waiting) { setEntry("foreground"); return; }
    let current = true;
    void refresh().finally(() => { if (current) setEntry("ready"); });
    return () => { current = false; };
  }, [refresh, entry, waiting]);
  if (!session) return <SklandEntry />;
  if (paused) return <SklandEntry resume />;
  if (entry !== "ready" || busy) return <p className="ef-page ef-muted" role="status" data-rm-session-check="">
    {t("正在核对 RIIC 登录状态…", "正在核對 RIIC 登入狀態…", "Checking your RIIC session…")}
  </p>;
  return <SyncDecisions key={epoch} waiting={waiting}>{children}</SyncDecisions>;
}

function useForegroundSession() {
  const { session, refresh, busy } = useAccount();
  const active = useRef<{ owner: typeof session; deferred: boolean; finish: ReturnType<typeof holdSklandResponses> } | null>(null);
  const [waiting, setWaiting] = useState(false);
  useLayoutEffect(() => {
    const hold = (event: Event) => {
      if (event.target !== window && event.type === "focus") return;
      if (event.type === "pageshow" && !(event as PageTransitionEvent).persisted) return;
      if (!session || active.current) return;
      active.current = { owner: session, deferred: !!busy, finish: holdSklandResponses() };
      setWaiting(true);
    };
    // Capture before the paired page starts its foreground requests.
    window.addEventListener("focus", hold, true);
    window.addEventListener("pageshow", hold, true);
    return () => {
      window.removeEventListener("focus", hold, true);
      window.removeEventListener("pageshow", hold, true);
    };
  }, [session, busy]);
  useLayoutEffect(() => {
    const previous = active.current;
    // The paired account provider parses a fresh object on each successful
    // check. A changed owner remounts the session boundary instead.
    if (!previous) return;
    // The shared account provider deliberately ignores refresh while a
    // mutation runs. Coalesce such foreground events into one read after it.
    if (busy) { previous.deferred = true; return; }
    if (previous.deferred && session) {
      previous.deferred = false;
      previous.owner = session;
      void refresh();
      return;
    }
    if (session === previous.owner) return;
    previous.finish(!!session && previous.owner?.user.id === session.user.id);
    active.current = null;
    setWaiting(false);
  }, [session, busy, refresh]);
  useLayoutEffect(() => () => {
    active.current?.finish(false);
    active.current = null;
  }, []);
  return waiting;
}

export function SessionGuard({ children }: { children: ReactNode }) {
  const { session, refresh, busy } = useAccount();
  const onSkland = useRouterState({ select: state => state.location.pathname === "/skland" });
  const [direct, setDirect] = useState(onSkland);
  useLayoutEffect(() => { if (!onSkland) setDirect(false); }, [onSkland]);
  useLayoutEffect(() => { forgetSklandOwner(); }, [session?.user.id]);
  const waiting = useForegroundSession();
  const [paused, setPaused] = useState(false);
  const [checking, setChecking] = useState(false);
  const checkingNow = useRef(false);
  useLayoutEffect(() => {
    if (paused) return;
    const expired = () => {
      if (checkingNow.current) return;
      setPaused(true);
      // Recheck only the RIIC session. Never replay a rejected sync, login
      // or disconnect request, even when the session still appears active.
      if (busy) return;
      checkingNow.current = true;
      setChecking(true);
      void refresh().finally(() => { checkingNow.current = false; setChecking(false); });
    };
    window.addEventListener(CHECK_WEBSITE_SESSION, expired);
    return () => window.removeEventListener(CHECK_WEBSITE_SESSION, expired);
  }, [paused, refresh, busy]);
  useLayoutEffect(() => { if (!session) setPaused(false); }, [session]);
  async function retry() {
    if (waiting || busy || checkingNow.current) return;
    checkingNow.current = true;
    setChecking(true);
    try { if (await refresh()) setPaused(false); }
    finally { checkingNow.current = false; setChecking(false); }
  }
  return <Guard.Provider value={{ waiting, paused, checking, direct, retry }}>
    {children}
  </Guard.Provider>;
}

function SklandEntry({ resume }: { resume?: boolean }) {
  const { pending, failed, busy: accountBusy } = useAccount();
  const guard = useContext(Guard);
  const { workspace, ready, busy } = useWorkspace();
  const { openRoster } = useRosterDialog();
  const t = useCopy();
  const online = useOnline();
  if (!guard) throw new Error("Missing Skland session guard");
  useLayoutEffect(() => {
    // Inventory can be scrolled far below the sign-in prompt on a short screen.
    document.querySelector("[data-app-scroll-area]")?.scrollTo(0, 0);
  }, []);
  const checking = pending || guard.checking || guard.waiting || !!accountBusy;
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
        <h2>{resume ? t("确认 RIIC 登录状态", "確認 RIIC 登入狀態", "Check RIIC session") :
          t("登录 RIIC 网站账号", "登入 RIIC 網站帳號", "Sign in to RIIC")}</h2>
        {resume ? <p role="alert">{t("森空岛未能确认网站登录状态。请刷新状态或前往设置检查账号。",
          "森空島未能確認網站登入狀態。請重新整理狀態或前往設定檢查帳號。",
          "Skland could not verify your RIIC session. Retry or check your account in Settings.")}</p> :
          <p>{t("两款游戏共用一个网站账号，名单和排班分别保存。", "兩款遊戲共用一個網站帳號，名單與排班分別儲存。", "Both games use one RIIC account. Each keeps its own roster and schedule.")}</p>}
        {failed && !checking && <p role="alert">{t("暂时无法确认登录状态，请检查网络后重试。", "暫時無法確認登入狀態，請檢查網路後重試。", "Could not check your sign-in status. Check your connection and retry.")}</p>}
        <div className="rm-access-actions">
          {resume ? <Link to="/settings">{t("检查账号", "檢查帳號", "Check account")}</Link> :
          <button type="button" disabled={checking} aria-haspopup="dialog"
            onClick={event => requestAccountSignIn(event.currentTarget)}>
            <LogIn aria-hidden size={16} />{t("登录 / 注册", "登入 / 註冊", "Sign in / Register")}
          </button>}
          <button type="button" disabled={checking} aria-busy={checking} onClick={guard.retry}>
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
