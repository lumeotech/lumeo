import { plainAlt } from "../caption.ts";
import { formatById, type FormatId } from "../formats.ts";
import type { Kit } from "../kit.ts";
import type { Variant } from "../layout.ts";
import { rank } from "../ranker.ts";
import { POST_TEMPLATES } from "../templates.ts";
import { nextSpot, planFrame } from "./adapt.ts";
import type { FrameReport } from "./checks.ts";
import { frameWordsOf } from "./languages.ts";
import { descendants, type Doc, type FrameNode, type TextNode } from "./model.ts";
import { deleteNodes } from "./ops.ts";
import { ANGLES, type DayDraft } from "./week-brief.ts";
import { layoutOf, layoutsFor } from "./write.ts";

/**
 * The content calendar (update 21): a week planned in /design, one frame per day. A frame belongs to a day through
 * its `day` field (YYYY-MM-DD), so it survives saving, opening and "Every format" (a copy keeps its day), and the
 * week exports as one ZIP with a folder per day. Dates are plain calendar days, counted in UTC so no time zone can
 * move a post to the day before.
 */

export const WEEK_DAYS = 7;
export type DayPlan = { day: string; text: string; format: FormatId };

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
export const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && utc(s).toISOString().slice(0, 10) === s;

export function addDays(day: string, n: number): string {
  const t = utc(day);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** The next Monday on the person's own calendar (today when today is a Monday). */
export function nextMonday(now = new Date()): string {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return addDays(today, (8 - utc(today).getUTCDay()) % 7);
}

export const weekOf = (start: string) => Array.from({ length: WEEK_DAYS }, (_, i) => addDays(start, i));
export const weekday = (day: string) => WEEKDAYS[utc(day).getUTCDay()];
/** "Mon 14 Dec" */
export const dayLabel = (day: string) => { const t = utc(day); return `${weekday(day)} ${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`; };

/** Lines of text (Studio's Batch input) as a week: one line per day from `start`, at most seven. */
export function linesToWeek(text: string, start: string, format: FormatId): DayPlan[] {
  const lines = text.split(/\r?\n/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, WEEK_DAYS);
  return weekOf(start).map((day, i) => ({ day, text: lines[i] ?? "", format }));
}

/**
 * One frame per planned day with text, laid out by the layout engine, in a row to the right of the canvas. Days
 * without text are skipped; a day whose words cannot be laid out in its format comes back in `failed`.
 */
export function planWeek(d: Doc, kit: Kit, plans: DayPlan[], opts: { seed?: number } = {}): { doc: Doc; ids: string[]; failed: { day: string; why: string }[] } {
  let out = d;
  const ids: string[] = [];
  const failed: { day: string; why: string }[] = [];
  const start = nextSpot(d);
  let x = start.x;
  for (const [i, p] of plans.entries()) {
    if (!p.text.trim()) continue;
    const fm = formatById(p.format);
    if (!fm || !fm.text) { failed.push({ day: p.day, why: "this format has no room for text" }); continue; }
    const r = planFrame(out, kit, p.text, p.format, { seed: opts.seed === undefined ? undefined : opts.seed + i, at: { x, y: start.y }, name: `${dayLabel(p.day)} · ${fm.name}` });
    if (!r) { failed.push({ day: p.day, why: "the words do not fit this format (at most 160 characters)" }); continue; }
    const f = r.doc.nodes[r.id] as FrameNode;
    out = { ...r.doc, nodes: { ...r.doc.nodes, [r.id]: { ...f, day: p.day } } };
    ids.push(r.id);
    x += fm.width + 160;
  }
  return { doc: out, ids, failed };
}

/** The planned days on the canvas, in date order, each with its top-level frames in canvas order. */
export function weekFrames(d: Doc): { day: string; ids: string[] }[] {
  const by = new Map<string, string[]>();
  for (const id of d.roots) {
    const n = d.nodes[id];
    if (n?.type !== "frame" || !n.day) continue;
    by.set(n.day, [...(by.get(n.day) ?? []), id]);
  }
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, ids]) => ({ day, ids }));
}

const fileSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "frame";

