"use client";

import { memo, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { LuChevronDown, LuChevronUp, LuFileArchive, LuLoaderCircle, LuPencil, LuRefreshCw, LuShieldAlert, LuShieldCheck, LuWandSparkles } from "react-icons/lu";
import { dayLabel, weekCsv, weekFiles, weekTexts, type WeekDay } from "@/lib/design/calendar";
import { autoFixFrame, checkAll, checkFrame } from "@/lib/design/checks";
import { flattenFrame, kitPalette } from "@/lib/design/flatten";
import type { Doc, FrameNode } from "@/lib/design/model";
import { ANGLES } from "@/lib/design/week-brief";
import type { Kit } from "@/lib/kit";
import { langName, isLang } from "@/lib/translate";
import { cn } from "@/lib/utils";
import { saveBlob, slug, zipBlobs } from "../export";
import LayoutSvg from "../LayoutSvg";
import { layoutToBlob } from "../render";

/**
 * The week planner's review: the week as a strip of seven cards along the bottom of the editor, each with its day, its
 * visual as it exports, its post and alt text and the six checks. The canvas stays usable above it: Edit in canvas
 * selects that day's frame there and folds the strip down.
 */

const Thumb = memo(function Thumb({ doc, kit, id }: { doc: Doc; kit: Kit; id: string }) {
  const layout = useMemo(() => flattenFrame(doc, kit, id).layout, [doc, kit, id]);
  const bg = useMemo(() => ({ imageUrl: null, palette: kitPalette(kit), seed: 1 }), [kit]);
  return <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={bg} label="" />;
});

const btn = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors disabled:opacity-40 max-md:min-h-11 focus-visible:outline-2 focus-visible:outline-orange-400 [&>svg]:size-4";
const quiet = cn(btn, "bg-white/[0.07] hover:bg-white/[0.12]");

export default function WeekReview({ doc, kit, days, start, busyDay, ai, onChange, onEdit, onRedo, onClose }: {
  doc: Doc; kit: Kit; days: WeekDay[]; start: string; busyDay: string | null; ai: boolean;
  onChange: (d: Doc, group?: string, name?: string) => void; onEdit: (id: string) => void; onRedo: (day: WeekDay, angle: number) => void; onClose: () => void;
}) {
  const [open, setOpen] = useState(true);
  const [lang, setLang] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reports = useMemo(() => Object.fromEntries(days.map((d) => [d.frame, checkFrame(doc, kit, d.frame)])), [doc, kit, days]);
  const failing = days.filter((d) => !reports[d.frame].pass);

  const fixAll = () => onChange(failing.reduce((acc, d) => autoFixFrame(acc, kit, d.frame), doc), undefined, "Fix the week");
  const setPost = (d: WeekDay, i: number, text: string) => {
    const f = doc.nodes[d.frame] as FrameNode;
    onChange({ ...doc, nodes: { ...doc.nodes, [d.frame]: { ...f, posts: d.posts.map((p, j) => (j === i ? { ...p, text } : p)) } } }, `post-${d.frame}-${i}`, "Edit post text");
  };
  async function download() {
    setBusy(true); setError(null);
    try {
      const all = checkAll(doc, kit), { files } = weekFiles(doc, all), bg = { imageUrl: null, palette: kitPalette(kit), seed: 1 };
      const out: { name: string; blob: Blob }[] = [];
      for (const f of files) out.push({ name: f.path, blob: await layoutToBlob(flattenFrame(doc, kit, f.frame).layout, kit.logo.src, bg) });
      for (const t of weekTexts(doc, files)) out.push({ name: t.path, blob: new Blob([t.text], { type: "text/plain" }) });
      out.push({ name: "week.csv", blob: new Blob([weekCsv(doc, files)], { type: "text/csv" }) });
      saveBlob(await zipBlobs(out), `${slug(doc.name)}-week-${start}.zip`);
    } catch (e) { setError((e as Error).message || "The export failed."); } finally { setBusy(false); }
  }

  return createPortal(
    <section aria-label="Your week" className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.09] bg-card/95 shadow-[0_-12px_40px_rgba(0,0,0,0.45)] backdrop-blur-md">
      <header className="flex flex-wrap items-center gap-2 px-4 py-2.5">
        <h2 className="font-heading text-base font-bold tracking-tight">Your week</h2>
        <span className={cn("font-mono text-xs", failing.length ? "text-amber-300" : "text-emerald-300")}>{days.length - failing.length}/{days.length} days pass every check</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {failing.length > 0 && <button type="button" onClick={fixAll} className={cn(btn, "bg-amber-400/15 text-amber-100 hover:bg-amber-400/25")}><LuWandSparkles aria-hidden="true" />Fix {failing.length === 1 ? "the failing day" : `all ${failing.length}`}</button>}
          <button type="button" onClick={() => void download()} disabled={busy || failing.length === days.length} className={cn(btn, "bg-primary font-semibold text-primary-foreground hover:bg-white")}>
            {busy ? <LuLoaderCircle aria-hidden="true" className="animate-spin" /> : <LuFileArchive aria-hidden="true" />}Download the week
          </button>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Fold the week down" : "Show the week"} className={cn(quiet, "px-2")}>{open ? <LuChevronDown aria-hidden="true" /> : <LuChevronUp aria-hidden="true" />}</button>
          <button type="button" onClick={onClose} className={quiet}>Done</button>
        </div>
      </header>
      {error && <p role="alert" className="px-4 pb-2 text-[13px] text-rose-300">{error}</p>}
      {open && (
        <ol className="flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 [scrollbar-width:thin]">
          {days.map((d) => {
            const r = reports[d.frame], angle = Math.max(0, Math.round((Date.parse(d.day) - Date.parse(start)) / 864e5)) % ANGLES.length;
            const i = Math.min(lang[d.day] ?? 0, Math.max(0, d.posts.length - 1)), post = d.posts[i];
            const bad = r.checks.filter((c) => !c.pass);
            return (
              <li key={d.day} className="grid w-[272px] shrink-0 snap-start content-start gap-2 max-md:w-[78vw]">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[13px] font-semibold">{dayLabel(d.day)}</span>
                  <span className="truncate text-xs text-muted-foreground">{ANGLES[angle].name}</span>
                </div>
                <button type="button" onClick={() => { setOpen(false); onEdit(d.frame); }} aria-label={`Edit ${dayLabel(d.day)} in the canvas`}
                  className="block overflow-hidden rounded-lg ring-1 ring-white/10 transition hover:ring-white/30 focus-visible:outline-2 focus-visible:outline-orange-400">
                  <Thumb doc={doc} kit={kit} id={d.frame} />
                </button>
                <p title={bad.map((c) => `${c.name}: ${c.detail}`).join("\n")} className={cn("flex items-center gap-1.5 text-xs", r.pass ? "text-emerald-300" : "text-amber-300")}>
                  {r.pass ? <LuShieldCheck aria-hidden="true" className="size-3.5" /> : <LuShieldAlert aria-hidden="true" className="size-3.5" />}
                  {r.passed}/{r.checks.length} checks{bad.length ? `: ${bad.map((c) => c.name.toLowerCase()).join(", ")}` : ""}
                </p>
                {d.posts.length > 1 && (
                  <div role="tablist" aria-label="Post language" className="flex gap-1">
                    {d.posts.map((p, j) => (
                      <button key={p.lang} type="button" role="tab" aria-selected={j === i} onClick={() => setLang({ ...lang, [d.day]: j })}
                        className={cn("min-h-7 rounded-md px-2 font-mono text-[11px] uppercase", j === i ? "bg-white/[0.12] text-foreground" : "text-muted-foreground hover:text-foreground")}>{p.lang}</button>
                    ))}
                  </div>
                )}
                {post ? (
                  <label className="grid gap-1">
                    <span className="sr-only">Post text for {dayLabel(d.day)}{isLang(post.lang) ? ` in ${langName(post.lang)}` : ""}</span>
                    <textarea value={post.text} onChange={(e) => setPost(d, i, e.target.value)} rows={5} maxLength={280}
                      className="w-full resize-none rounded-lg bg-white/[0.06] px-2.5 py-2 text-[13px] leading-snug outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70" />
                    <span className={cn("text-right font-mono text-[11px]", post.text.length > 240 ? "text-amber-300" : "text-muted-foreground")}>{post.text.length}/240</span>
                  </label>
                ) : <p className="text-[13px] text-muted-foreground">No post text for this day yet.</p>}
                {d.alt && (
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer hover:text-foreground">Alt text</summary>
                    <p className="mt-1 leading-snug text-foreground/80">{d.alt}</p>
                  </details>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => { setOpen(false); onEdit(d.frame); }} className={quiet}><LuPencil aria-hidden="true" />Edit</button>
                  <button type="button" onClick={() => onRedo(d, angle)} disabled={!ai || !!busyDay} title={ai ? undefined : "Writing a day again needs the AI"} className={quiet}>
                    {busyDay === d.day ? <LuLoaderCircle aria-hidden="true" className="animate-spin" /> : <LuRefreshCw aria-hidden="true" />}Write again
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>,
    document.body,
  );
}
