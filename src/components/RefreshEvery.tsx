"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Reads the page again every few seconds while the tab is visible, so a live list stays live. For ten minutes: a tab left
 * open would keep the database awake all day (src/lib/cron.ts). A slow pace (over five minutes) goes on.
 */
export default function RefreshEvery({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const end = seconds > 300 ? Infinity : Date.now() + 600_000;
    const t = setInterval(() => { if (Date.now() > end) clearInterval(t); else if (document.visibilityState === "visible") router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
