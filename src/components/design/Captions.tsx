"use client";

import { useMemo, useRef } from "react";
import { LuCaptions, LuCaptionsOff } from "react-icons/lu";
import { fixCaptions } from "@/lib/design/caption-look";
import {
  CAPTION_PLACES, CAPTION_PLACE_LABEL, CAPTION_STYLES, CAPTION_STYLE_LABEL, MAX_CAPTION, captionLangs, captionTrack, newCaptions, nudgeWord, retext,
  type CaptionPlace, type CaptionStyle, type Captions as Plan, type Speech, type Word,
} from "@/lib/design/captions";
import type { FrameReport } from "@/lib/design/checks";
import type { Doc } from "@/lib/design/model";
import { planOf, type TimedScene } from "@/lib/design/timeline";
import type { Kit } from "@/lib/kit";
import { langName, type LangId } from "@/lib/translate";
import { cn } from "@/lib/utils";

const field = "h-11 rounded-lg bg-white/[0.05] px-2 text-[13px] ring-1 ring-white/10 outline-none focus-visible:ring-2 focus-visible:ring-orange-400";

/**
 * The caption track of the open scene: its words on the scene's clock (drag one, or use the arrow keys, and the words
 * after it move along), the line itself to edit, and how the video's captions look. Font and colors are the kit's.
 */
