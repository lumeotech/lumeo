"use client";

import { memo, useMemo, type ReactNode } from "react";
import { kitPalette } from "@/lib/design/flatten";
import type { Kit } from "@/lib/kit";
import type { BgStyle, Layout } from "@/lib/layout";
import { cn } from "@/lib/utils";
import LayoutSvg from "../LayoutSvg";

const Drawing = memo(function Drawing({ l, kit, seed, scene }: { l: Layout; kit: Kit; seed: number; scene?: BgStyle }) {
  const bg = useMemo(() => ({ imageUrl: null, palette: kitPalette(kit), seed, style: scene }), [kit, seed, scene]);
  return <LayoutSvg layout={l} logoSrc={kit.logo.src} bg={bg} label="" />;
});

/** One thing to pick, drawn in the kit. */
export function Pick({ l, kit, name, label, seed = 1, scene, on, onPick }: { l: Layout | null; kit: Kit; name: string; label: string; seed?: number; scene?: BgStyle; on?: boolean; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} aria-label={label} aria-pressed={on}
      className={cn("group/pick grid content-start gap-1.5 rounded-lg text-left text-[13px] outline-none", on ? "text-orange-300" : "text-muted-foreground hover:text-foreground")}>
      <span className={cn("block max-h-40 overflow-hidden rounded-md ring-offset-2 ring-offset-card group-focus-visible/pick:ring-2 group-focus-visible/pick:ring-orange-400", on ? "ring-2 ring-orange-400" : "ring-white/25 group-hover/pick:ring-1")}>
        {l ? <Drawing l={l} kit={kit} seed={seed} scene={scene} /> : <span className="block aspect-video bg-white/[0.06]" />}
      </span>
      <span className="truncate">{name}</span>
    </button>
  );
}
export const Picks = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">{children}</div>;
