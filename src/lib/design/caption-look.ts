import { contrast } from "../color.ts";
import type { Kit } from "../kit.ts";
import { measure, type Layout, type Rect } from "../layout.ts";
import { isRtl } from "../scripts.ts";
import { CAPTION_PLACES, captionTrack, captionsOf, endsClause, endsSentence, lineKey, sceneText, spread, wordsOf, type CaptionPlace, type CaptionStyle, type Captions, type Word } from "./captions.ts";
import { worstContrastUnder, type DesignCheck, type FrameReport } from "./checks.ts";
import { flattenFrame, inflate } from "./flatten.ts";
import { overlaps, paintHex, safeOf, type Doc, type FrameNode, type Paint } from "./model.ts";
import { timeline } from "./timeline.ts";

/**
 * How a scene's caption is set: the words in short groups, in the kit's display face, inside the frame's safe area
 * and clear of its words, logo and proof QR; the kit colors that read over what is really under them; and the check
 * that says so. Pure: the canvas drawing is in components/design/caption-draw.ts.
 */

const ROW = 1.16; // a row's height, in type sizes
const PAD = 0.34; // around the words: the panel's edge, in type sizes
const PANEL = 0.92; // the panel's opacity, as Auto-fix's scrim under a text
export const CAPTION_WEIGHT = 800;

/**
 * The room captions may use: the safe area. On a tall frame (9:16) also clear of what the apps draw over a video: the
 * caption and buttons over the bottom quarter, and the icons down the right edge (kept clear on both sides).
 */
export function captionZone(f: FrameNode): Rect {
  const s = safeOf(f);
  if (f.h / f.w < 1.5) return s;
  const x = Math.max(s.x, f.w * 0.12), y = Math.max(s.y, f.h * 0.14);
  return { x, y, w: f.w - 2 * x, h: Math.min(s.y + s.h, f.h * 0.75) - y };
}

export type Chunk = { words: Word[]; rows: Word[][]; from: number; to: number; w: number };

const say = (ws: Word[]) => ws.reduce((t, w) => t + (t && !w.glue ? " " : "") + w.text, "");

/** The words in one row, or in the two rows that are closest in width; null when they do not fit `max` (in ems). */
function rowsFor(ws: Word[], max: number, rows: number, em: (w: Word[]) => number): Word[][] | null {
  if (ws.length === 1 || em(ws) <= max) return [ws];
  if (rows < 2) return null;
  let best: Word[][] | null = null, width = Infinity;
  for (let k = 1; k < ws.length; k++) {
    const pair = [ws.slice(0, k), ws.slice(k)], w = Math.max(...pair.map(em));
    if (w < width) { width = w; best = pair; }
  }
  return width <= max ? best : null;
}

/**
 * The words in the groups shown at once: one or two for Pop, as much as fits in one row (two on a square or a tall
 * frame) for Line and Karaoke. A group ends with its sentence, and a long sentence is cut into even groups.
 */
export function chunksOf(words: Word[], style: CaptionStyle, max: number, maxRows: number, seconds: number, em: (w: Word[]) => number): Chunk[] {
  const groups: Word[][] = [];
  if (style === "pop") {
    for (const w of words) {
      const g = groups[groups.length - 1], last = g?.[g.length - 1];
      if (g && g.length < 2 && !endsClause(last.text) && w.start - last.end < 0.4 && em([...g, w]) <= Math.min(max, 6.5)) g.push(w);
      else groups.push([w]);
    }
  } else {
    const cut = (ws: Word[], ok: (g: Word[]) => boolean) => ws.reduce<Word[][]>((out, w) => { const g = out[out.length - 1]; if (g && ok([...g, w])) g.push(w); else out.push([w]); return out; }, []);
    let from = 0;
    words.forEach((w, i) => {
      if (i < words.length - 1 && !endsSentence(w.text)) return;
      const s = words.slice(from, i + 1), fits = (g: Word[]) => !!rowsFor(g, max, maxRows, em), full = cut(s, fits);
      const even = full.length > 1 ? cut(s, (g) => fits(g) && em(g) <= (em(s) / full.length) * 1.12) : full;
      groups.push(...(even.length === full.length ? even : full));
      from = i + 1;
    });
  }
  return groups.map((g, i) => {
    const rows = rowsFor(g, max, style === "pop" ? 1 : maxRows, em) ?? [g], end = g[g.length - 1].end, next = groups[i + 1]?.[0].start ?? seconds;
    return { words: g, rows, from: g[0].start, to: next - end < 0.7 ? next : end + 0.5, w: Math.max(...rows.map(em)) };
  });
}

