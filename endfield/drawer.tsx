import { useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { ArrowLeftRight, BookOpenCheck, ChevronRight, CircleHelp, FileClock, FolderSync, Moon, PanelLeft, Settings,
  Smartphone, Sun, Users, X } from "lucide-react";
import { SidebarAccountMenu } from "@riic/shell/SidebarAccountMenu";
import { requestAccountSignIn } from "@riic/shell/account-sign-in";
import { useEndfieldLanguage } from "@ef/i18n/client";
import { useAccount } from "./account-controls";
import { useWorkspace } from "@ef/state";
import { useRosterDialog } from "@ef/components/RosterDialog";
import { useCopy } from "./labels";
import { SwitchGame } from "./game-switch";

function AccountMenu({ close, signIn }: {close: () => void; signIn: () => void}) {
  const router = useRouter();
  const language = useEndfieldLanguage();
  const { session, pending, failed, busy, run } = useAccount();
  const settings = useRouterState({ select: state => state.location.pathname === "/settings" });
  return <SidebarAccountMenu key={session ? "account-" + session.user.id : "guest"} user={session?.user} pending={pending} busy={pending || busy !== null} unavailable={failed}
    language={language} currentPage={settings ? "settings" : undefined}
    links={{ changelog: <Link to="/changelog" />, docs: <Link to="/docs" data-docs-link />, settings: <Link to="/settings" /> }}
    onNavigate={close} onSignIn={signIn} onSignOut={async () => {
      await run("sign-out");
      close();
      await router.navigate({ to: "/" });
    }} />;
}

// Keep a single navigation model across phones, foldables and wide WebViews.
// Only launch a second modal once the drawer has returned focus to the trigger.
export function Drawer() {
  const { ready, t, workspace, busy, colorMode, setColorMode } = useWorkspace();
  const { isAdmin } = useAccount();
  const { openRoster } = useRosterDialog();
  const copy = useCopy();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const afterClose = useRef<"roster" | "account" | null>(null);
  const close = () => setOpen(false);
  const onClosed = (visible: boolean) => {
    if (visible || !trigger.current) return;
    const next = afterClose.current;
    afterClose.current = null;
    if (next === "roster") openRoster(trigger.current);
    if (next === "account") requestAccountSignIn(trigger.current);
  };
  const dark = colorMode === "dark";
  return <Dialog.Root open={open} onOpenChange={setOpen} onOpenChangeComplete={onClosed}>
    <Dialog.Trigger ref={trigger} className="ef-mobile-navigation" data-endfield-mobile-navigation
      aria-label={t("AppShell.openSidebar")}><PanelLeft size={19} aria-hidden /></Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Backdrop className="rm-drawer-mask" />
      <Dialog.Popup className="rm-drawer" aria-describedby={undefined}>
        <header><Dialog.Title>{copy("终末地", "終末地", "Endfield")}</Dialog.Title>
          <Dialog.Close aria-label={copy("关闭菜单", "關閉選單", "Close menu")} data-rm-cancel>
            <X size={20} aria-hidden />
          </Dialog.Close>
        </header>
        <div className="rm-drawer-body">
          <nav aria-label={copy("常用功能", "常用功能", "Tools")}>
            <button type="button" disabled={!ready || busy} aria-haspopup="dialog" data-rm-roster
              onClick={() => { afterClose.current = "roster"; close(); }}>
              <Users aria-hidden />{t("RosterDialog.myOperators")}<small>{workspace.operators.length}</small><ChevronRight aria-hidden />
            </button>
            <Link to="/backup" onClick={close}><FolderSync aria-hidden />{copy("备份与导入", "備份與匯入", "Backup and import")}<ChevronRight aria-hidden /></Link>
            <button type="button" role="switch" aria-checked={dark} data-rm-night
              onClick={() => setColorMode(dark ? "light" : "dark")}>
              {dark ? <Moon aria-hidden /> : <Sun aria-hidden />}{copy("夜间模式", "夜間模式", "Dark mode")}<i aria-hidden />
            </button>
            <Link to="/settings" onClick={close}><Settings aria-hidden />{t("Navigation.settings")}<ChevronRight aria-hidden /></Link>
          </nav>
          <nav aria-label={copy("帮助与更新", "說明與更新", "Help and updates")}>
            <Link to="/docs" onClick={close} data-docs-link><CircleHelp aria-hidden />{t("Navigation.docs")}<ChevronRight aria-hidden /></Link>
            <Link to="/mobile" onClick={close}><Smartphone aria-hidden />{copy("手机版更新", "手機版更新", "App updates")}<ChevronRight aria-hidden /></Link>
            <Link to="/changelog" onClick={close}><FileClock aria-hidden />{copy("网站更新日志", "網站更新日誌", "Website changelog")}<ChevronRight aria-hidden /></Link>
            {isAdmin && <a href="https://dj.riic.autos/admin/changelog"><BookOpenCheck aria-hidden />{t("Navigation.changelogAdmin")}<ChevronRight aria-hidden /></a>}
          </nav>
          <nav aria-label={copy("切换游戏", "切換遊戲", "Switch game")}>
            <SwitchGame onLeave={close}><ArrowLeftRight aria-hidden />{copy("切至明日方舟", "切至明日方舟", "Switch to Arknights")}<ChevronRight aria-hidden /></SwitchGame>
          </nav>
        </div>
        <footer><AccountMenu close={close} signIn={() => { afterClose.current = "account"; close(); }} /></footer>
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}
