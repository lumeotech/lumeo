import { formatById, FORMATS, type FormatId } from "../formats.ts";
import type { Kit } from "../kit.ts";
import { MAX_TEXT } from "../parse.ts";
import type { FrameReport } from "./checks.ts";
import { designFile, parseDesign } from "./file.ts";
import type { Doc, FrameNode } from "./model.ts";

/**
 * The person's designs as a list: what a design's card on the dashboard says, the rules that keep two tabs from
 * writing over each other, the links that open or start a design, and a file that holds all of them. Pure, so it is
 * tested; the database is in storage.ts.
 */

/** What the dashboard shows of a design without opening it. */
export type DesignMeta = {
  id: string;
  /** Goes up with every write, so a tab that opened an older copy notices. */
  rev: number;
  name: string;
  savedAt: number;
  frames: number;
  /** The first frame: its size and, when it is one, its Lumeo format. */
  w: number;
  h: number;
  format: FormatId | null;
  /** The frame with the most failing checks. `total` is 0 until the checks have run. */
  passed: number;
  total: number;
  /** The kit the picture and the checks were made with (see lookOf). Another value means: draw it again. */
  look: string;
  thumb: string | null;
  kitId: string | null;
};
export type DesignRecord = { id: string; doc: Doc; kitId: string | null; /** The kit itself, so the design keeps its brand when the library no longer has it. */ kit?: unknown };

/** The frames that count as visuals: top-level and not hidden. */
export const framesOf = (d: Doc): FrameNode[] => d.roots.map((id) => d.nodes[id]).filter((n): n is FrameNode => n?.type === "frame" && !n.hidden);

/** A design's card, without its picture. Checks run on every frame and the worst one is the design's mark. */
export function describeDesign(d: Doc, check?: (frame: string) => FrameReport | undefined): Pick<DesignMeta, "name" | "frames" | "w" | "h" | "format" | "passed" | "total"> {
  const frames = framesOf(d), first = frames[0];
  const reports = check ? frames.map((f) => check(f.id)).filter((r): r is FrameReport => !!r) : [];
  const worst = reports.reduce<FrameReport | null>((a, r) => (!a || r.checks.length - r.passed > a.checks.length - a.passed ? r : a), null);
  return { name: d.name, frames: frames.length, w: Math.round(first?.w ?? 0), h: Math.round(first?.h ?? 0), format: first?.format ?? null, passed: worst?.passed ?? 0, total: worst?.checks.length ?? 0 };
}

/** Names the look of a kit: the same words for the same logo, colors, type and rules. Raise the number when drawing or checks change. */
export function lookOf(kit: Kit): string {
  const s = JSON.stringify([kit.colors, kit.type, kit.logo, kit.rules]);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0;
  return `1.${(h >>> 0).toString(36)}`;
}

/** May a tab that last saw `seen` write over what is stored now? 0 means the tab has never stored this design. */
export function writeVerdict(stored: number | undefined, seen: number): "ok" | "changed" | "gone" {
  if (stored === undefined) return seen === 0 ? "ok" : "gone";
  return stored === seen ? "ok" : "changed";
}

/** What was copied from the single design the editor kept before: which design it became, its revision then, and when it was saved. */
export type OldCopy = { id: string; rev: number; at: number };
/**
 * The design kept before there were many: copy it in as a new design, refresh the copy (a tab still running the older
 * version saved again and nobody touched the copy), or leave it. Never writes over work done since.
 */
export function oldDesignStep(old: { savedAt: number } | null, copied: OldCopy | null, now: { rev: number } | undefined): "new" | "refresh" | "skip" {
  if (!old || (copied && old.savedAt <= copied.at)) return "skip";
  return copied && now?.rev === copied.rev ? "refresh" : "new";
}

// ---- links ------------------------------------------------------------------------------------------------------------

export const designHref = (id: string) => `/design?d=${encodeURIComponent(id)}`;

/** The background a new design starts with, so the dashboard's preview and the design look the same. */
export const START_SEED = 7;
export type Start = { sentence: string | null; format: FormatId; variant: string | null; kitId: string | null };
/** The link that starts a new design. The words are in the fragment, so they never reach a server. */
export function startHref(s: { sentence?: string; format: FormatId; variant?: string; kitId?: string | null }): string {
  const p = new URLSearchParams({ f: s.format });
  if (s.sentence) p.set("t", s.sentence);
  if (s.variant) p.set("v", s.variant);
  if (s.kitId) p.set("k", s.kitId);
  return `/design#start&${p}`;
}
export function readStart(hash: string): Start | null {
  if (!hash.startsWith("#start&")) return null;
  const p = new URLSearchParams(hash.slice(7)), format = formatById(p.get("f") ?? "");
  if (!format || !FORMATS.some((f) => f.id === format.id && f.text)) return null;
  const word = (k: string) => { const v = p.get(k); return v && /^[\w-]{1,60}$/.test(v) ? v : null; };
  return { sentence: p.get("t")?.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT) || null, format: format.id, variant: word("v"), kitId: word("k") };
}

/** A design's name from the words it starts with: the headline, kept short. */
export const nameFrom = (sentence: string) => sentence.split(/:\s|\.\s/)[0].trim().slice(0, 48) || "Untitled design";

// ---- one file with every design ---------------------------------------------------------------------------------------

export const LIBRARY_VERSION = 1;
export const designsFile = (all: { doc: Doc; kit?: unknown }[]) => JSON.stringify({ lumeoDesigns: LIBRARY_VERSION, designs: all.map((d) => JSON.parse(designFile(d.doc, d.kit)) as unknown) });

/** The designs in a file: one .lumeo design, or every design of a saved library. Each is checked like any opened file. */
export function parseDesigns(text: string): { doc: Doc; kit: unknown }[] {
  let raw: { lumeoDesigns?: unknown; designs?: unknown };
  try { raw = JSON.parse(text); } catch { return []; }
  const list = raw && raw.lumeoDesigns === LIBRARY_VERSION && Array.isArray(raw.designs) ? raw.designs.slice(0, 1000).map((d) => JSON.stringify(d)) : [text];
  return list.map(parseDesign).filter((d): d is NonNullable<typeof d> => !!d);
}