export type CaptionLook = {
  style: CaptionStyle;
  place: CaptionPlace;
  font: Kit["type"]["display"];
  size: number;
  /** Where the words may be, panel included, in the frame's pixels. */
  box: Rect;
  chunks: Chunk[];
  rtl: boolean;
  /** Kit hexes. pill: what is painted behind the word being said (Line always, the others when no kit color reads). */
  ink: { rest: string; active: string; pill: string | null; panel: string | null };
  /** The lowest contrast of the resting words over what is under them. */
  ratio: number;
  /** Layers the captions have no room beside. */
  covers: string[];
  /** 1 at full size, less where they were set smaller to fit between the layers. */
  fit: number;
};

/** What captions keep clear of: the frame's letters with `gap` around them, the logo with its clear space and the proof QR. */
function keepClear(l: Layout, owners: (string | null)[], kit: Kit, gap: number): { id: string; r: Rect }[] {
  return l.layers.flatMap((x, i) => {
    const id = owners[i];
    if (!id) return [];
    if (x.type === "logo") return [{ id, r: inflate(x.rect, kit.rules.logoClearSpace * x.rect.h) }];
    if (x.type === "qr") return [{ id, r: x.rect }];
    if (x.type !== "text" || !x.block.lines.length) return [];
    const b = x.block, w = Math.min(b.box.w, Math.max(...b.lines.map((ln) => measure(ln.text, b.size, b.font, b.letterSpacing))));
    const left = b.anchor === "middle" ? b.box.x + (b.box.w - w) / 2 : b.dir === "rtl" ? b.box.x + b.box.w - w : b.box.x;
    return [{ id, r: inflate({ x: left, y: b.lines[0].y - b.size * 0.8, w, h: b.lines[b.lines.length - 1].y - b.lines[0].y + b.size }, gap) }];
  });
}

/** A frame's caption, set and placed. Null when there is nothing to say. */
export function captionLook(d: Doc, kit: Kit, c: Captions, frameId: string, words: Word[], seconds: number, flat = flattenFrame(d, kit, frameId)): CaptionLook | null {
  if (!words.length) return null;
  const f = d.nodes[frameId] as FrameNode, zone = captionZone(f), font = kit.type.display, short = Math.min(f.w, f.h);
  const em = (ws: Word[]) => measure(say(ws), 1, font), maxRows = f.w / f.h < 1.5 ? 2 : 1;
  const place = c.places[frameId] ?? c.place, taken = keepClear(flat.layout, flat.owners, kit, short * 0.02);
  const set = (k: number, narrow = 1) => {
    const want = short * (c.style === "pop" ? 0.13 : 0.076) * k;
    const chunks = chunksOf(words, c.style, (zone.w * narrow) / want - 2 * PAD, maxRows, seconds, em);
    const widest = Math.max(...chunks.map((x) => x.w)), size = Math.min(want, zone.w / (widest + 2 * PAD));
    const w = size * (widest + 2 * PAD), h = size * (Math.max(...chunks.map((x) => x.rows.length)) * ROW + 2 * PAD);
    return { chunks, size, w, h };
  };
  // The place's own spot first, then a little further in, then fewer words at once (clear of a logo in the corner), then a size down; the first that is clear wins.
  const spots = (h: number) => {
    const base = place === "top" ? zone.y : place === "bottom" ? zone.y + zone.h - h : Math.min(Math.max(f.h / 2 - h / 2, zone.y), zone.y + zone.h - h);
    return Array.from({ length: 13 }, (_, i) => (place === "top" ? i : place === "bottom" ? -i : (i % 2 ? 1 : -1) * Math.ceil(i / 2)) * f.h * 0.02 + base)
      .filter((y) => y >= zone.y - 0.5 && y + h <= zone.y + zone.h + 0.5);
  };
  const at = (s: ReturnType<typeof set>, y: number): Rect => ({ x: zone.x + (zone.w - s.w) / 2, y, w: s.w, h: s.h });
  const hit = (r: Rect) => [...new Set(taken.filter((t) => overlaps(t.r, r)).map((t) => t.id))];
  const full = set(1);
  let s = full, box = at(full, spots(full.h)[0] ?? zone.y), covers = hit(box), fit = 1;
  search: for (const [k, narrow] of covers.length ? [[1, 1], [1, 0.66], [0.86, 1], [0.86, 0.66], [0.72, 1], [0.72, 0.66]] : []) {
    const t = set(k, narrow);
    for (const y of spots(t.h)) if (!hit(at(t, y)).length) { s = t; box = at(t, y); covers = []; fit = k; break search; }
  }

  // Colors: the kit's text (or ground) for the words, the accent for the one being said, each where it reads.
  const min = kit.rules.minTextContrast, l = flat.layout, panel = c.panel ? paintHex(kit, "ground") : null;
  const under: Layout = panel ? { ...l, layers: [...l.layers, { type: "fill", shape: "rect", rect: box, color: panel, opacity: PANEL, radius: 0 }] } : l;
  const reads = (hex: string) => worstContrastUnder(under, under.layers.length, box, hex);
  const best = (roles: Paint[], on: (hex: string) => number) => {
    const all = roles.map((p) => ({ hex: paintHex(kit, p), r: on(paintHex(kit, p)) }));
    return all.find((x) => x.r >= min) ?? all.reduce((a, b) => (b.r > a.r ? b : a));
  };
  const rest = best(["text", "ground"], reads);
  const hue = best(["accent", "extra"], (hex) => (hex === rest.hex ? 0 : reads(hex)));
  const look = { style: c.style, place, font, size: s.size, box, chunks: s.chunks, rtl: isRtl(say(words)), ratio: rest.r, covers, fit };
  if (c.style !== "line" && hue.r >= min) return { ...look, ink: { rest: rest.hex, active: hue.hex, pill: null, panel } };
  const inkOn = (pill: string) => best(["ground", "text"], (hex) => contrast(hex, pill));
  const pill = best(["accent", "extra", "text"], (hex) => inkOn(hex).r);
  return { ...look, ink: { rest: rest.hex, active: inkOn(pill.hex).hex, pill: pill.hex, panel } };
}

