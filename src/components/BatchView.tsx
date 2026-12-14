"use client";

import { useMemo } from "react";
import { LuCheck, LuX } from "react-icons/lu";
import { Textarea } from "@/components/ui/textarea";
import type { Format } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import { readyScene } from "@/lib/background";
import { materialOf } from "@/lib/materials";
import { parseAnnouncement } from "@/lib/parse";
import { planPosts } from "@/lib/poster";
import { cn } from "@/lib/utils";
import LayoutSvg from "./LayoutSvg";
import type { Background } from "./render";

export const BATCH_MAX = 12;
export type BatchItem = { line: string; layout: Layout | null; reason: string | null };

const linesOf = (text: string) => text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, BATCH_MAX);

/** The ready scene a kit's post starts with; none for a kit that has its own material. */
export const sceneOfPost = (kit: Kit, text: string, seed: number) => (materialOf(kit, seed) ? null : readyScene(text, seed));
export const batchScenes = (text: string, kit: Kit, seed: number) => linesOf(text).flatMap((line, i) => sceneOfPost(kit, line, seed + i)?.src ?? []);

/** One visual per line: the best passing layout for each sentence, in the current format and kit, on its scene when that is ready. */
export function planBatch(text: string, kit: Kit, format: Format, seed: number, scenes: Record<string, string>): BatchItem[] {
  return linesOf(text).map((line, i) => {
    try {
      const ls = planPosts(kit, format, parseAnnouncement(line), seed + i, { scene: scenes[sceneOfPost(kit, line, seed + i)?.src ?? ""] });
      const best = ls.find((l) => l.pass) ?? null;
      return { line, layout: best, reason: best ? null : ls[0]?.checks.find((c) => !c.pass)?.detail ?? "no layout fits" };
    } catch (e) {
      return { line, layout: null, reason: (e as Error).message };
    }
  });
}

export default function BatchView({ value, onChange, kit, format, seed, scenes, bg, guides }: {
  value: string;
  onChange: (v: string) => void;
  kit: Kit;
  format: Format;
  seed: number;
  scenes: Record<string, string>;
  bg: Background;
  guides: boolean;
}) {
  const items = useMemo(() => planBatch(value, kit, format, seed, scenes), [value, kit, format, seed, scenes]);
  const lines = value.split(/\r?\n/).filter((x) => x.trim()).length;
  const tall = format.width / format.height < 1;
  return (
    <div className="w-full space-y-5">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor="batch" className="text-xs font-medium">One announcement per line</label>
          <span className={cn("font-mono text-[10px]", lines > BATCH_MAX ? "text-amber-300" : "text-muted-foreground")}>{Math.min(lines, BATCH_MAX)}/{BATCH_MAX} lines</span>
        </div>
        <Textarea id="batch" value={value} onChange={(e) => onChange(e.target.value)} rows={5} placeholder={"Weekend update: v2 is live\nCommunity call this Friday\nNew release: faster exports"}
          className="border-0 bg-black/30 font-mono text-[13px] leading-relaxed shadow-none ring-1 ring-white/10 focus-visible:ring-orange-400/50" />
        {lines > BATCH_MAX && <p className="text-[11px] text-amber-300">Only the first {BATCH_MAX} lines are used.</p>}
      </div>
      {items.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Write a few lines to plan a week of posts at once.</p>
      ) : (
        <div className={cn("grid gap-5", tall ? "grid-cols-2 sm:grid-cols-4" : format.width / format.height >= 2.5 ? "grid-cols-1 xl:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3")}>
          {items.map((it, i) => (
            <figure key={i} className="group min-w-0 space-y-2">
              <figcaption className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                {it.layout ? <LuCheck className="size-3 shrink-0 text-emerald-400" /> : <LuX className="size-3 shrink-0 text-red-400" />}
                <span className="truncate">{String(i + 1).padStart(2, "0")} · {it.line}</span>
              </figcaption>
              {it.layout ? (
                <span className="block overflow-hidden rounded-lg ring-1 ring-white/10 transition duration-300 group-hover:ring-white/30">
                  <LayoutSvg layout={it.layout} logoSrc={kit.logo.src} bg={{ ...bg, seed: seed + i }} showGuides={guides} label={`${format.name}: ${it.line}`} />
                </span>
              ) : (
                <span className="grid place-items-center rounded-lg bg-white/[0.03] p-4 text-center text-xs text-muted-foreground ring-1 ring-white/10" style={{ aspectRatio: `${format.width} / ${format.height}` }}>{it.reason}</span>
              )}
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
