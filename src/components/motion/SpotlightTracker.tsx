"use client";

import { useEffect } from "react";

/** One pointer listener for the whole page: lights up the .spot card under the pointer at the pointer's position. */
export default function SpotlightTracker() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover)").matches) return;
    let raf = 0, last: HTMLElement | null = null, ev: PointerEvent | null = null;
    const run = () => {
      raf = 0;
      if (!ev) return;
      const el = (ev.target as Element | null)?.closest?.(".spot") as HTMLElement | null;
      if (last && last !== el) last.style.setProperty("--spot", "0");
      if (el) {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${ev.clientX - r.left}px`);
        el.style.setProperty("--my", `${ev.clientY - r.top}px`);
        el.style.setProperty("--spot", "1");
      }
      last = el;
    };
    const onMove = (e: PointerEvent) => { ev = e; if (!raf) raf = requestAnimationFrame(run); };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { window.removeEventListener("pointermove", onMove); cancelAnimationFrame(raf); };
  }, []);
  return null;
}
