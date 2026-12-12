"use client";

import { useEffect, useRef, useState } from "react";
import { LuCalendarDays, LuListPlus } from "react-icons/lu";
import { dayLabel, isDay, linesToWeek, nextMonday, planWeek, WEEK_HANDOFF_KEY, weekOf, type DayPlan, type WeekHandoff } from "@/lib/design/calendar";
import type { Doc } from "@/lib/design/model";
import { FORMATS, formatById, type FormatId } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { Section } from "./Panels";

const TEXT_FORMATS = FORMATS.filter((f) => f.text);
const SHORT: Partial<Record<FormatId, string>> = { "post-16x9": "Post", square: "Square", story: "Story", "x-banner": "Banner", "link-preview": "Link card" };

/** Reads (once) the lines Studio's Batch handed over, if any. */
export function takeWeekHandoff(): WeekHandoff | null {
  try {
    const raw = sessionStorage.getItem(WEEK_HANDOFF_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(WEEK_HANDOFF_KEY);
    const v = JSON.parse(raw) as WeekHandoff;
    return typeof v.lines === "string" && formatById(v.format)?.text ? { lines: v.lines.slice(0, 4000), format: v.format } : null;
  } catch { return null; }
}

/** The content calendar's planner (update 21): seven days, each with its words and format, laid out in one go. */
export default function WeekPlanner({ doc, kit, format, handoff, onHandoffUsed, onChange, onSelect, onFocus }: {
  doc: Doc; kit: Kit; format: FormatId; handoff: WeekHandoff | null; onHandoffUsed: () => void;
  onChange: (d: Doc) => void; onSelect: (ids: string[]) => void; onFocus: (ids: string[]) => void;
}) {
  const [start, setStart] = useState(() => nextMonday());
  const [days, setDays] = useState<DayPlan[]>(() => linesToWeek(handoff?.lines ?? "", start, handoff?.format ?? format));
  const [lines, setLines] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (handoff) ref.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, [handoff]);

  const moveStart = (s: string) => {
    if (!isDay(s)) return;
    setStart(s);
    setDays((ds) => weekOf(s).map((day, i) => ({ ...ds[i], day })));
  };
  const set = (i: number, patch: Partial<DayPlan>) => setDays((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const filled = days.filter((d) => d.text.trim()).length;

  function layOut() {
    const r = planWeek(doc, kit, days);
    setNotes(r.failed.map((f) => `${dayLabel(f.day)}: ${f.why}.`));
    if (!r.ids.length) return;
    onHandoffUsed();
    onChange(r.doc);
    onSelect(r.ids);
    onFocus(r.ids);
  }

  return (
    <div ref={ref}>
      <Section title="Plan a week" aside={<label className="flex items-center gap-1 text-[11px] text-muted-foreground">From
        <input type="date" value={start} onChange={(e) => moveStart(e.target.value)} className="h-6 rounded bg-white/[0.05] px-1 font-mono text-[11px] ring-1 ring-white/10 outline-none [color-scheme:dark]" /></label>}>
        {handoff && <p className="rounded-md bg-orange-500/10 px-2 py-1.5 text-xs text-orange-100 ring-1 ring-orange-400/20">Your batch from Studio, one line per day. Check the days, then lay out the week.</p>}
        <div className="space-y-1">
          {days.map((d, i) => (
            <div key={i} className="grid grid-cols-[52px_1fr_72px] items-center gap-1">
              <span className={cn("font-mono text-[11px]", d.text.trim() ? "text-foreground" : "text-muted-foreground")}>{dayLabel(d.day).replace(/ \w+$/, "")}</span>
              <input value={d.text} onChange={(e) => set(i, { text: e.target.value })} maxLength={160} placeholder="Nothing this day" aria-label={`Post for ${dayLabel(d.day)}`}
                className="h-7 max-md:h-11 min-w-0 rounded-md bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
              <select value={d.format} onChange={(e) => set(i, { format: e.target.value as FormatId })} aria-label={`Format for ${dayLabel(d.day)}`}
                className="h-7 max-md:h-11 min-w-0 rounded-md bg-white/[0.05] px-1 text-[11px] ring-1 ring-white/10 outline-none">
                {TEXT_FORMATS.map((f) => <option key={f.id} value={f.id}>{SHORT[f.id] ?? f.name}</option>)}
              </select>
            </div>
          ))}
        </div>
        {lines === null ? (
          <button type="button" onClick={() => setLines(days.map((d) => d.text).join("\n").trim())} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <LuListPlus className="size-3" />Paste one post per line
          </button>
        ) : (
          <div className="space-y-1.5">
            <textarea value={lines} onChange={(e) => setLines(e.target.value)} rows={4} placeholder={"Weekend update: v2 is live\nCommunity call this Friday"}
              className="w-full resize-none rounded-md bg-white/[0.05] px-2 py-1.5 font-mono text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
            <div className="flex gap-1.5">
              <button type="button" onClick={() => { setDays(linesToWeek(lines, start, format).map((x, i) => ({ ...x, format: days[i]?.format ?? format }))); setLines(null); }}
                className="h-7 max-md:h-11 flex-1 rounded-md bg-white/[0.06] text-xs ring-1 ring-white/10 hover:bg-white/[0.1]">Fill the days</button>
              <button type="button" onClick={() => setLines(null)} className="h-7 max-md:h-11 rounded-md px-2 text-xs text-muted-foreground hover:text-foreground">Cancel</button>
            </div>
          </div>
        )}
        <button type="button" onClick={layOut} disabled={!filled}
          className="flex h-8 max-md:h-11 w-full items-center justify-center gap-1.5 rounded-md bg-primary text-xs font-semibold text-primary-foreground transition hover:bg-white disabled:opacity-40">
          <LuCalendarDays className="size-3.5" />Lay out the week{filled ? ` (${filled})` : ""}
        </button>
        {notes.map((n) => <p key={n} className="text-xs text-amber-300">{n}</p>)}
        <p className="text-xs text-muted-foreground">Each day becomes a frame tagged with its date, laid out and checked. Frames you make from it in other formats keep the day. Export the week from the Export tab: one folder per day.</p>
      </Section>
    </div>
  );
}