// ---- the check and its fix -------------------------------------------------------------------------------------

/** A frame's caption as its video shows it: a scene of the plan, or a sized copy of one. Null when it has none. */
export function frameCaption(d: Doc, kit: Kit, frameId: string): CaptionLook | null {
  const c = captionsOf(d.video), f = d.nodes[frameId] as FrameNode | undefined;
  if (!c || f?.type !== "frame") return null;
  const { scenes } = timeline(d, d.video, frameId);
  const i = scenes.findIndex((s) => s.frame === frameId || s.frame === f.size?.of);
  if (i >= 0) return captionLook(d, kit, c, frameId, captionTrack(d, d.video, scenes)[i].words, scenes[i].seconds);
  if (!f.size) return null;
  const { key } = lineKey(d, c, frameId);
  return captionLook(d, kit, c, frameId, spread(wordsOf(c.lines[key]?.text ?? sceneText(d, key)), 0, 5), 5);
}

export const captionFails = (x: CaptionLook, kit: Kit) => x.covers.length > 0 || x.ratio < kit.rules.minTextContrast;

/** The captions row of a frame's brand checks. */
export function captionCheck(d: Doc, kit: Kit, frameId: string, x: CaptionLook | null = frameCaption(d, kit, frameId)): DesignCheck | null {
  if (!x) return null;
  const base = { name: "Captions", onFail: "scrim" as const }, min = kit.rules.minTextContrast;
  if (x.covers.length) return { ...base, pass: false, nodes: x.covers, detail: `captions at the ${x.place} cover ${x.covers.map((id) => `"${d.nodes[id]?.name ?? "a layer"}"`).slice(0, 2).join(" and ")}: pick another place or move the layer` };
  if (x.ratio < min) return { ...base, pass: false, nodes: [frameId], detail: `captions are ${x.ratio.toFixed(2)}:1 over what is under them (kit minimum ${min}:1): they need a panel` };
  return { ...base, pass: true, nodes: [], detail: `${x.ratio.toFixed(2)}:1 or better, in the safe area, clear of the logo and the words` };
}

/** The frames' reports with the captions row added where the video has captions. The PNGs carry none, so they keep the plain report. */
export function withCaptionChecks(d: Doc, kit: Kit, reports: Record<string, FrameReport>): Record<string, FrameReport> {
  if (!captionsOf(d.video)) return reports;
  return Object.fromEntries(Object.entries(reports).map(([id, r]) => {
    const c = captionCheck(d, kit, id);
    if (!c) return [id, r];
    const checks = [...r.checks, c];
    return [id, { ...r, checks, pass: r.pass && c.pass, passed: checks.filter((x) => x.pass).length }];
  }));
}

/**
 * Auto-fix for captions: the place with the most room in this frame when they cover something, then a kit-ground panel
 * when they do not read. `fresh` (captions just turned on): also when they only fit here set smaller.
 */
export function fixCaptions(d: Doc, kit: Kit, frameId: string, fresh = false): Doc {
  const look = (x: Doc) => frameCaption(x, kit, frameId);
  const edit = (x: Doc, patch: Partial<Captions>): Doc => ({ ...x, video: { ...x.video!, captions: { ...captionsOf(x.video)!, ...patch } } });
  let out = d, now = look(d);
  if (!now) return d;
  if (now.covers.length || (fresh && now.fit < 1)) {
    for (const p of CAPTION_PLACES.filter((x) => x !== now!.place)) {
      const t = edit(out, { places: { ...captionsOf(out.video)!.places, [frameId]: p } }), x = look(t)!;
      if (!x.covers.length && (now.covers.length || x.fit > now.fit)) { out = t; now = x; }
    }
  }
  return now.ratio < kit.rules.minTextContrast ? edit(out, { panel: true }) : out;
}
