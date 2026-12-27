import { useSyncExternalStore } from "react";

export type Source = "auto" | "site" | "github";
type Check = { native: boolean; pending: boolean; source: Source; result?: string; messages?: [string, string, string]; latest?: string; via?: string };
let state: Check = { native: false, pending: false, source: "auto" };
const listeners = new Set<() => void>();
let deadline: number | undefined;
function publish(change: Partial<Check>) {
  state = { ...state, ...change };
  listeners.forEach(listener => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// Keep a manual check accessible after leaving the updates screen. No account
// data, URLs or check results are persisted by the client.
export function useUpdates() {
  return useSyncExternalStore(subscribe, () => state);
}

export function connectUpdates(source: string) {
  if (state.native) return;
  publish({ native: true, source: source === "github" || source === "site" ? source : "auto" });
}

export function reportResult(result: string, latest?: string, via?: string, messages?: Check["messages"]) {
  window.clearTimeout(deadline);
  publish({ pending: false, result, messages, latest, via });
  return !!document.querySelector(".rm-check [role=status]")?.getClientRects().length;
}

export function startCheck(source: Source, timeout: string) {
  if (!state.native || state.pending) return false;
  publish({ pending: true, source });
  deadline = window.setTimeout(() => reportResult(timeout), 60000);
  return true;
}
