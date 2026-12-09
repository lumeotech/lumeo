"use client";

import { useEffect } from "react";

/**
 * Registers the service worker (public/sw.js) in production builds. It never caches pages, so there is nothing to
 * reload when a new one takes over after a deploy. In development it removes any worker a production run left on the
 * same origin, so `next dev` never gets a cached chunk.
 */
export default function RegisterSw() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister())).catch(() => {});
      return;
    }
    const go = () => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => { /* no app mode, the site works as before */ });
    if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
  }, []);
  return null;
}
