import { sklandErrorKey } from "@ef/skland-feedback";
import { sklandApi as request, SklandRequestError } from "@ef/skland-client";

export { SklandRequestError };
export const CHECK_WEBSITE_SESSION = "riic:endfield:check-website-session";
export const SKLAND_DISCOVERY = "riic:endfield:skland-discovery";
let listOwner: string | undefined;
export function forgetSklandOwner() { listOwner = undefined; }

// The website and Skland both refresh on foreground. Hold responses (never
// requests or credentials) until the paired account provider has identified
// the owner. A destroyed page or changed owner invalidates the old response.
let foreground: Promise<boolean> | undefined;
export function holdSklandResponses() {
  let settle!: (sameSession: boolean) => void;
  const gate = new Promise<boolean>(resolve => { settle = resolve; });
  foreground = gate;
  return (sameSession: boolean) => {
    if (foreground === gate) foreground = undefined;
    settle(sameSession);
  };
}

async function verifyOwner(signal: AbortSignal) {
  while (foreground && !signal.aborted) {
    if (!await foreground) throw new DOMException("Session changed", "AbortError");
  }
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
}

// Preserve the original typed error for the shared controller. Only the
// website-session failure warrants a new check. Skland token expiration,
// rate limiting and connection failures stay in their own recovery flows.
export const sklandApi: typeof request = async <T>(action: string, signal: AbortSignal, body?: unknown) => {
  try {
    // Initial discovery has no cancel control in the paired page. Bound only
    // reads, preserving the provider's own cancellation and login lifetimes.
    const read = action === "accounts" || action === "roles" || action === "sync";
    const limit = read ? AbortSignal.any([signal, AbortSignal.timeout(action === "sync" ? 30000 : 15000)]) : signal;
    const value = await request<T>(action, limit, body);
    if (foreground || signal.aborted) await verifyOwner(signal);
    if (action === "accounts") {
      // The server's ownerKey is opaque and differs from a website user ID.
      // A recovery request can discover a changed cookie without a focus
      // event. Never show or apply that list under the previous identity.
      const next = (value as { ownerKey?: unknown } | null)?.ownerKey;
      if (typeof next !== "string" || !next) throw new Error("Missing account owner");
      if (listOwner && listOwner !== next) {
        window.dispatchEvent(new Event(CHECK_WEBSITE_SESSION));
        throw new DOMException("Session changed", "AbortError");
      }
      listOwner = next;
      window.dispatchEvent(new CustomEvent(SKLAND_DISCOVERY, { detail: null }));
    }
    return value;
  }
  catch (error) {
    if (!signal.aborted && error instanceof SklandRequestError &&
        error.status === 401 && error.code === "AIC-AUTH-2008") {
      window.dispatchEvent(new Event(CHECK_WEBSITE_SESSION));
    } else if (action === "accounts" && !signal.aborted &&
        !(error instanceof DOMException && error.name === "AbortError")) {
      window.dispatchEvent(new CustomEvent(SKLAND_DISCOVERY, {
        detail: sklandErrorKey(error, "SklandErrors.unavailable")
      }));
    }
    throw error;
  }
};
