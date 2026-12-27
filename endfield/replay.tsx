import { useLayoutEffect, useRef, useState, type ComponentProps, type MouseEvent } from "react";
import { SkipBack, SkipForward } from "lucide-react";
import { MoodCharts as Charts } from "@ef/mood-simulation/charts";
import { StepLog as Log, StepStats as Stats } from "@ef/components/StepPanels";
import { formatClock, formatDuration } from "@ef/step/step-engine";
import type { StepView } from "@ef/step/step-types";
import { useCopy } from "./labels";
import { nextReplaySeek, shiftReplayTime } from "./replay-seek.mjs";
import "./replay.css";

// Use the same simulated clock as the event log. A chart's hover time is
// elapsed time at a sampled point, which can differ from the worker cursor.
function useCursor(view: StepView) {
  const t = useCopy();
  const time = formatClock(view.tSec, view.startHour)
    .replace(/^(\d{2}:\d{2}):00(?= |$)/, "$1")
    .replace(/ \(\+(\d+)d\)$/, t(" +$1天", " +$1天", " +$1d"));
  const elapsed = formatDuration(view.tSec);
  const duration = formatDuration(view.maxTSec);
  return { time, elapsed, duration };
}

export function MoodCharts(props: ComponentProps<typeof Charts>) {
  const { view, onSeek } = props;
  const t = useCopy();
  const { time, elapsed, duration } = useCursor(view);
  const [target, setTarget] = useState<number | null>(null);
  const sent = useRef<{ view: StepView; seconds: number } | null>(null);
  const start = (target ?? view.tSec) <= 0;
  const end = (target ?? view.tSec) >= view.maxTSec;
  const root = useRef<HTMLDivElement>(null);

  // The clock, charts and stats always show the same completed worker view.
  // Cancelling, editing or leaving unmounts this queue with the charts.
  useLayoutEffect(() => {
    if (target === null) return;
    const next = nextReplaySeek(sent.current, view, target);
    if (next && next === sent.current) return;
    sent.current = next;
    if (next) onSeek(next.seconds);
    else setTarget(null);
  }, [target, view, onSeek]);

  function shift(seconds: number) {
    setTarget(previous => shiftReplayTime(view, previous, seconds));
  }

  // The paired panel scrolls #moodCharts into view on completion. Reserve
  // space for the controls and the manual tabs, including wrapped labels.
  useLayoutEffect(() => {
    const node = root.current;
    const tabs = node?.closest(".ef-manual-page")?.querySelector<HTMLElement>(":scope > [data-slot=tabs]");
    const panel = node?.closest<HTMLElement>("#manual-simulation");
    const controls = node?.firstElementChild;
    if (!panel || !tabs || !controls) return;
    panel.setAttribute("data-rm-replay", "");
    const measure = () => {
      const top = getComputedStyle(tabs).position === "sticky" ? tabs.offsetHeight : 0;
      panel.style.setProperty("--rm-replay-top", top + "px");
      panel.style.setProperty("--rm-replay-bar", controls.getBoundingClientRect().height + "px");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(tabs);
    observer.observe(controls);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      panel.removeAttribute("data-rm-replay");
      panel.style.removeProperty("--rm-replay-top");
      panel.style.removeProperty("--rm-replay-bar");
    };
  }, []);

  return <div className="rm-ef-replay" ref={root}>
    <div className="rm-replay-bar" role="group" aria-label={t("回放时间", "回放時間", "Replay time")}>
      <button type="button" aria-label={t("跳到开始", "跳至開始", "Jump to start")}
        disabled={start} onClick={() => setTarget(0)}><SkipBack size={17} aria-hidden /></button>
      <button type="button" aria-label={t("后退一小时", "後退一小時", "Back one hour")}
        disabled={start} onClick={() => shift(-3600)}>−1h</button>
      <output aria-live="polite" aria-atomic="true" aria-busy={target !== null}>
        <strong>{time}</strong>
        <span><span className="sr-only">{t("已过", "已過", "Elapsed")} </span>{elapsed} / {duration}</span>
      </output>
      <button type="button" aria-label={t("前进一小时", "前進一小時", "Forward one hour")}
        disabled={end} onClick={() => shift(3600)}>+1h</button>
      <button type="button" aria-label={t("跳到结束", "跳至結束", "Jump to end")}
        disabled={end} onClick={() => setTarget(view.maxTSec)}><SkipForward size={17} aria-hidden /></button>
    </div>
    <Charts {...props} onSeek={setTarget} />
  </div>;
}

export function StepLog(props: ComponentProps<typeof Log>) {
  // StepLog reuses the viewport across pages. Only its previous/next
  // buttons should reset reading position, never a live worker update.
  function turnPage(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element) || !event.target.closest("#logList + .ef-actions button")) return;
    const list = event.currentTarget.querySelector<HTMLElement>("#logList [data-slot=scroll-area-viewport]");
    if (!list) return;
    list.scrollTop = 0;
    list.scrollIntoView({ block: "nearest" });
  }
  return <div className="rm-replay-log" onClick={turnPage}><Log {...props} /></div>;
}

export function StepStats(props: ComponentProps<typeof Stats>) {
  const t = useCopy();
  const { time, elapsed, duration } = useCursor(props.view);
  const root = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState(false);
  useLayoutEffect(() => {
    const tables = root.current?.querySelectorAll("table");
    if (!tables) return;
    const observer = new ResizeObserver(() => {
      setScroll(Array.from(tables).some(table => {
        const viewport = table.closest("[data-slot=scroll-area-viewport]");
        return viewport && viewport.clientWidth && viewport.scrollWidth > viewport.clientWidth + 1;
      }));
    });
    tables.forEach(table => {
      observer.observe(table);
      const viewport = table.closest("[data-slot=scroll-area-viewport]");
      if (viewport) observer.observe(viewport);
    });
    return () => observer.disconnect();
  }, []);
  return <div ref={root} className="rm-replay-stats">
    <p className="rm-replay-until">
      <strong>{t("统计截至", "統計截至", "Stats through")} {time}</strong>
      <span>{elapsed} / {duration}</span>
      {props.view.tSec < props.view.maxTSec && <span>{t(
        "图表下的积分和均值按全程计算。",
        "圖表下的積分和均值按全程計算。",
        "Chart integrals and averages cover the full simulation."
      )}</span>}
      {scroll && <span>{t("左右滑动表格查看更多列。", "左右滑動表格查看更多欄位。", "Swipe across the table for more columns.")}</span>}
    </p>
    <Stats {...props} />
  </div>;
}
