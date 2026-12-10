"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { accountLocal, LOCAL_CHANGE } from "./local";
import { syncOnce } from "./sync";

/** Sent by the dashboard once a sign-in has merged this device with the account. */
export const SIGNED_IN = "lumeo:signed-in";

/**
 * Mounted on every page. Does nothing unless this browser signed in (update 37): then it takes a newer copy from the
 * account when the page opens, and sends this device's kits and templates when they change (checked every 15 s, on
 * a change in this tab, and when the tab is hidden).
 */
export default function AccountSync() {
  useEffect(() => {
    let stop: (() => void) | null = null;
    const start = () => {
      if (stop || !accountLocal()?.merged) return;
      let busy = false, again = false, timer = 0;
      const run = async () => {
        if (busy) { again = true; return; }
        busy = true;
        const r = await syncOnce();
        busy = false;
        if (r.state === "signed-out") { stop?.(); stop = null; return; }
        if (r.pulled && /^\/(studio|design|audit|dashboard)/.test(window.location.pathname)) {
          toast("Your kits and templates were updated from your account.", { action: { label: "Reload", onClick: () => window.location.reload() } });
        }
        if (again) { again = false; void run(); }
      };
      void run();
      const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(run, 1500); };
      const onHide = () => { if (document.visibilityState === "hidden") void run(); };
      const every = window.setInterval(run, 15_000);
      window.addEventListener(LOCAL_CHANGE, soon);
      document.addEventListener("visibilitychange", onHide);
      stop = () => { window.clearInterval(every); window.clearTimeout(timer); window.removeEventListener(LOCAL_CHANGE, soon); document.removeEventListener("visibilitychange", onHide); };
    };
    start();
    window.addEventListener(SIGNED_IN, start);
    return () => { window.removeEventListener(SIGNED_IN, start); stop?.(); };
  }, []);
  return null;
}
