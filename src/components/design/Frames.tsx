"use client";

import { memo, useDeferredValue, useEffect, useMemo, useRef } from "react";
import { LuPlus } from "react-icons/lu";
import type { FrameReport } from "@/lib/design/checks";
import { flattenFrame } from "@/lib/design/flatten";
import type { Doc } from "@/lib/design/model";
import type { Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";
import LayoutSvg from "../LayoutSvg";

const NO_BG = { imageUrl: null, palette: [], seed: 1 };

/** The frames of the design in a row, each with its check mark: pick one to go to it, or add another. */
export default function Frames({ doc, kit, reports, current, onPick, onAdd }: {
  doc: Doc; kit: Kit; reports: Record<string, FrameReport>; current: string | null; onPick: (id: string) => void; onAdd: (e: { currentTarget: Element }) => void;
}) {
  // Drawn a moment after the canvas, so a drag stays smooth.
  const late = useDeferredValue(doc), marks = useDeferredValue(reports);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { row.current?.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [current]);
  return (
    <div ref={row} role="group" aria-label="Frames" className="z-20 flex h-[72px] shrink-0 items-center gap-2.5 overflow-x-auto border-t border-white/[0.07] bg-card px-3.5 [scrollbar-width:thin]">
      {late.roots.map((id) => marks[id] && late.nodes[id]?.type === "frame" && <Chip key={id} doc={late} kit={kit} id={id} report={marks[id]} on={id === current} onPick={onPick} />)}
      <button type="button" aria-label="Add a frame" aria-haspopup="menu" onClick={onAdd} className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-muted-foreground transition-colors hover:bg-white/[0.1] hover:text-foreground focus-visible:outline-2 focus-visible:outline-orange-400"><LuPlus aria-hidden="true" className="size-[18px]" /></button>
    </div>
  );
}

// A frame's report is made again only when one of its layers or the kit changed, so it also says when to draw again.
const Chip = memo(function Chip({ doc, kit, id, report, on, onPick }: { doc: Doc; kit: Kit; id: string; report: FrameReport; on: boolean; onPick: (id: string) => void }) {
  const l = useMemo(() => flattenFrame(doc, kit, id).layout, [doc, kit, id]);
  return (
    <button type="button" aria-pressed={on} onClick={() => onPick(id)} title={doc.nodes[id].name} aria-label={`${doc.nodes[id].name}: ${report.passed} of ${report.checks.length} checks pass`}
      className={cn("relative h-12 shrink-0 rounded-[5px] outline-none focus-visible:ring-2 focus-visible:ring-orange-400", on ? "ring-2 ring-orange-400 ring-offset-2 ring-offset-card" : "ring-1 ring-white/10")}
      style={{ width: Math.min(160, Math.max(24, (48 * l.width) / l.height)) }}>
      <span className="grid size-full place-items-center overflow-hidden rounded-[5px]"><LayoutSvg layout={l} logoSrc={kit.logo.src} bg={NO_BG} label="" className="h-full max-h-12" /></span>
      <span aria-hidden="true" className={cn("absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-card", report.pass ? "bg-emerald-400" : "bg-rose-400")} />
    </button>
  );
}, (a, b) => a.report === b.report && a.on === b.on && a.onPick === b.onPick);
