import { useLayoutEffect, useRef, useState } from "react";
import { useAccount as useWebsiteAccount } from "@ef/account";
import { useSessionCheck } from "./access";

export type { AccountAction } from "@ef/account";

// The settings screen and the drawer both expose website account actions.
// A foreground refresh is separate from the shared provider's initial
// pending flag. Hide account controls until the owner is known, keeping
// local display, backup and schedule controls available.
export function useAccount(): ReturnType<typeof useWebsiteAccount> {
  const account = useWebsiteAccount();
  const checking = useSessionCheck();
  const [verifying, setVerifying] = useState(false);
  const request = useRef(false);
  const owner = account.session?.user.id;
  const valid = useRef(false);
  useLayoutEffect(() => {
    valid.current = !!owner && !checking;
    return () => { valid.current = false; };
  }, [owner, checking]);
  const pending = checking || verifying || account.pending;

  const run: typeof account.run = async (action, password) => {
    if (!owner || pending || account.busy || request.current || !valid.current) throw new Error("BUSY");
    request.current = true;
    setVerifying(true);
    try {
      // Another page can replace the website cookie without a WebView focus
      // event. Bind the explicit action to the user who actually approved it.
      const confirmed = await account.refresh();
      if (!valid.current || document.hidden || confirmed?.user.id !== owner) throw new Error("SIGNED_OUT");
      await account.run(action, password);
    } finally {
      request.current = false;
      setVerifying(false);
    }
  };
  return { ...account, session: checking ? null : account.session, pending, run, isAdmin: !pending && account.isAdmin };
}