export default function Captions({ doc, kit, scenes, index, speech, now, report, mobile, onChange, onSeal }: {
  doc: Doc; kit: Kit; scenes: TimedScene[]; index: number; speech: Speech | null; now: number; report: FrameReport | undefined; mobile: boolean;
  onChange: (d: Doc, group?: string) => void; onSeal: () => void;
}) {
  const plan = planOf(doc), c = plan.captions, scene = scenes[index];
  const track = useMemo(() => captionTrack(doc, doc.video, scenes, speech)[index], [doc, scenes, speech, index]);
  const langs = useMemo(() => captionLangs(doc, scenes), [doc, scenes]);
  const drag = useRef<{ x: number; k: number; words: Word[]; nudge: number[] | undefined } | null>(null);
  const set = (patch: Partial<Plan>, group?: string) => onChange({ ...doc, video: { ...plan, captions: { ...(c ?? newCaptions()), ...patch } } }, group);
  const toggle = () => {
    if (c) { const { captions: _, ...rest } = plan; return onChange({ ...doc, video: rest }); }
    // Turned on, every scene starts with captions that read and cover nothing.
    onChange(scenes.reduce((d, s) => fixCaptions(d, kit, s.frame, true), { ...doc, video: { ...plan, captions: newCaptions() } } as Doc));
  };

  const row = cn("grid items-center gap-2", mobile ? "grid-cols-2 py-1.5" : "grid-cols-[120px_minmax(0,1fr)_96px_96px] py-0.5");
  const button = (
    <button type="button" onClick={toggle} aria-pressed={!!c} className={cn("flex h-11 items-center gap-2 rounded-md px-1.5 text-left text-[12.5px] hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-orange-400", c ? "font-medium" : "text-muted-foreground")}>
      {c ? <LuCaptions aria-hidden="true" className="size-4 text-orange-300" /> : <LuCaptionsOff aria-hidden="true" className="size-4" />}Captions
    </button>
  );
  if (!c || !track) {
    return (
      <div className="flex items-center gap-2 border-b border-white/[0.07] px-3 py-1">
        {button}<span className="text-[12px] text-muted-foreground">Off. Turn them on to show the words big, as they are said.</span>
      </div>
    );
  }

  const { key, text, words, own } = track, line = c.lines[key], group = `captions-${key}`;
  const setLine = (l: Plan["lines"][string] | null, g?: string) => { const lines = { ...c.lines }; if (l) lines[key] = l; else delete lines[key]; set({ lines }, g); };
  const nudge = (from: NonNullable<typeof drag.current>, dt: number) => setLine({ ...line, nudge: nudgeWord(from.words, from.nudge, from.k, dt, scene.seconds) }, group);
  const bad = report?.checks.find((x) => x.name === "Captions" && !x.pass);
  const said = words.length ? words[words.length - 1].end - words[0].start : 0, fast = !plan.voice && words.length > 3 && words.length / said > 4.5;

  return (
    <div role="group" aria-label={`Captions of ${doc.nodes[scene.frame].name}`} className="border-b border-white/[0.07] px-3 py-1">
      <div className={row}>
        {button}
        {/* Many words: the track grows wider than its row and scrolls, so each one can still be grabbed. */}
        <div className={cn("overflow-x-auto rounded-md bg-white/[0.03] [scrollbar-width:thin]", mobile && "order-last col-span-2")}>
        <div className="relative h-11 overflow-hidden" style={{ minWidth: words.length * (mobile ? 56 : 32) }}>
          {words.map((w, k) => (
            <button key={k} type="button" title={w.text} aria-label={`"${w.text}" at ${w.start.toFixed(2)} s. Arrow keys move it and the words after it.`}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, k, words, nudge: line?.nudge }; }}
              onPointerMove={(e) => { const g = drag.current; if (g) nudge(g, ((e.clientX - g.x) / e.currentTarget.parentElement!.clientWidth) * scene.seconds); }}
              onPointerUp={() => { drag.current = null; onSeal(); }}
              onPointerCancel={() => { drag.current = null; onSeal(); }}
              onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); nudge({ x: 0, k, words, nudge: line?.nudge }, e.key === "ArrowLeft" ? -0.05 : 0.05); } }}
              onKeyUp={onSeal}
              className={cn("absolute inset-y-1.5 cursor-ew-resize touch-none overflow-hidden rounded-[5px] px-1 text-left text-[11.5px] leading-8 font-medium text-ellipsis whitespace-nowrap focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white",
                now >= w.start && now < (words[k + 1]?.start ?? w.end) ? "bg-orange-400 text-black" : "bg-white/[0.14] text-foreground hover:bg-white/[0.2]")}
              style={{ left: `${(w.start / scene.seconds) * 100}%`, width: `calc(${(((words[k + 1]?.start ?? w.end) - w.start) / scene.seconds) * 100}% - 2px)` }}>{w.text}</button>
          ))}
          {!words.length && <span className="grid h-full items-center px-2 text-[12px] text-muted-foreground">No words in this scene.</span>}
          {now >= 0 && now <= scene.seconds && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-10 w-px bg-white" style={{ left: `${(now / scene.seconds) * 100}%` }} />}
        </div>
        </div>
        <div className={mobile ? "flex gap-2" : "contents"}>
          <select aria-label="Caption style" value={c.style} onChange={(e) => set({ style: e.target.value as CaptionStyle })} className={cn(field, "w-full min-w-0 px-1.5")}>
            {CAPTION_STYLES.map((x) => <option key={x} value={x}>{CAPTION_STYLE_LABEL[x]}</option>)}
          </select>
          {/* Picking a place puts every scene there again, the ones Auto-fix moved too. */}
          <select aria-label="Caption place" value={c.places[scene.frame] ?? c.place} onChange={(e) => set({ place: e.target.value as CaptionPlace, places: {} })} className={cn(field, "w-full min-w-0 px-1.5")}>
            {CAPTION_PLACES.map((x) => <option key={x} value={x}>{CAPTION_PLACE_LABEL[x]}</option>)}
          </select>
        </div>
      </div>
      <div className={cn("flex items-center gap-2 pb-1", mobile ? "flex-wrap" : "pl-[128px]")}>
        <input aria-label="Caption words in this scene" value={text} maxLength={MAX_CAPTION} placeholder="Type what this scene says" onChange={(e) => setLine(retext(line, text, e.target.value), group)} onBlur={onSeal}
          className={cn(field, "min-w-0 flex-1 px-2.5", mobile && "basis-full text-base")} />
        {(own || line?.nudge) && <button type="button" onClick={() => setLine(null)} className="h-11 shrink-0 rounded-lg px-2 text-[12px] text-muted-foreground hover:bg-white/[0.07] hover:text-foreground focus-visible:outline-2 focus-visible:outline-orange-400">{plan.voice ? "Match the voice" : "Use the scene's text"}</button>}
        {langs.length > 0 && (
          <select aria-label="Caption language" value={c.lang ?? ""} onChange={(e) => set({ lang: (e.target.value || null) as LangId | null })} className={cn(field, "w-[112px] shrink-0")}>
            <option value="">As written</option>
            {langs.map((l) => <option key={l} value={l}>{langName(l)}</option>)}
          </select>
        )}
        <label className="flex h-11 shrink-0 cursor-pointer items-center gap-2 px-1 text-[12.5px]">
          <input type="checkbox" checked={c.panel} onChange={(e) => set({ panel: e.target.checked })} className="size-4 accent-orange-400" />Panel
        </label>
      </div>
      {(bad || fast) && (
        <p role="status" className={cn("flex items-center gap-2 pb-1 text-[12px]", !mobile && "pl-[128px]", bad ? "text-rose-200" : "text-amber-200/90")}>
          <span className="min-w-0 flex-1">{bad ? `${bad.detail[0].toUpperCase()}${bad.detail.slice(1)}.` : "These words go by fast. Make the scene longer or cut a few words."}</span>
          {bad && <button type="button" onClick={() => onChange(fixCaptions(doc, kit, scene.frame))} className="h-11 shrink-0 rounded-lg bg-white/[0.08] px-3 font-medium text-foreground hover:bg-white/[0.14] focus-visible:outline-2 focus-visible:outline-orange-400">Auto-fix</button>}
        </p>
      )}
    </div>
  );
}
