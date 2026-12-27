import "./compat";
import { createRoot } from "react-dom/client";
import { createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { EndfieldLanguageProvider } from "@ef/i18n/client";
import { readEndfieldLocale } from "@ef/local-settings";
import { loadMessages } from "@ef/i18n/messages";
import { pageNamespaces } from "@ef/i18n/feature-manifest";
import { MobileWorkspace } from "./workspace";
import { AccountProvider } from "@ef/account";
import { Route as Auto } from "@ef/routes/index";
import { Route as Manual } from "@ef/routes/manual";
import { SkillReader } from "./skills";
import { Route as Skland } from "@ef/routes/skland";
import { Route as Settings } from "@ef/routes/settings";
import { Route as Docs } from "@ef/routes/docs";
import { Route as Changelog } from "@ef/routes/changelog";
import { Route as Roster } from "@ef/routes/roster";
import { Route as Step } from "@ef/routes/step";
import { loadSessionBootstrap } from "@riic/contracts/account-session";
import { parseLocale } from "@riic/contracts/locale";
import { MobileFrame } from "./mobile";
import { MobileUpdates } from "./updates";
import { BackupPage } from "./backup";
import { AccountAccess, AccountView, SessionGuard } from "./access";
import "@ef/styles.css";
import "overlayscrollbars/overlayscrollbars.css";
import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "./mobile.css";
import "./drawer.css";
import "./schedule.css";
import "./roster.css";
import "./account.css";
import "./large-text.css";

// Keep the same origin and workspace as the website. Only the client, dictionaries,
// artwork and matching solver workers are packaged. Account and Skland requests use HTTPS.
let clientLocale = parseLocale(new URLSearchParams(location.search).get("ui_locale")) || parseLocale(navigator.language);
async function start() {
  const locale = parseLocale(new URLSearchParams(location.search).get("ui_locale")) || readEndfieldLocale(document.cookie);
  clientLocale = locale;
  // Match the initial website session before mounting the account listeners. Treat
  // network failures as unavailable, never as a confirmed account sign-out.
  const [messages, session] = await Promise.all([
    loadMessages(locale, pageNamespaces(location.pathname)),
    loadSessionBootstrap(async () => {
      if (!navigator.onLine) throw new Error("Offline");
      const response = await fetch("/api/auth/get-session", {
        credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(1500)
      });
      if (!response.ok) throw new Error("Session unavailable");
      return response.json();
    })
  ]);
  const root = mobileRoot(() =>
    <EndfieldLanguageProvider initialLocale={locale} initialMessages={messages}>
      <MobileWorkspace><AccountProvider initialSession={session}>
        <SessionGuard><MobileFrame><SkillReader /><Outlet /></MobileFrame></SessionGuard>
      </AccountProvider></MobileWorkspace>
    </EndfieldLanguageProvider>);
  const router = mobileRouter(root);
  createRoot(document.getElementById("ef-app")!).render(<RouterProvider router={router} />);
}

function mobileRoot(component: () => React.ReactElement) {
  return createRootRoute({
    validateSearch: (search: Record<string, unknown>): { roster?: boolean; notes?: boolean } => ({
      roster: search.roster === true || search.roster === "true" ? true : undefined,
      notes: search.notes === true || search.notes === "true" ? true : undefined
    }),
    component,
    errorComponent: Problem,
    notFoundComponent: Problem
  });
}

// The Web route generator also registers server and admin routes. Register only
// the file routes used by this client and check each import against its path.
type FilePath = "/" | "/manual" | "/skland" | "/settings" | "/docs" | "/changelog" | "/roster" | "/step";
const pages = {
  "/": Auto, "/manual": Manual, "/skland": Skland, "/settings": Settings,
  "/docs": Docs, "/changelog": Changelog, "/roster": Roster, "/step": Step
} satisfies { [Path in FilePath]: { types: { fullPath: Path } } };
type MobileFiles = {
  [Path in FilePath]: {
    id: Path;
    path: Path;
    fullPath: Path;
    parentRoute: ReturnType<typeof mobileRoot>;
    preLoaderRoute: typeof pages[Path];
  }
};
declare module "@tanstack/react-router" {
  interface FileRoutesByPath extends MobileFiles {}
  interface Register { router: ReturnType<typeof mobileRouter> }
  interface HistoryState { fromMobileUpdates?: boolean }
}

function mobileRouter(root: ReturnType<typeof mobileRoot>) {
  // SkillReader lives next to the outlet so React can retain filters and the
  // reading position between visits, without putting search strings in storage.
  const skills = createRoute({ getParentRoute: () => root, path: "/skills", component: () => null });
  const updates = createRoute({ getParentRoute: () => root, path: "/mobile", component: MobileUpdates });
  const backup = createRoute({ getParentRoute: () => root, path: "/backup", component: BackupPage });
  const routeTree = root.addChildren([skills, updates, backup, ...Object.entries(pages).map(([path, page]) => {
    const Page = page.options.component;
    if (!Page && !page.options.beforeLoad) throw new Error("Missing Endfield page " + path);
    // Keep account and sync guards with the matched page. During a transition
    // the location can already be new while the old outlet is still mounted.
    // Removing its provider early would reset the entire root to bootstrap data.
    const component = path === "/skland" && Page ? () => <AccountAccess><Page /></AccountAccess> :
      path === "/settings" && Page ? () => <AccountView><Page /></AccountView> : Page;
    const options = { id: path, path, getParentRoute: () => root, component };
    return page.update(options);
  })]);
  return createRouter({ routeTree, defaultPreload: false, scrollRestoration: true,
    scrollToTopSelectors: ["[data-app-scroll-area]"] });
}

function Problem() {
  const text = clientLocale === "en" ? ["Endfield could not open", "Check your last saved setup before editing.", "Open auto schedule", "Open Arknights"] :
    clientLocale === "zh-TW" ? ["終末地頁面無法開啟", "重新開啟後，請先確認本機名單與排班。", "返回自動排班", "返回明日方舟"] :
      ["终末地页面未能打开", "重新打开后，请先检查本机名单和排班。", "返回自动排班", "返回明日方舟"];
  return <section className="rm-ef-error" role="alert"><h1>{text[0]}</h1>
    <p>{text[1]}</p><a href="/">{text[2]}</a>
    <a href="https://riic.autos/#riic-mobile-me">{text[3]}</a></section>;
}
try {
  const dark = localStorage.getItem("riic-color-mode") === "dark";
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
} catch { /* WorkspaceProvider displays the storage recovery actions. */ }
start().catch(() => {
  createRoot(document.getElementById("ef-app")!).render(<Problem />);
});
