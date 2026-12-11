"use client";

import { useEffect, useRef } from "react";
import type { Layout } from "@/lib/layout";
import LayoutSvg from "../LayoutSvg";
import type { Background } from "../render";

/**
 * A card preview that plays its entrance with anime.js (update 40) when it first shows, when `play` changes (the
 * Replay button) and when the layout's shape changes (format or variant), but not on every keystroke.
 */
export default function AnimatedLayout({ play, ...p }: { layout: Layout; logoSrc: string; bg: Background; label: string; play: number }) {
  const box = useRef<HTMLDivElement>(null);
  const layout = useRef(p.layout);
  layout.current = p.layout;
  const shape = `${p.layout.format}-${p.layout.variant}`;
  useEffect(() => {
    const svg = box.current?.querySelector("svg");
    if (!svg) return;
    let stop = () => {};
    let live = true;
    import("./motion").then(({ playCard }) => { if (live) stop = playCard(svg, layout.current); }).catch(() => {});
    return () => { live = false; stop(); };
  }, [shape, play]);
  return <div ref={box}><LayoutSvg {...p} /></div>;
}
