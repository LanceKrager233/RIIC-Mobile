import { Activity, useLayoutEffect, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useSessionEpoch } from "./workspace";
import { withMessages } from "@ef/i18n/features-client";
import { RosterPage } from "@ef/components/RosterPage";

const Catalog = withMessages(() => <RosterPage skillsOnly />, "apps/endfield/src/routes/skills.tsx");

type Position = {
  scroll: number;
  card?: { id: string; offset: number; height: number };
};

// In landscape two operators can share a row. If we came from portrait,
// keep the particular operator we were reading, even in the right column.
function position(area: HTMLElement, reader: HTMLElement, previous?: string): Position {
  const scroll = area.scrollTop;
  if (scroll <= 0) return { scroll };
  const top = area.getBoundingClientRect().top;
  const cards = reader.querySelectorAll<HTMLElement>(".ef-roster-card[data-operator-id]");
  let lo = 0, hi = cards.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cards[mid].getBoundingClientRect().bottom <= top + 16) lo = mid + 1;
    else hi = mid;
  }
  const first = cards[lo];
  if (!first) return { scroll };
  const box = first.getBoundingClientRect();
  const offset = box.top - top;
  if (offset > 16 || !box.height) return { scroll };
  let id = first.dataset.operatorId!;
  for (let i = lo + 1; previous && i < cards.length && cards[i].offsetTop === first.offsetTop; i++) {
    if (cards[i].dataset.operatorId === previous) id = previous;
  }
  return { scroll, card: { id, offset, height: box.height } };
}

function Reader() {
  const path = useRouterState({select: state => state.location.pathname});
  const active = path === "/skills";
  const [visited, setVisited] = useState(active);
  const saved = useRef<Position>({ scroll: 0 });
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!active) return;
    setVisited(true);
    const reader = container.current;
    const area = reader?.closest<HTMLElement>("[data-app-scroll-area]");
    if (!area || !reader) return;
    let width = area.clientWidth, zoom = document.documentElement.dataset.efText;
    let frame = 0;
    const remember = () => {
      if (frame || width !== area.clientWidth || zoom !== document.documentElement.dataset.efText) return;
      saved.current = position(area, reader, saved.current.card?.id);
    };
    const restore = () => {
      frame = 0;
      width = area.clientWidth;
      zoom = document.documentElement.dataset.efText;
      const { scroll, card } = saved.current;
      const item = card && Array.from(reader.querySelectorAll<HTMLElement>("[data-operator-id]"))
        .find(node => node.dataset.operatorId === card.id);
      if (item && card) {
        const box = item.getBoundingClientRect();
        const offset = card.offset < 0 ? card.offset * box.height / card.height : card.offset;
        area.scrollTop += box.top - area.getBoundingClientRect().top - Math.max(offset, 16 - box.height);
      } else {
        area.scrollTop = card ? 0 : scroll;
      }
      remember();
    };
    const resized = () => {
      if (!frame && (width !== area.clientWidth || zoom !== document.documentElement.dataset.efText))
        frame = requestAnimationFrame(restore);
    };
    const resize = typeof ResizeObserver === "function" ? new ResizeObserver(resized) : null;
    if (resize) resize.observe(reader);
    else window.addEventListener("resize", resized);
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(restore); });
    const cancel = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      width = area.clientWidth;
      zoom = document.documentElement.dataset.efText;
    };
    area.addEventListener("scroll", remember, {passive:true});
    area.addEventListener("pointerdown", cancel, {passive:true});
    area.addEventListener("wheel", cancel, {passive:true});
    return () => {
      resize?.disconnect();
      window.removeEventListener("resize", resized);
      cancelAnimationFrame(frame);
      area.removeEventListener("scroll", remember);
      area.removeEventListener("pointerdown", cancel);
      area.removeEventListener("wheel", cancel);
    };
  }, [active]);
  if (!visited && !active) return null;
  return <Activity mode={active ? "visible" : "hidden"}>
    <div ref={container} className="rm-skill-reader"><Catalog /></div>
  </Activity>;
}

export function SkillReader() {
  const epoch = useSessionEpoch();
  return <Reader key={epoch} />;
}
