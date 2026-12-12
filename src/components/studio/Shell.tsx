"use client";

import { useState, type ReactNode } from "react";
import type { IconType } from "react-icons";
import { LuChevronDown } from "react-icons/lu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import "./studio.css";

/**
 * The Studio's frame. From 1024 px the window holds three columns and only the side panels scroll. Below that the
 * columns dissolve (`contents`) into one list: the preview pinned on top, then the words, the layouts and tools, the
 * closed sections, with the download in a bar at the bottom.
 */
export const COLS = "flex flex-col pb-24 max-lg:[reading-flow:flex-visual] lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[280px_minmax(0,1fr)_280px] lg:grid-rows-[minmax(0,1fr)] lg:pb-0 xl:grid-cols-[320px_minmax(0,1fr)_320px]";
/** A card type's two columns, the stage and its form, inside COLS. */
export const SPLIT = "contents lg:col-span-2 lg:grid lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_280px] lg:grid-rows-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_320px]";
export const STAGE = "contents lg:@container lg:flex lg:min-h-0 lg:min-w-0 lg:flex-col lg:bg-dots";
export const STAGE_BAR = "max-lg:order-3 flex shrink-0 flex-wrap items-center gap-2 border-b border-white/10 bg-background px-3 py-2 lg:bg-card/80";
export const STAGE_CHECKS = "max-lg:order-5 space-y-1 border-t border-white/10 bg-background px-4 py-3 lg:max-h-[34%] lg:shrink-0 lg:overflow-y-auto lg:bg-card/80";
/** A side panel: `SIDE_BODY` scrolls on its own, `SIDE_FOOT` keeps the export in view. */
export const SIDE = "max-lg:order-4 min-w-0 border-white/10 bg-card lg:flex lg:min-h-0 lg:flex-col lg:border-l";
export const SIDE_BODY = "space-y-4 p-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto";
export const SIDE_FOOT = "space-y-2 border-t border-white/10 p-4 lg:max-h-[60%] lg:shrink-0 lg:overflow-y-auto";

/** The visual on the stage, as large as its space allows. Pinned to the top of the page on phones. */
export function Preview({ ratio, children, empty }: { ratio: number; children: ReactNode; empty?: boolean }) {
  if (empty) return <div className="max-lg:order-1 grid min-h-40 place-items-center p-6 text-center text-sm text-muted-foreground max-lg:bg-dots lg:min-h-0 lg:flex-1">{children}</div>;
  return (
    <div className="sticky top-0 z-30 max-lg:order-1 h-(--st-h) shrink-0 p-3 max-lg:border-b max-lg:border-white/10 max-lg:bg-dots lg:static lg:h-auto lg:min-h-0 lg:flex-1 lg:p-6"
      style={{ "--st-h": `min(36dvh, (100vw - 1.5rem) / ${ratio} + 1.5rem)` } as React.CSSProperties}>
      <div className="grid size-full place-items-center [container-type:size]">
        <div style={{ width: `min(100cqw, 100cqh * ${ratio})` }}>{children}</div>
      </div>
    </div>
  );
}

/** The other layouts under the stage, as a strip of small pictures. */
export function Strip({ label, items }: { label: string; items: { id: string; name: string; on: boolean; ratio: number; mark?: ReactNode; onPick: () => void; picture: ReactNode }[] }) {
  return (
    <div className="max-lg:order-3 shrink-0 overflow-x-auto border-b border-white/10 bg-background lg:border-t lg:border-b-0 lg:bg-card/80">
      <div role="group" aria-label={label} className="mx-auto flex w-max gap-3 px-4 py-2.5">
        {items.map((it) => (
          <button key={it.id} type="button" onClick={it.onPick} aria-pressed={it.on} className="group flex flex-col items-center gap-1 rounded-md outline-none">
            <span className={cn("block h-13 overflow-hidden rounded-md transition group-focus-visible:ring-2 group-focus-visible:ring-white", it.on ? "ring-2 ring-orange-400" : "opacity-70 ring-1 ring-white/15 group-hover:opacity-100")} style={{ aspectRatio: it.ratio }}>{it.picture}</span>
            <span className={cn("flex items-center gap-1 text-[11px]", it.on ? "text-orange-300" : "text-muted-foreground")}>{it.mark}{it.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** A closed section of a side panel. What is inside loads the first time it opens, and keeps its state when it closes. */
export function Section({ id, title, icon: Icon, note, open, onOpen, children }: { id: string; title: string; icon: IconType; note?: ReactNode; open: string | null; onOpen: (id: string | null) => void; children: ReactNode }) {
  const on = open === id;
  const [seen, setSeen] = useState(on);
  if (on && !seen) setSeen(true);
  return (
    <section className="border-b border-white/[0.07]">
      <h2>
        <button type="button" aria-expanded={on} aria-controls={`st-${id}`}
          onClick={(e) => { const el = e.currentTarget; onOpen(on ? null : id); requestAnimationFrame(() => el.scrollIntoView({ block: "nearest" })); }}
          className="flex h-11 w-full items-center gap-2 px-4 text-left text-[13px] font-medium transition hover:bg-white/[0.03] focus-visible:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-orange-400/60 focus-visible:outline-none focus-visible:ring-inset">
          <Icon aria-hidden className={cn("size-4 shrink-0 transition", on ? "text-orange-300" : "text-muted-foreground")} />
          <span className="shrink-0">{title}</span>
          <span className="ml-auto flex min-w-0 items-center gap-1.5 truncate text-[11px] font-normal text-muted-foreground">{note}</span>
          <LuChevronDown aria-hidden className={cn("size-3.5 shrink-0 text-muted-foreground transition", on && "rotate-180")} />
        </button>
      </h2>
      <div id={`st-${id}`} hidden={!on} className="space-y-3 px-4 pt-1 pb-4">{seen && children}</div>
    </section>
  );
}

/** One choice of the top bar: what it is set to, and its options in a popover. */
export function BarMenu({ label, value, children, className, wide }: { label: string; value: ReactNode; children: (close: () => void) => ReactNode; className?: string; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn("group flex h-11 min-w-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] ring-1 ring-white/10 max-sm:px-2 max-sm:text-xs transition hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-orange-400/60 focus-visible:outline-none lg:h-8", className)}>
        <span className="text-muted-foreground max-xl:sr-only">{label}</span>
        <span className="min-w-0 truncate font-medium">{value}</span>
        <LuChevronDown aria-hidden className="ml-auto size-3.5 shrink-0 text-muted-foreground transition group-data-[state=open]:rotate-180" />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={8} className={cn("st-touch max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto p-2.5", wide && "sm:w-[26rem]")}>
        {children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  );
}

/** The export's main button: in the panel on a desktop, in a bar along the bottom of a phone, next to the checks. */
export function ActionBar({ passed, total, children }: { passed?: number; total?: number; children: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:border-t max-lg:border-white/10 max-lg:bg-card/95 max-lg:p-3 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-lg:backdrop-blur-md">
      {total !== undefined && (
        <a href="#checks" aria-label={`${passed} of ${total} checks pass. See the checks`}
          className={cn("grid h-11 shrink-0 place-items-center rounded-full px-3.5 font-mono text-xs lg:hidden", passed === total ? "bg-emerald-400/10 text-emerald-300" : "bg-red-400/10 text-red-300")}>
          {passed}/{total}
        </a>
      )}
      {children}
    </div>
  );
}