/** A frame's words, largest type first (headline, then supporting line). */
export function frameWords(d: Doc, frameId: string): string[] {
  return descendants(d, frameId).map((id) => d.nodes[id]).filter((n): n is TextNode => n.type === "text" && !n.hidden && !!n.text.trim())
    .sort((a, b) => b.size - a.size).map((t) => t.text.replace(/\s+/g, " ").trim());
}

/**
 * The week's files: one folder per day ("2026-12-14-mon/01-post-image.png"), passing frames only. Frames that do not
 * pass every check are left out and listed, like the "All frames" ZIP.
 */
export function weekFiles(d: Doc, reports: Record<string, FrameReport>): { files: { path: string; frame: string; day: string }[]; left: string[] } {
  const files: { path: string; frame: string; day: string }[] = [];
  const left: string[] = [];
  for (const { day, ids } of weekFrames(d)) {
    const folder = `${day}-${weekday(day).toLowerCase()}`;
    let n = 0;
    for (const id of ids) {
      if (!reports[id]?.pass) { left.push(id); continue; }
      const f = d.nodes[id] as FrameNode;
      const name = f.name.startsWith(dayLabel(day)) ? f.name.slice(dayLabel(day).length).replace(/^\s*·\s*/, "") : f.name;
      files.push({ path: `${folder}/${String(++n).padStart(2, "0")}-${fileSlug(name || (f.format ? formatById(f.format)!.name : "frame"))}.png`, frame: id, day });
    }
  }
  return { files, left };
}

