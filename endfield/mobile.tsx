import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { CalendarDays, SquarePen, BookOpen, UserRound, ArrowLeftRight, WifiOff } from "lucide-react";
import { SidebarProvider, SidebarInset } from "@riic/ui-primitives/sidebar";
import { TooltipProvider } from "@riic/ui-primitives/tooltip";
import { useWorkspace } from "@ef/state";
import { useAccount } from "@ef/account";
import { pageLabels } from "@ef/page-labels";
import { AccountDialogHost } from "@ef/components/AccountDialogHost";
import { SiteFooter } from "@ef/components/SiteFooter";
import { RosterDialogProvider } from "@ef/components/RosterDialog";
import { SklandSyncDetails } from "@ef/components/SklandSyncDetails";
import { WorkspaceLiveActivity } from "@ef/components/WorkspaceLiveActivity";
import installSchedule from "./schedule.js";
import { bindDevice } from "./device";
import { Drawer } from "./drawer";
import { SwitchGame } from "./game-switch";
import { ArchiveNotice } from "./archive-notice";
import { useCopy } from "./labels";
import { useStorageCheck } from "./workspace";
import { archivePending } from "./workspace-storage";
import { ReplayMemory } from "./replay-memory";
import { RosterChanges } from "./roster-state";
import { AccountView, useOnline } from "./access";

const tabs = [
  ["/", "自动排班", "自動排班", "Auto", CalendarDays],
  ["/manual", "手动排班", "手動排班", "Manual", SquarePen],
  ["/skills", "技能 Wiki", "技能 Wiki", "Skills", BookOpen],
  ["/skland", "森空岛", "森空島", "Skland", UserRound]
] as const;

function Connection({ showMark }: { showMark: boolean }) {
  const copy = useCopy();
  const online = useOnline();
  if (online) return showMark ? <small>ENDFIELD</small> : null;
  return <small role="status"><WifiOff size={14} aria-hidden /><span>{copy("离线", "離線", "Offline")}</span></small>;
}

export function MobileFrame({ children }: { children: ReactNode }) {
  const { locale, ready, workspace, busy, storageError, repairStorage, t } = useWorkspace();
  const account = useAccount();
  const current = useStorageCheck();
  const exitCheck = useRef<() => boolean>(() => false);
  const updateCheck = useRef<() => boolean>(() => false);
  useLayoutEffect(() => {
    exitCheck.current = () => {
      if (!ready || !archivePending()) return false;
      // Flush an ordinary debounced edit via the same owner as SwitchGame.
      // Failed or conflicted writes must leave the active draft exportable.
      if (!storageError && current()) repairStorage();
      return archivePending();
    };
    updateCheck.current = () => ready && !busy && !account.busy && !storageError && current() &&
      !exitCheck.current();
  }, [ready, busy, account.busy, current, storageError, repairStorage]);
  const path = useRouterState({ select: state => state.location.pathname });
  const router = useRouter();
  const main = useRef<HTMLElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const schedule = useRef<ReturnType<typeof installSchedule> | null>(null);
  const lang = locale === "en" ? 3 : locale === "zh-TW" ? 2 : 1;
  const game = ["", "终末地", "終末地", "Endfield"][lang];
  const short = lang === 3 ? ["Auto", "Manual", "Skills", "Skland"] :
    lang === 2 ? ["自動", "手動", "技能", "森空島"] : ["自动", "手动", "技能", "森空岛"];
  const label = pageLabels[path];
  const title = label ? t(label) + " · " + t("Navigation.siteTitle") : t("Navigation.siteTitle");
  useLayoutEffect(() => {
    document.documentElement.dataset.efMobile = path.slice(1) || "auto";
    document.documentElement.toggleAttribute("data-ef-empty", ready && !workspace.operators.length);
    document.documentElement.toggleAttribute("data-ef-manual-draft", !!workspace.manual?.length);
    if (ready) document.body.dataset.appHydrated = "true";
  }, [path, ready, workspace.operators.length, workspace.manual]);
  useLayoutEffect(() => {
    if (!main.current || !area.current) return;
    const translate = (cn: string, tw: string, en: string) => [cn,tw,en][lang - 1];
    const controls = schedule.current = installSchedule(main.current, area.current, translate, () => router.navigate({ to: "/backup" }));
    const unbind = bindDevice(() => controls.back(), () => exitCheck.current(), () => updateCheck.current());
    return () => { unbind(); controls.destroy(); schedule.current = null; };
  }, [lang, router]);
  useLayoutEffect(() => { schedule.current?.refresh(); }, [path, ready, workspace.operators.length]);
  return <TooltipProvider><SidebarProvider data-workbench-shell open>
    <title>{title}</title>
    <RosterChanges><RosterDialogProvider>
      <SidebarInset className="ef-theme isolate" ref={main}>
        <div id="rm-ef-head"><Drawer /><strong>{game}</strong>
          <Connection showMark={lang !== 3} />
          <SwitchGame><ArrowLeftRight size={16} aria-hidden />{lang === 3 ? "Arknights" : "明日方舟"}</SwitchGame>
        </div>
        <div data-app-scroll-area="endfield" data-scroll-restoration-id="endfield-page" ref={area}>
          <div className="ef-page-content" data-app-content><ArchiveNotice path={path} /><ReplayMemory>{children}</ReplayMemory></div>
          {["/settings", "/docs", "/changelog"].includes(path) && <SiteFooter />}
        </div>
        <nav id="rm-ef-nav" aria-label={game}>
          {tabs.map((tab, index) => {
            const Icon = tab[4];
            return <Link key={tab[0]} to={tab[0]} activeOptions={{exact:true, includeSearch:false}}
              aria-label={tab[lang]} aria-current={path === tab[0] ? "page" : undefined}>
              <span><Icon size={20} aria-hidden /></span><em data-short={short[index]}>{tab[lang]}</em>
            </Link>;
          })}
        </nav>
      </SidebarInset>
      <WorkspaceLiveActivity />
      <SklandSyncDetails />
      <AccountView><AccountDialogHost /></AccountView>
    </RosterDialogProvider></RosterChanges>
  </SidebarProvider></TooltipProvider>;
}
