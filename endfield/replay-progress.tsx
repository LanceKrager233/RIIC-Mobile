import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Action as SharedAction, type ActionProps } from "@riic/endfield-ui";
import { useMoodSimulation as useSimulation } from "@ef/mood-simulation/use-simulation";
import { formatDuration } from "@ef/step/step-engine";
import { useCopy } from "./labels";
import { useReplayMemory } from "./replay-memory";

export { Notice, Section } from "@riic/endfield-ui";

export function Action(props: ActionProps) {
  const { caption } = useReplayMemory();
  const t = useCopy();
  if (props.id !== "showResultBtn" || caption === null) return <SharedAction {...props} />;
  return <SharedAction {...props}>{t("继续回放", "繼續回放", "Resume")} <span className="rm-replay-elapsed">· {formatDuration(caption)}</span></SharedAction>;
}

// Keep the Web panel's validation and cancellation intact. Only an explicit
// press runs its real worker again. Seek after completion, never on navigation.
export function useMoodSimulation(...args: Parameters<typeof useSimulation>): ReturnType<typeof useSimulation> {
  const [config, , controls, ready] = args;
  const { bookmark, caption, setCaption } = useReplayMemory();
  const previous = useRef(bookmark);
  const run = useSimulation(...args);
  const { view, pending, started, error, reset, seek } = run;
  const key = useMemo(() => JSON.stringify([config, controls]), [config, controls]);
  const [resume, queue] = useState<{ target: number; key: string; seeking: boolean } | null>(null);
  useLayoutEffect(() => {
    if (previous.current !== bookmark) {
      previous.current = bookmark;
      setCaption(null);
      queue(null);
      reset();
      return;
    }
    if (!ready) return;
    if (bookmark.value?.key !== key) bookmark.value = null;
    if (pending) return;
    if (resume !== null) {
      if (!resume.seeking && resume.key === key && view && started && !error && resume.target < view.maxTSec) {
        queue({ ...resume, seeking: true });
        seek(resume.target);
        return;
      }
      queue(null);
    }
    if (started && view) {
      bookmark.value = view.tSec < view.maxTSec ? { key, seconds: view.tSec } : null;
      setCaption(null);
    } else {
      setCaption(bookmark.value?.seconds ?? null);
    }
  }, [bookmark, key, ready, started, view, pending, resume, error, reset, seek, setCaption]);

  return { ...run,
    // Do not flash the full day's chart while restoring an earlier time.
    ...(resume === null ? {} : { view: null, timeline: null, started: false }),
    showResults() {
      queue(caption !== null && bookmark.value?.key === key
        ? { target: bookmark.value.seconds, key, seeking: false } : null);
      setCaption(null);
      run.showResults();
    },
    reset() {
      bookmark.value = null;
      queue(null);
      setCaption(null);
      reset();
    }
  };
}