// A cell a spreadsheet would run as a formula (=, +, -, @ first) is kept as text.
const csvCell = (raw: string) => { const s = /^[=+\-@]/.test(raw) ? `'${raw}` : raw; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/**
 * week.csv beside the folders: what goes out on which day, so the week can be scheduled from one sheet. A frame's post
 * (main language), any other languages (post_es, ...), its alt text, and `video`, empty until a day has a video.
 */
export function weekCsv(d: Doc, files: { path: string; frame: string; day: string }[]): string {
  const frames = files.map((f) => d.nodes[f.frame] as FrameNode);
  const extra = [...new Set(frames.flatMap((n) => (n.posts ?? []).slice(1).map((p) => p.lang)))];
  const rows = [["date", "weekday", "file", "format", "words", "post", ...extra.map((l) => `post_${l}`), "alt", "video"]];
  for (const [i, f] of files.entries()) {
    const n = frames[i], posts = n.posts ?? [];
    rows.push([f.day, weekday(f.day), f.path, n.format ? formatById(n.format)!.name : `${Math.round(n.w)} × ${Math.round(n.h)}`, frameWords(d, f.frame).join(" / "),
      posts[0]?.text ?? "", ...extra.map((l) => posts.slice(1).find((p) => p.lang === l)?.text ?? ""), n.alt ?? "", ""]);
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

export { WEEK_HANDOFF_KEY, type WeekHandoff } from "./week-handoff.ts";

// ---- a week from one brief (week-brief.ts writes the words; these lay them out and export them) ----

/** The variety rule: the wanted layout when it passes and is not a neighbour's, else the best passing one that is not. */
export function pickVariant(want: Variant, passing: Variant[], avoid: (Variant | null)[]): Variant | null {
  const ok = (v: Variant) => !avoid.includes(v);
  return passing.includes(want) && ok(want) ? want : passing.find(ok) ?? passing[0] ?? null;
}

/** A frame's layout, when it is still one of the engine's (null once someone moved things in it). */
export function variantOf(d: Doc, kit: Kit, id: string): Variant | null {
  const f = d.nodes[id];
  return f?.type === "frame" && f.format && f.sentence ? layoutOf(d, kit, id, layoutsFor(kit, f.format, f.sentence, f.seed)) : null;
}

/** One day's frame at `at`: its angle's template layout (or the best other one, per the variety rule), its post and alt text. */
function dayFrame(d: Doc, kit: Kit, draft: DayDraft, format: FormatId, day: string, o: { at: { x: number; y: number }; avoid: (Variant | null)[]; seed: number; brand: string | null }) {
  const t = POST_TEMPLATES.find((x) => x.id === ANGLES[draft.angle].template)!;
  const v = pickVariant(t.variant, rank(layoutsFor(kit, format, draft.sentence, o.seed)).map((l) => l.variant), o.avoid);
  const r = v && planFrame(d, kit, draft.sentence, format, { variant: v, strict: true, seed: o.seed, scene: t.style, at: o.at, name: `${dayLabel(day)} · ${ANGLES[draft.angle].name}` });
  if (!r) return null;
  const w = frameWordsOf(r.doc, r.id);
  const alt = w ? plainAlt(w.headline, w.support, { brand: o.brand, format: formatById(format)!.name }) : undefined;
  const f = r.doc.nodes[r.id] as FrameNode;
  return { doc: { ...r.doc, nodes: { ...r.doc.nodes, [r.id]: { ...f, day, posts: draft.posts, alt } } }, id: r.id, variant: v };
}

/** A week of drafts as frames in a row after what is on the canvas, no two days in a row in the same layout. */
export function buildWeek(d: Doc, kit: Kit, days: { day: string; draft: DayDraft }[], format: FormatId, o: { seed?: number; brand?: string | null } = {}) {
  let out = d, prev: Variant | null = null;
  const ids: string[] = [], variants: Variant[] = [], failed: string[] = [];
  const start = nextSpot(d), seed = o.seed ?? 1 + Math.floor(Math.random() * 9000);
  let x = start.x;
  for (const [i, { day, draft }] of days.entries()) {
    const r = dayFrame(out, kit, draft, format, day, { at: { x, y: start.y }, avoid: [prev], seed: seed + i, brand: o.brand ?? null });
    if (!r) { failed.push(day); continue; }
    out = r.doc; prev = r.variant;
    ids.push(r.id); variants.push(r.variant);
    x += formatById(format)!.width + 160;
  }
  return { doc: out, ids, variants, failed };
}

/** One day written again, in its frame's place: the others stay as they are, and its layout is not a neighbour's. */
export function redoDay(d: Doc, kit: Kit, frameId: string, draft: DayDraft, brand: string | null = null): { doc: Doc; id: string } | null {
  const f = d.nodes[frameId];
  if (f?.type !== "frame" || !f.day || !f.format) return null;
  const week = weekFrames(d), i = week.findIndex((w) => w.day === f.day);
  const avoid = [week[i - 1], week[i + 1]].map((w) => (w ? variantOf(d, kit, w.ids[0]) : null));
  const r = dayFrame(deleteNodes(d, kit, [frameId]), kit, draft, f.format, f.day, { at: { x: f.x, y: f.y }, avoid, seed: f.seed + 1, brand });
  return r && { doc: r.doc, id: r.id };
}

/**
 * Each planned day as the week planner reviews it: its first frame, the post in each language and the alt text.
 * `video` is null for now: the hook where a video per day goes once the canvas makes one.
 */
export type WeekDay = { day: string; frame: string; posts: { lang: string; text: string }[]; alt: string | null; video: null };
export const weekDays = (d: Doc): WeekDay[] => weekFrames(d).map(({ day, ids }) => {
  const f = d.nodes[ids.find((id) => (d.nodes[id] as FrameNode).posts?.length) ?? ids[0]] as FrameNode;
  return { day, frame: f.id, posts: f.posts ?? [], alt: f.alt ?? null, video: null };
});

/** The text files beside each day's PNGs: post.txt (the main language), post-<lang>.txt for the others, alt.txt. */
export function weekTexts(d: Doc, files: { path: string; frame: string; day: string }[]): { path: string; text: string }[] {
  const out: { path: string; text: string }[] = [];
  for (const day of [...new Set(files.map((f) => f.day))]) {
    const mine = files.filter((f) => f.day === day), f = mine.map((x) => d.nodes[x.frame] as FrameNode).find((n) => n.posts?.length);
    if (!f) continue;
    const folder = mine[0].path.split("/")[0];
    f.posts!.forEach((p, i) => out.push({ path: `${folder}/${i ? `post-${p.lang}` : "post"}.txt`, text: `${p.text}\n` }));
    if (f.alt) out.push({ path: `${folder}/alt.txt`, text: `${f.alt}\n` });
  }
  return out;
}
