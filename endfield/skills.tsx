import { Activity, useLayoutEffect, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useAccount } from "@ef/account";
import { withMessages } from "@ef/i18n/features-client";
import { RosterPage } from "@ef/components/RosterPage";

const Catalog = withMessages(() => <RosterPage skillsOnly />, "apps/endfield/src/routes/skills.tsx");

function Reader() {
  const path = useRouterState({select: state => state.location.pathname});
  const active = path === "/skills";
  const [visited, setVisited] = useState(active);
  const saved = useRef(0);
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!active) return;
    setVisited(true);
    const area = container.current?.closest<HTMLElement>("[data-app-scroll-area]");
    if (!area) return;
    let restoring = true;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        area.scrollTop = saved.current;
        restoring = false;
      });
    });
    const remember = () => { if (!restoring) saved.current = area.scrollTop; };
    area.addEventListener("scroll", remember, {passive:true});
    return () => {
      cancelAnimationFrame(frame);
      area.removeEventListener("scroll", remember);
    };
  }, [active]);
  if (!visited && !active) return null;
  return <Activity mode={active ? "visible" : "hidden"}>
    <div ref={container} className="rm-skill-reader"><Catalog /></div>
  </Activity>;
}

export function SkillReader() {
  const { session } = useAccount();
  return <Reader key={session?.user.id ?? "guest"} />;
}
