import { formatById, type FormatId } from "../formats.ts";
import type { Kit } from "../kit.ts";
import { nextSpot, planFrame } from "./adapt.ts";
import type { FrameReport } from "./checks.ts";
import { descendants, type Doc, type FrameNode, type TextNode } from "./model.ts";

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

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** week.csv beside the folders: what goes out on which day, so the week can be scheduled from one sheet. */
export function weekCsv(d: Doc, files: { path: string; frame: string; day: string }[]): string {
  const rows = [["date", "weekday", "file", "format", "words"]];
  for (const f of files) {
    const n = d.nodes[f.frame] as FrameNode;
    rows.push([f.day, weekday(f.day), f.path, n.format ? formatById(n.format)!.name : `${Math.round(n.w)} × ${Math.round(n.h)}`, frameWords(d, f.frame).join(" / ")]);
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

export { WEEK_HANDOFF_KEY, type WeekHandoff } from "./week-handoff.ts";
