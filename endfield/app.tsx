import "./compat";
import { createRoot } from "react-dom/client";
import { createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { EndfieldLanguageProvider } from "@ef/i18n/client";
import { readEndfieldLocale } from "@ef/local-settings";
import { loadMessages } from "@ef/i18n/messages";
import { pageNamespaces } from "@ef/i18n/feature-manifest";
import { WorkspaceProvider } from "@ef/state";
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
import "@ef/styles.css";
import "overlayscrollbars/overlayscrollbars.css";
import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "./mobile.css";
import "./drawer.css";
import "./schedule.css";
import "./roster.css";
import "./account.css";

// Keep the same origin and workspace as the website. Only the client, dictionaries,
// artwork and matching solver workers are packaged. Account and Skland requests use HTTPS.
async function start() {
  const locale = parseLocale(new URLSearchParams(location.search).get("ui_locale")) || readEndfieldLocale(document.cookie);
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
  const root = createRootRoute({
    validateSearch: (search: Record<string, unknown>) => ({
      roster: search.roster === true || search.roster === "true" ? true : undefined,
      notes: search.notes === true || search.notes === "true" ? true : undefined
    }),
    component: () => <EndfieldLanguageProvider initialLocale={locale} initialMessages={messages}>
      <WorkspaceProvider><AccountProvider initialSession={session}>
        <MobileFrame><SkillReader /><Outlet /></MobileFrame>
      </AccountProvider></WorkspaceProvider>
    </EndfieldLanguageProvider>,
    errorComponent: Problem,
    notFoundComponent: Problem
  });
  const pages = { "/": Auto, "/manual": Manual, "/skland": Skland,
    "/settings": Settings, "/docs": Docs, "/changelog": Changelog, "/roster": Roster, "/step": Step };
  // SkillReader lives next to the outlet so React can retain filters and the
  // reading position between visits, without putting search strings in storage.
  const skills = createRoute({ getParentRoute: () => root, path: "/skills", component: () => null });
  const updates = createRoute({ getParentRoute: () => root, path: "/mobile", component: MobileUpdates });
  const routeTree = root.addChildren([skills, updates, ...Object.entries(pages).map(([path, page]) =>
    page.update({ id: path, path, getParentRoute: () => root }))]);
  const router = createRouter({ routeTree, defaultPreload: false, scrollRestoration: true,
    scrollToTopSelectors: ["[data-app-scroll-area]"] });
  createRoot(document.getElementById("ef-app")!).render(<RouterProvider router={router} />);
}
function Problem() {
  return <section className="rm-ef-error" role="alert"><h1>终末地页面未能打开</h1>
    <p>已保存的名单和排班仍在本地。</p><a href="/">返回自动排班</a>
    <a href="https://riic.autos/#riic-mobile-me">返回明日方舟</a></section>;
}
try {
  const dark = localStorage.getItem("riic-color-mode") === "dark";
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
} catch { /* WorkspaceProvider displays the storage recovery actions. */ }
start().catch(() => {
  createRoot(document.getElementById("ef-app")!).render(<Problem />);
});
