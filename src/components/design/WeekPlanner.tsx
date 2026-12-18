"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCalendarDays, LuListPlus, LuLoaderCircle, LuSparkles } from "react-icons/lu";
import { aiPost, aiReady } from "@/lib/byok";
import { buildWeek, dayLabel, isDay, linesToWeek, nextMonday, planWeek, redoDay, WEEK_HANDOFF_KEY, weekDays, weekOf, type DayPlan, type WeekDay, type WeekHandoff } from "@/lib/design/calendar";
import type { Doc } from "@/lib/design/model";
import { ANGLES, BRIEF_MAX, plainDay, WEEK_LANGS_MAX, type DayDraft } from "@/lib/design/week-brief";
import { LANGS, type LangId } from "@/lib/translate";
import { FORMATS, formatById, type FormatId } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import { deleteNodes } from "@/lib/design/ops";
import { cn } from "@/lib/utils";
import { Section } from "./Panels";
import WeekReview from "./WeekReview";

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
  onChange: (d: Doc, group?: string, name?: string) => void; onSelect: (ids: string[]) => void; onFocus: (ids: string[]) => void;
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
      {!handoff && <BriefWeek doc={doc} kit={kit} format={format} start={start} onStart={moveStart} onChange={onChange} onSelect={onSelect} onFocus={onFocus} />}
      <Section title={handoff ? "Plan a week" : "Or write each day"} aside={<label className="flex items-center gap-1 text-[11px] text-muted-foreground">From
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

const box = "w-full rounded-lg bg-white/[0.06] px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-orange-400/70";
const hint = "text-[13px] leading-snug text-muted-foreground";

/**
 * A week from one brief: what ships this week and a few facts in, seven days out (visual, post text in each language
 * picked, alt text), written by the AI where it can and from the brief's own lines where it cannot. Then the week opens
 * as a strip of cards to review, fix, write a day again and download.
 */
function BriefWeek({ doc, kit, format, start, onStart, onChange, onSelect, onFocus }: {
  doc: Doc; kit: Kit; format: FormatId; start: string; onStart: (s: string) => void;
  onChange: (d: Doc, group?: string, name?: string) => void; onSelect: (ids: string[]) => void; onFocus: (ids: string[]) => void;
}) {
  const [brief, setBrief] = useState("");
  const [fmt, setFmt] = useState<FormatId>(format);
  const [langs, setLangs] = useState<LangId[]>(["en"]);
  const [tags, setTags] = useState(false);
  const [ai, setAi] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyDay, setBusyDay] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const live = useRef(doc);
  live.current = doc;
  useEffect(() => { void aiReady().then(setAi); }, []);
  const week = useMemo(() => weekOf(start), [start]);
  const days = useMemo(() => weekDays(doc).filter((d) => week.includes(d.day) && d.posts.length), [doc, week]);
  const maxChars = formatById(fmt)!.maxChars, brand = kit.name === "Lumeo sample" ? null : kit.name;
  const ready = brief.trim().length >= 8;

  /** The days asked for: the AI's where it can write them, else the brief's own lines. Says why when it fell back. */
  async function write(angles: number[], keep: string[]): Promise<{ days: DayDraft[]; why: string | null }> {
    const english = langs.some((l) => l !== "en") ? " Without the AI, posts are in English only." : "";
    const plain = (why: string) => ({ days: angles.map((a) => plainDay(brief, a, maxChars)), why: why + english });
    if (!ai) return plain("The AI is off here, so the week is written from your own lines.");
    try {
      // shortcut: one call writes the whole week; with three languages it can pass the AI's 25 s timeout and fall back to plain. Split it in two if that shows up.
      const r = await aiPost("brief", { kind: "week", brief, angles, langs, maxChars, tags, keep, brand: brand ?? undefined });
      const j = (await r.json()) as { days?: DayDraft[]; dropped?: number; error?: string };
      if (!r.ok || !Array.isArray(j.days) || j.days.length !== angles.length) return plain(`${j.error ?? "The AI did not answer."} The week is written from your own lines instead.`);
      const n = j.dropped ?? 0;
      return { days: j.days, why: n ? `${n === 1 ? "One day" : `${n} days`} the AI wrote broke a rule (a changed number, a repeated opener or the length), so ${n === 1 ? "it is" : "they are"} written from your own lines.` : null };
    } catch { return plain("The AI could not be reached, so the week is written from your own lines."); }
  }

  async function make() {
    setBusy(true); setNote(null);
    const r = await write(ANGLES.map((_, i) => i), []);
    // Making the week again replaces the frames an earlier brief made for these days; Undo brings them back.
    const d = live.current, old = weekDays(d).filter((x) => week.includes(x.day) && x.posts.length).map((x) => x.frame);
    const b = buildWeek(old.length ? deleteNodes(d, kit, old) : d, kit, week.map((day, i) => ({ day, draft: r.days[i] })), fmt, { brand });
    const failed = b.failed.length ? ` ${b.failed.map(dayLabel).join(", ")} did not fit this format; try a shorter line in the brief.` : "";
    setNote((r.why ?? "") + failed || null);
    if (b.ids.length) { onChange(b.doc, undefined, "Plan the week"); onSelect(b.ids); onFocus(b.ids); setReview(true); }
    setBusy(false);
  }

  async function redo(day: WeekDay, angle: number) {
    setBusyDay(day.day); setNote(null);
    const r = await write([angle], days.filter((x) => x.day !== day.day).map((x) => x.posts[0].text));
    const out = redoDay(live.current, kit, day.frame, r.days[0], brand);
    if (out) { onChange(out.doc, undefined, `Write ${dayLabel(day.day)} again`); onSelect([out.id]); }
    setNote(out ? r.why : `${dayLabel(day.day)} could not be written again in this format.`);
    setBusyDay(null);
  }

  const toggle = (l: LangId) => setLangs((ls) => (ls.includes(l) ? (ls.length > 1 ? ls.filter((x) => x !== l) : ls) : ls.length < WEEK_LANGS_MAX ? [...ls, l] : ls));
  return (
    <Section title="A week from one brief" aside={<label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">From
      <input type="date" value={start} onChange={(e) => onStart(e.target.value)} className="h-7 rounded-md bg-white/[0.06] px-1.5 font-mono text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70 [color-scheme:dark]" /></label>}>
      <div>
        <label htmlFor="wk-brief" className="text-[13px] font-semibold">What ships this week?</label>
        <textarea id="wk-brief" rows={5} maxLength={BRIEF_MAX} value={brief} onChange={(e) => setBrief(e.target.value)} aria-describedby="wk-brief-hint"
          placeholder={"Orbit v2 is live\nSwaps settle in 1.2 seconds\n4,812 wallets joined the beta\nFees drop to 0.05%"} className={cn(box, "mt-2 resize-y leading-relaxed")} />
        <p id="wk-brief-hint" className={cn(hint, "mt-1.5")}>First line: what ships. Then a few facts, one per line. Numbers stay exactly as you type them.</p>
      </div>
      <label className="flex items-center gap-2 text-[13px] text-muted-foreground"><span className="shrink-0">Format</span>
        <select value={fmt} onChange={(e) => setFmt(e.target.value as FormatId)} className="h-8 min-w-0 flex-1 rounded-lg bg-white/[0.06] px-2 text-[13px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70">
          {TEXT_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.name} · {f.width} × {f.height}</option>)}
        </select>
      </label>
      <fieldset className="space-y-1.5">
        <legend className="text-[13px] text-muted-foreground">Post languages, up to {WEEK_LANGS_MAX} <span className="text-foreground/70">· first is the main one</span></legend>
        <div className="flex flex-wrap gap-1">
          {LANGS.map((l) => {
            const at = langs.indexOf(l.id);
            return (
              <button key={l.id} type="button" aria-pressed={at >= 0} title={l.name} aria-label={l.name} onClick={() => toggle(l.id)}
                className={cn("min-h-8 min-w-9 rounded-md px-1.5 font-mono text-[11px] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-orange-400 max-md:min-h-11",
                  at === 0 ? "bg-orange-400 text-black" : at > 0 ? "bg-white/[0.16] text-foreground" : "bg-white/[0.05] text-muted-foreground hover:text-foreground")}>{l.id}</button>
            );
          })}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <input type="checkbox" checked={tags} onChange={(e) => setTags(e.target.checked)} className="size-4 accent-orange-400" />Allow an emoji and a hashtag per post
      </label>
      <button type="button" onClick={() => void make()} disabled={!ready || busy}
        className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-[13px] font-semibold text-primary-foreground transition-colors hover:bg-white disabled:opacity-40 max-md:min-h-11 [&>svg]:size-4">
        {busy ? <LuLoaderCircle aria-hidden="true" className="animate-spin" /> : ai ? <LuSparkles aria-hidden="true" /> : <LuCalendarDays aria-hidden="true" />}{days.length ? "Make the week again" : "Make the week"}
      </button>
      {days.length > 0 && !review && <button type="button" onClick={() => setReview(true)} className="flex min-h-9 w-full items-center justify-center rounded-lg bg-white/[0.07] text-[13px] font-medium hover:bg-white/[0.12] max-md:min-h-11">Review the week ({days.length})</button>}
      {note && <p role="status" className="text-[13px] leading-snug text-amber-300">{note}</p>}
      <p className={hint}>Seven days, each in its own layout with a post and alt text.{ai ? " One AI call writes the week; a day that changes a number is written from your lines instead." : ""}</p>
      {review && days.length > 0 && <WeekReview doc={doc} kit={kit} days={days} start={start} busyDay={busyDay} ai={!!ai && ready} onChange={onChange}
        onEdit={(id) => { onSelect([id]); onFocus([id]); }} onRedo={(d, a) => void redo(d, a)} onClose={() => setReview(false)} />}
    </Section>
  );
}
