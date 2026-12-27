import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useWorkspace } from "@ef/state";
import { useSessionEpoch } from "./workspace";

type Bookmark = { value: { key: string; seconds: number } | null };
type Memory = { bookmark: Bookmark; caption: number | null; setCaption: (seconds: number | null) => void };
const Context = createContext<Memory | null>(null);

// A cursor lives only in this WebView, for this account and this exact draft.
// Do not retain a suspended Worker, timeline, event log or a second workspace.
export function ReplayMemory({ children }: { children: ReactNode }) {
  const epoch = useSessionEpoch();
  const { workspace } = useWorkspace();
  const bookmark = useMemo<Bookmark>(() => ({ value: null }), [epoch, workspace]);
  const [caption, setCaption] = useState<number | null>(null);
  const memory = useMemo(() => ({ bookmark, caption, setCaption }), [bookmark, caption]);
  return <Context.Provider value={memory}>{children}</Context.Provider>;
}

export function useReplayMemory() {
  const memory = useContext(Context);
  if (!memory) throw new Error("Missing replay memory provider");
  return memory;
}
