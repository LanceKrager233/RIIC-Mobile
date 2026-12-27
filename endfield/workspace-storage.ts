import { parseWorkspace, STORAGE_KEY } from "@riic/endfield-solver/model.mjs";
import { RESULT_STORAGE_KEY } from "@ef/result-cache";

// Only the mobile build of the paired state module uses this adapter. It never
// changes window.localStorage, account state, preferences or the solver's data.
export const STORAGE_CONFLICT = "riic:endfield:storage-conflict";
let expected: string | null | undefined;
export const CACHE_STATUS = "riic:endfield:cache-status";
let planned: string | undefined;
let queued: { workspace: string; result: string | null } | undefined;

export function planArchive(workspace: string) {
  planned = workspace;
  if (queued && queued.workspace !== planned) queued = undefined;
}
export function archivePending() {
  // Cleared archives have no plan and must never be recreated by a switch.
  return planned !== undefined && planned !== expected;
}
export function readArchive() {
  planned = undefined;
  queued = undefined;
  expected = undefined;
  expected = localStorage.getItem(STORAGE_KEY);
  return expected;
}

// The shared provider keeps a blank editable workspace when it cannot parse a
// save. Only the exact original read by this WebView is an archival backup.
export function unreadableOriginal() {
  if (!expected) return;
  try { parseWorkspace(expected); }
  catch { return expected; }
}

export function matchesSavedCopy(raw: string) {
  return archiveIsCurrent() && raw === expected;
}

// A page can be hidden before a storage event is delivered. Compare again
// inside the actual writer (including pagehide, repair and debounced saves).
// A read failure latches the guard until the user reloads the archive.
export function archiveIsCurrent() {
  if (expected === undefined) return false;
  try {
    if (localStorage.getItem(STORAGE_KEY) === expected) return true;
  } catch { /* An unreadable key cannot be treated as empty. */ }
  expected = undefined;
  window.dispatchEvent(new Event(STORAGE_CONFLICT));
  return false;
}
function check(key: string) {
  if ((key === STORAGE_KEY || key === RESULT_STORAGE_KEY) && !archiveIsCurrent()) {
    throw new Error("Endfield local data changed");
  }
}

// The paired provider writes the derived cache immediately, but persists a
// changed roster after a debounce. Keep the previous valid pair intact until
// the new draft is on disk, including if Android kills the page or storage fills.
function cache(value: string | null) {
  if (planned !== undefined && archivePending()) {
    queued = { workspace: planned, result: value };
    return;
  }
  if (value === null) localStorage.removeItem(RESULT_STORAGE_KEY);
  else localStorage.setItem(RESULT_STORAGE_KEY, value);
  window.dispatchEvent(new CustomEvent(CACHE_STATUS, { detail: true }));
}

export const workspaceStorage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = {
  getItem(key) {
    if (key === STORAGE_KEY) {
      check(key);
      return expected ?? null;
    }
    return localStorage.getItem(key);
  },
  setItem(key, value) {
    check(key);
    if (key === RESULT_STORAGE_KEY) return cache(value);
    localStorage.setItem(key, value);
    if (key !== STORAGE_KEY) return;
    expected = value;
    if (queued && queued.workspace === value && archiveIsCurrent()) {
      const { result } = queued;
      queued = undefined;
      try { cache(result); }
      catch {
        // The setup succeeded independently of this optional result cache.
        window.dispatchEvent(new CustomEvent(CACHE_STATUS, { detail: false }));
      }
    }
  },
  removeItem(key) {
    check(key);
    if (key === RESULT_STORAGE_KEY) return cache(null);
    localStorage.removeItem(key);
    if (key === STORAGE_KEY) {
      expected = null;
      queued = undefined;
      planned = undefined;
    }
  }
};
