import { contrast, hexToRgb, luminance, worstContrastOnScrim } from "./color.ts";
import type { Format } from "./formats.ts";
import { colorOf, textPair, type FontKey, type Kit } from "./kit.ts";
import { NOT_CHECKED } from "./pnl.ts";
import { clearSpaceCheck, fit, logoCheck, measure, qrPlanFor, safeAreaCheck, translatePath, type Check, type Layer, type Layout, type PathLayer, type Rect, type TextBlock, type Variant } from "./layout.ts";
import { isRtl, scriptsOf } from "./scripts.ts";

/**
 * Card types (updates 31–33): cards built around data and graphics, not only a headline. A card is described by a
 * CardSpec (a kicker, one big figure, an optional line under it, a chart, stat tiles or ranked rows, a footer, the
 * proof line and QR, a disclaimer) and composed here into the same Layout as every other visual: vector layers in
 * kit colors on the kit's background, drawn the same way in the preview, the PNG and Design, and held to the same six
 * checks. Pure and deterministic, so it is tested directly.
 */

export const CARD_TYPES = ["announcement", "pnl", "milestone", "stats", "recap", "leaderboard", "countdown", "partnership", "wrapped"] as const;
export type CardType = (typeof CARD_TYPES)[number];
export const CARD_LABEL: Record<CardType, string> = {
  announcement: "Announcement", pnl: "PnL", milestone: "Milestone", stats: "Stats", recap: "Recap", leaderboard: "Leaderboard", countdown: "Countdown", partnership: "Partnership", wrapped: "Wrapped",
};

export type Signal = "gain" | "loss";
export type Tile = { label: string; value: string; signal?: Signal | null; typed?: boolean };
export type Row = { rank: string; who: string; value: string };
export type Chart = { kind: "line" | "bars"; series: number[]; signal?: Signal | null };
export type CardSpec = {
  /** Small capitals above the figure: "ORBIT · REALIZED PNL". */
  kicker: string;
  /** The one big figure (or short title): "+49.80%", "10,000", "Mainnet in 3 days". */
  hero: string;
  heroSignal?: Signal | null;
  /** The line under the figure. */
  sub?: string | null;
  subSignal?: Signal | null;
  chart?: Chart | null;
  tiles?: Tile[];
  rows?: Row[];
  footer?: string | null;
  /** The hero may wrap to two lines (a card of words, like a partnership). */
  heroLines?: 1 | 2;
  /** A partner's logo after the kit logo, with a × between (Partnership). */
  partner?: { src: string; aspect: number; name: string } | null;
  /** Speakers or hosts: a photo (or initials), a name and a role. */
  people?: { src: string | null; name: string; role: string }[];
  /** The proof line ("Checked on …" with a QR, "Not checked onchain …" without one, or empty for a date). */
  proof: { line: string; qr: string | null };
  disclaimer?: string | null;
  /** The Self-reported badge and its line in the card's language; drawn for a NOT_CHECKED proof line, English when not set. */
  badge?: { label: string; line: string } | null;
  /**
   * The share card (update 40), drawn the way exchanges share a trade: the pair and its side, the figure on a solid
   * signal block, then label and value rows. Set for a PnL.
   */
  share?: { pair: string; side: { label: string; signal: Signal | null } | null; rows: Tile[] } | null;
};

const PANEL_ALPHA = 0.86, GLASS_ALPHA = 0.7;
/** Ranked rows: text size in card units, and row height as a multiple of it. */
const ROW_SIZE = 3.8, ROW_H = 1.6;
const GAIN = { dark: ["#4ADE80", "#86EFAC", "#22C55E"], light: ["#15803D", "#166534", "#14532D"] };
const LOSS = { dark: ["#F87171", "#FCA5A5", "#FECACA"], light: ["#B91C1C", "#991B1B", "#7F1D1D"] };

/**
 * Signal green or red for a kit: the first shade that passes the kit's contrast minimum on the card's panel (the kit
 * ground at 86% over anything). Null when none does; the figure then keeps the kit's text color.
 */
export function signalColor(kit: Kit, s: Signal, alpha = PANEL_ALPHA): string | null {
  const { ground } = textPair(kit);
  const dark = luminance(hexToRgb(ground)) < 0.3;
  const ladder = (s === "gain" ? GAIN : LOSS)[dark ? "dark" : "light"];
  return ladder.find((c) => worstContrastOnScrim(c, ground, alpha) >= kit.rules.minTextContrast) ?? null;
}

// ---- vector helpers ---------------------------------------------------------------------------------------------

const f1 = (v: number) => Math.round(v * 10) / 10;

/** A series as a line (and the area under it) across a rect; flat when all values are equal. */
export function sparkPaths(series: number[], r: Rect): { line: string; area: string; first: [number, number]; last: [number, number] } | null {
  if (series.length < 2) return null;
  const lo = Math.min(...series), hi = Math.max(...series), span = hi - lo || 1;
  const pts = series.map((v, i) => [r.x + (r.w * i) / (series.length - 1), r.y + r.h - ((v - lo) / span) * r.h * (hi === lo ? 0.5 : 1) - (hi === lo ? r.h / 2 : 0)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${f1(x)} ${f1(y)}`).join("");
  const area = `${line}L${f1(r.x + r.w)} ${f1(r.y + r.h)}L${f1(r.x)} ${f1(r.y + r.h)}Z`;
  return { line, area, first: [pts[0][0], pts[0][1]], last: [pts.at(-1)![0], pts.at(-1)![1]] };
}

/** Bars for a series across a rect, rounded tops, the smallest bar at least a sliver. */
export function barPaths(series: number[], r: Rect): string | null {
  if (!series.length) return null;
  const hi = Math.max(...series, 0) || 1;
  const gap = r.w / series.length * 0.28, w = r.w / series.length - gap;
  return series.map((v, i) => {
    const h = Math.max(r.h * 0.03, (Math.max(0, v) / hi) * r.h), x = r.x + i * (w + gap) + gap / 2, y = r.y + r.h - h, rr = Math.min(h / 2, w * 0.25, Math.max(3, r.h * 0.05));
    return `M${f1(x)} ${f1(y + rr)}Q${f1(x)} ${f1(y)} ${f1(x + rr)} ${f1(y)}H${f1(x + w - rr)}Q${f1(x + w)} ${f1(y)} ${f1(x + w)} ${f1(y + rr)}V${f1(y + h)}H${f1(x)}Z`;
  }).join("");
}

export function roundRectPath(r: Rect, rad: number): string {
  const q = Math.min(rad, r.w / 2, r.h / 2);
  return `M${f1(r.x + q)} ${f1(r.y)}H${f1(r.x + r.w - q)}Q${f1(r.x + r.w)} ${f1(r.y)} ${f1(r.x + r.w)} ${f1(r.y + q)}V${f1(r.y + r.h - q)}Q${f1(r.x + r.w)} ${f1(r.y + r.h)} ${f1(r.x + r.w - q)} ${f1(r.y + r.h)}H${f1(r.x + q)}Q${f1(r.x)} ${f1(r.y + r.h)} ${f1(r.x)} ${f1(r.y + r.h - q)}V${f1(r.y + q)}Q${f1(r.x)} ${f1(r.y)} ${f1(r.x + q)} ${f1(r.y)}Z`;
}

/** A filled circle as a path (keeps its exact color in Design, where paths become pictures). */
export const circleLayer = (name: string, cx: number, cy: number, r: number, color: string, opacity: number): PathLayer =>
  pathLayer(name, `M${f1(cx - r)} ${f1(cy)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0Z`, { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }, { fill: color, opacity });

export const pathLayer = (name: string, d: string, rect: Rect, o: Partial<Omit<PathLayer, "type" | "d" | "rect" | "name">>): PathLayer =>
  ({ type: "path", name, d, rect, fill: null, fillOpacity: 1, stroke: null, strokeWidth: 0, opacity: 1, ...o });

// ---- composition ------------------------------------------------------------------------------------------------

type Ctx = { kit: Kit; f: Format; u: number; text: string; ground: string; accent: string | null; alpha: number };
type Placed = { layers: Layer[]; rect: Rect; texts: TextBlock[] };

/** Line height of a title: these scripts stack marks above and below their letters, which a tight line would push into the kicker. */
const titleLead = (s: string) => (scriptsOf(s).some((x) => x === "arabic" || x === "devanagari" || x === "thai" || x === "vietnamese") ? 1.4 : 1);

function textAt(c: Ctx, s: string, box: Rect, o: { size: number; min: number; font: FontKey; weight: number; ls?: number; lines?: number; anchor?: "start" | "middle"; color?: string; role?: TextBlock["role"]; signal?: Signal | null; valign?: "top" | "bottom" }): TextBlock | null {
  const ls = o.ls ?? 0, title = o.role === "headline", lead = title ? titleLead(s) : 1.2, base = title ? 0.8 + (lead - 1) * 0.6 : 0.95;
  const got = fit(s, box, { start: o.size, min: o.min, maxLines: o.lines ?? 1, lh: lead, font: o.font, ls });
  if (!got) return null;
  const size = got.size, h = got.lines.length * size * lead;
  const anchor = o.anchor ?? "start";
  const x = anchor === "middle" ? box.x + box.w / 2 : box.x;
  const top = o.valign === "bottom" ? box.y + box.h - h : box.y;
  const w = Math.max(...got.lines.map((l) => measure(l, size, o.font, ls)));
  const color = (o.signal && signalColor(c.kit, o.signal, c.alpha)) || o.color || c.text;
  return {
    role: o.role ?? "support", font: o.font, weight: o.weight, size, letterSpacing: ls, color, anchor, ...(o.signal && color !== c.text ? { signal: o.signal } : {}),
    lines: got.lines.map((t, i) => ({ text: t, x, y: top + size * (i * lead + base) })),
    box: { x: anchor === "middle" ? x - w / 2 : x, y: top, w, h },
  };
}

const textLayer = (b: TextBlock): Layer => ({ type: "text", block: b });

/** The chart in a rect: the line and a soft area under it, or bars; in signal color for a PnL, else the kit accent. */
function chartLayers(c: Ctx, ch: Chart, r: Rect): Layer[] {
  const color = (ch.signal && signalColor(c.kit, ch.signal, c.alpha)) || c.accent || c.text;
  const sw = Math.max(3, c.u * 0.55);
  if (ch.kind === "bars") {
    const d = barPaths(ch.series, r);
    return d ? [pathLayer("Bars", d, r, { fill: color, fillOpacity: 0.9 })] : [];
  }
  const inner = { x: r.x + sw, y: r.y + sw, w: r.w - 2 * sw, h: r.h - 2 * sw };
  const p = sparkPaths(ch.series, inner);
  if (!p) return [];
  const dot = sw * 2.6, [lx, ly] = p.last, [fx, fy] = p.first;
  return [
    pathLayer("Chart area", p.area, r, { fill: color, fillOpacity: 0.16 }),
    pathLayer("Entry level", `M${f1(inner.x)} ${f1(fy)}H${f1(inner.x + inner.w)}`, { x: inner.x, y: fy - sw, w: inner.w, h: sw * 2 }, { stroke: c.text, strokeWidth: Math.max(1, sw * 0.35), opacity: 0.28 }),
    pathLayer("Chart line", p.line, r, { stroke: color, strokeWidth: sw }),
    circleLayer("Entry dot", fx, fy, dot / 2, c.text, 1),
    circleLayer("Exit glow", lx, ly, dot * 1.1, color, 0.22),
    circleLayer("Exit dot", lx, ly, dot / 2, color, 1),
  ];
}

const labelText = (t: Tile) => `${t.label}${t.typed ? " *" : ""}`.toUpperCase();
const tileLabel = (c: Ctx, scale: number) => Math.max(12, c.u * 2.5 * scale);
/** The size all labels share in columns of width `w`: the smallest any of them needs, so one long label doesn't stand out. */
function sharedLabel(c: Ctx, tiles: Tile[], w: number, scale: number): number | null {
  const size = tileLabel(c, scale);
  const sizes = tiles.map((t) => textAt(c, labelText(t), { x: 0, y: 0, w, h: size * 1.2 }, { size, min: 12, font: c.kit.type.text, weight: 600, ls: 0.1 })?.size);
  return sizes.some((x) => !x) ? null : Math.min(...(sizes as number[]));
}
const tileWidth = (c: Ctx, cols: number, w: number) => (w - c.u * 2.2 * (cols - 1)) / cols;
/** One row of tiles; two rows of two where the card is narrow or four long labels side by side would be too small to read. */
function tileCols(c: Ctx, tiles: Tile[], w: number, scale: number): number {
  const n = tiles.length;
  return n > 3 && (w / c.u < 70 || (sharedLabel(c, tiles, tileWidth(c, n, w), scale) ?? 0) < c.u * 1.3) ? 2 : n;
}

/** Stat tiles in one row (or two rows of two): small label over a value. */
function tilesIn(c: Ctx, tiles: Tile[], area: Rect, scale: number): Placed | null {
  if (!tiles.length) return { layers: [], rect: { ...area, h: 0 }, texts: [] };
  const cols = tileCols(c, tiles, area.w, scale);
  const rows = Math.ceil(tiles.length / cols), gap = c.u * 2.2;
  const w = tileWidth(c, cols, area.w);
  const labelSize = tileLabel(c, scale), valueSize = c.u * 5.2 * scale;
  const tileH = labelSize * 1.2 + c.u * 0.9 + valueSize * 1.05;
  const layers: Layer[] = [], texts: TextBlock[] = [];
  const shared = sharedLabel(c, tiles, w, scale);
  if (!shared) return null;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i], col = i % cols, row = Math.floor(i / cols);
    const x = area.x + col * (w + gap), y = area.y + row * (tileH + gap);
    const lab = textAt(c, labelText(t), { x, y, w, h: labelSize * 1.2 }, { size: shared, min: Math.min(12, shared), font: c.kit.type.text, weight: 600, ls: 0.1 });
    const val = textAt(c, t.value, { x, y: y + labelSize * 1.2 + c.u * 0.9, w, h: valueSize * 1.05 }, { size: valueSize, min: Math.max(14, valueSize * 0.5), font: c.kit.type.display, weight: 700, ls: -0.01, signal: t.signal ?? null });
    if (!lab || !val) return null;
    texts.push(lab, val);
    layers.push(textLayer(lab), textLayer(val));
    if (col > 0) layers.push(pathLayer("Tile rule", `M${f1(x - gap / 2)} ${f1(y)}V${f1(y + tileH)}`, { x: x - gap / 2 - 1, y, w: 2, h: tileH }, { stroke: c.text, strokeWidth: Math.max(1, c.u * 0.12), opacity: 0.18 }));
  }
  return { layers, texts, rect: { x: area.x, y: area.y, w: area.w, h: rows * tileH + (rows - 1) * gap } };
}

/** Ranked rows (leaderboard): rank, who, value; rules between rows. */
function rowsIn(c: Ctx, rows: Row[], area: Rect, scale: number): Placed | null {
  const size = c.u * ROW_SIZE * scale, h = size * ROW_H;
  const layers: Layer[] = [], texts: TextBlock[] = [];
  for (let i = 0; i < rows.length; i++) {
    const y = area.y + i * h, r = rows[i];
    const rank = textAt(c, r.rank, { x: area.x, y: y + (h - size) / 2, w: size * 1.6, h: size }, { size, min: 12, font: c.kit.type.display, weight: 800, color: c.accent && worstContrastOnScrim(c.accent, c.ground, c.alpha) >= c.kit.rules.minTextContrast ? c.accent : c.text });
    const val = textAt(c, r.value, { x: area.x + area.w * 0.55, y: y + (h - size) / 2, w: area.w * 0.45, h: size }, { size, min: 12, font: c.kit.type.display, weight: 700 });
    const valW = val ? val.box.w : 0;
    if (val) { val.lines = val.lines.map((l) => ({ ...l, x: area.x + area.w - valW })); val.box = { ...val.box, x: area.x + area.w - valW }; }
    const who = textAt(c, r.who, { x: area.x + size * 1.9, y: y + (h - size) / 2, w: area.w - size * 1.9 - valW - c.u * 2, h: size }, { size: size * 0.92, min: 12, font: c.kit.type.text, weight: 500 });
    if (!rank || !val || !who) return null;
    texts.push(rank, who, val);
    layers.push(textLayer(rank), textLayer(who), textLayer(val));
    if (i < rows.length - 1) layers.push(pathLayer("Row rule", `M${f1(area.x)} ${f1(y + h)}H${f1(area.x + area.w)}`, { x: area.x, y: y + h - 1, w: area.w, h: 2 }, { stroke: c.text, strokeWidth: Math.max(1, c.u * 0.1), opacity: 0.14 }));
  }
  return { layers, texts, rect: { x: area.x, y: area.y, w: area.w, h: rows.length * h } };
}

const union = (rs: Rect[]): Rect => {
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
};
const round = (r: Rect): Rect => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * The proof line of a card whose figures were typed: a solid "Self-reported" pill, then the words. Always on the card,
 * in the kit's text color with the ground on it, so it cannot be missed next to cards read from the chain.
 */
function selfReported(c: Ctx, x: number, bottom: number, w: number, size: number, badge?: CardSpec["badge"]): { pill: Layer; words: [TextBlock, TextBlock] } | null {
  const said = badge?.line ?? NOT_CHECKED;
  const h = size * SELF_H, label = badge?.label.toUpperCase() ?? "SELF-REPORTED", pillW = measure(label, size, c.kit.type.text, 0.06) * 1.04 + h;
  const name = textAt(c, label, { x, y: bottom - h + (h - size * 1.2) / 2, w: pillW, h: size * 1.2 }, { size, min: size, anchor: "middle", font: c.kit.type.text, weight: 800, ls: 0.06, color: c.ground, role: "proof" });
  const at = x + pillW + c.u * 1.2, line = (s: string, min: number) => textAt(c, s, { x: at, y: bottom - h + (h - size * 1.2) / 2, w: x + w - at, h: size * 1.2 }, { size, min, font: c.kit.type.text, weight: 500, role: "proof" });
  const words = line(said, size * 0.9) ?? line(said.split(/\s?[:：]/)[0], size * 0.8);
  return name && words ? { pill: { type: "fill", shape: "rect", rect: { x, y: bottom - h, w: pillW, h }, color: c.text, opacity: 1, radius: h / 2 }, words: [name, words] } : null;
}
const SELF_H = 1.9;

/** A fill and a text color for an opaque shape (ticker, badge, avatar initials) whose text passes the kit's minimum. */
function opaquePair(c: Ctx): { fill: string; ink: string } | null {
  for (const fill of [c.accent, c.text].filter(Boolean) as string[]) {
    const ink = [c.ground, c.text].filter((x) => x !== fill).sort((a, b) => contrast(b, fill) - contrast(a, fill))[0];
    if (ink && contrast(ink, fill) >= c.kit.rules.minTextContrast) return { fill, ink };
  }
  return null;
}

/** The ticker's words: the card's own kicker, figure and line, repeated to fill the band (whole items only). */
export function tickerText(spec: CardSpec, fits: (s: string) => boolean): string | null {
  const items = [spec.kicker.toUpperCase(), spec.hero, spec.sub ?? ""].filter(Boolean);
  for (let n = items.length; n >= 1; n--) {
    const unit = items.slice(0, n);
    let s = unit.join("  ●  ");
    if (!fits(s)) continue;
    for (let k = 0; k < 40; k++) {
      const next = `${s}  ●  ${unit[k % unit.length]}`;
      if (!fits(next)) break;
      s = next;
    }
    return s;
  }
  return null;
}

/** Card grain: fine noise in the kit's text color, as a picture (seeded, so the same card gets the same grain). */
export function grainSrc(color: string, W: number, H: number, seed: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${seed % 1000}" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ${r.toFixed(3)} 0 0 0 0 ${g.toFixed(3)} 0 0 0 0 ${b.toFixed(3)} 0 0 0 1.6 -0.55"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * One card variant. Top-down: the ticker, the logo (or the partner lockup) and the badge, kicker, the big figure,
 * the line under it, speakers, then the chart (or the picture) and the rows; bottom-up: the disclaimer, the proof line
 * (with the QR in the corner), the footer and the tiles. A plan that does not fit is tried again smaller (down to
 * 60%), then given up.
 */
function planOne(kit: Kit, f: Format, spec: CardSpec, variant: Variant, seed: number, style: CardStyle): Layout | null {
  const W = f.width, H = f.height, u = Math.min(W, H) / 100;
  const safe: Rect = { x: W * f.safe.left, y: H * f.safe.top, w: W * (1 - f.safe.left - f.safe.right), h: H * (1 - f.safe.top - f.safe.bottom) };
  const wide = W / H > 1.5, tall = H / W > 1.3;
  const { text, ground } = textPair(kit);
  const accent = colorOf(kit, "accent");
  // The panel is the kit ground over the scene: glass is the most see-through panel every text color still passes
  // on (70%, else 86%, else opaque); solid is opaque.
  const colors = [text, ...[spec.heroSignal, spec.subSignal, spec.chart?.signal].filter(Boolean).map((s) => signalColor(kit, s as Signal) ?? text)];
  const alphas = style.panel === "glass" ? [GLASS_ALPHA, PANEL_ALPHA, 1] : [1];
  const alpha = alphas.find((a) => colors.every((col) => worstContrastOnScrim(col, ground, a) >= kit.rules.minTextContrast)) ?? 1;
  const c: Ctx = { kit, f, u, text, ground, accent, alpha };
  const qr = qrPlanFor(kit, f, spec.proof.qr);
  const pair = opaquePair(c);

  for (let scale = 1; scale >= 0.6; scale -= 0.1) {
    const pad = u * (wide ? 4.4 : 5.2), rad = u * 3;
    const panel: Rect = { x: safe.x, y: safe.y, w: safe.w, h: safe.h };
    const inner: Rect = { x: panel.x + pad, y: panel.y + pad, w: panel.w - 2 * pad, h: panel.h - 2 * pad };
    const layers: Layer[] = [{ type: "background" }];
    if (style.grain) layers.push({ type: "image", rect: { x: 0, y: 0, w: W, h: H }, src: grainSrc(text, W, H, seed), radius: 0, opacity: 0.14 });
    layers.push({ type: "fill", shape: "rect", rect: panel, color: ground, opacity: alpha, radius: rad });
    // Glass: light catching the panel's top edge.
    if (style.panel === "glass") layers.push(pathLayer("Glass highlight", `M${f1(panel.x)} ${f1(panel.y + rad * 1.6)}V${f1(panel.y + rad)}Q${f1(panel.x)} ${f1(panel.y)} ${f1(panel.x + rad)} ${f1(panel.y)}H${f1(panel.x + panel.w - rad)}Q${f1(panel.x + panel.w)} ${f1(panel.y)} ${f1(panel.x + panel.w)} ${f1(panel.y + rad)}V${f1(panel.y + rad * 1.6)}`, { x: panel.x - 2, y: panel.y - 2, w: panel.w + 4, h: rad * 2 }, { stroke: text, strokeWidth: Math.max(2, u * 0.3), opacity: 0.3, decor: true }));
    layers.push(pathLayer("Panel edge", roundRectPath(panel, rad), { x: panel.x - 2, y: panel.y - 2, w: panel.w + 4, h: panel.h + 4 }, { stroke: text, strokeWidth: Math.max(1.5, u * 0.18), opacity: style.panel === "glass" ? 0.24 : 0.16, decor: true }));
    const texts: TextBlock[] = [];
    /** Texts on an opaque shape, with that shape's color (their contrast is measured against it). */
    const onShape = new Map<TextBlock, string>();
    const add = (b: TextBlock | null, on?: string) => { if (!b) return false; texts.push(b); layers.push(textLayer(b)); if (on) onShape.set(b, on); return true; };
    let y = inner.y;

    // Ticker tape: a band across the top with the card's own words.
    if (style.ticker && pair) {
      const tH = u * 4.8 * Math.max(scale, 0.8), tSize = tH * 0.46, ls = 0.08;
      const band: Rect = { x: inner.x, y, w: inner.w, h: tH };
      const words = tickerText(spec, (s) => measure(s, tSize, kit.type.text, ls) * 1.12 <= band.w - tH);
      if (words) {
        layers.push({ type: "fill", shape: "rect", rect: band, color: pair.fill, opacity: 1, radius: tH / 2 });
        if (!add(textAt(c, words, { x: band.x + tH / 2, y: band.y + (tH - tSize) / 2 - tSize * 0.05, w: band.w - tH, h: tSize * 1.2 }, { size: tSize, min: tSize, font: kit.type.text, weight: 700, ls, color: pair.ink }), pair.fill)) continue;
        y += tH + u * 1.6;
      }
    }

    // Logo (with the partner's logo after a ×, for a partnership) and the badge on the same row.
    const centered = variant === "poster";
    const logoH = u * (wide ? 9 : 8);
    let lw = logoH * kit.logo.aspect, lh = logoH;
    if (lw > inner.w * 0.4) [lw, lh] = [inner.w * 0.4, (inner.w * 0.4) / kit.logo.aspect];
    const cs = lh * kit.rules.logoClearSpace;
    const logoTop = y + (style.ticker && pair ? cs : 0);
    let pw = 0, ph = 0;
    if (spec.partner) { ph = lh; pw = ph * spec.partner.aspect; if (pw > inner.w * 0.34) [pw, ph] = [inner.w * 0.34, (inner.w * 0.34) / spec.partner.aspect]; }
    const xSize = lh * 0.62, xW = spec.partner ? measure("×", xSize, kit.type.display, 0) : 0;
    const groupW = spec.partner ? lw + cs + u + xW + u * 1.6 + pw : lw;
    const gx = centered ? inner.x + (inner.w - groupW) / 2 : inner.x;
    let logo: Rect = { x: gx, y: logoTop, w: lw, h: lh };
    let clear: Rect = { x: logo.x - cs, y: logo.y - cs, w: lw + 2 * cs, h: lh + 2 * cs };
    layers.push({ type: "logo", rect: logo });
    let partnerRect: Rect | null = null;
    if (spec.partner) {
      const xb = textAt(c, "×", { x: clear.x + clear.w + u, y: logo.y + (lh - xSize) / 2, w: xW + 2, h: xSize * 1.2 }, { size: xSize, min: xSize, font: kit.type.display, weight: 500 });
      if (!add(xb)) continue;
      partnerRect = { x: clear.x + clear.w + u + xW + u * 1.6, y: logo.y + (lh - ph) / 2, w: pw, h: ph };
      layers.push({ type: "image", rect: partnerRect, src: spec.partner.src, radius: 0, opacity: 1 });
    }
    let badge: Rect | null = null;
    if (style.sticker && pair) {
      const bSize = Math.max(13, u * 2.4), bH = bSize * 2.1, label = style.sticker.toUpperCase().slice(0, 14);
      const bw = measure(label, bSize, kit.type.text, 0.1) + bH;
      const rect: Rect = { x: inner.x + inner.w - bw, y: logo.y + (lh - bH) / 2, w: bw, h: bH };
      if (!overlaps(rect, clear) && !(partnerRect && overlaps(rect, partnerRect))) {
        badge = rect;
        layers.push({ type: "fill", shape: "rect", rect, color: pair.fill, opacity: 1, radius: bH / 2 });
        if (!add(textAt(c, label, { x: rect.x + bH / 2, y: rect.y + (bH - bSize) / 2 - bSize * 0.05, w: bw - bH + 2, h: bSize * 1.2 }, { size: bSize, min: bSize, font: kit.type.text, weight: 800, ls: 0.1, color: pair.ink }), pair.fill)) continue;
      }
    }
    y = logo.y + lh + cs + u * 1.2;

    // Wide classic cards keep the chart, the ranked rows or the picture in a right column beside the figures.
    const art = !spec.chart && !spec.rows?.length ? style.art : null;
    const side = wide && variant === "card" && (!!spec.chart || !!spec.rows?.length || !!art);
    const sideTop = Math.max(inner.y + u * 2, badge ? badge.y + badge.h + u * 2 : 0, partnerRect ? partnerRect.y + partnerRect.h + u * 2 : 0);
    const colW = side ? inner.w * 0.52 : inner.w;
    const anchor = centered ? "middle" : "start";
    const kickerColor = accent && worstContrastOnScrim(accent, ground, alpha) >= kit.rules.minTextContrast ? accent : text;
    const kSize = Math.max(13, u * 2.9 * scale);
    if (!add(textAt(c, spec.kicker.toUpperCase(), { x: inner.x, y, w: colW, h: kSize * 1.2 }, { size: kSize, min: 12, font: kit.type.text, weight: 700, ls: 0.14, anchor, color: kickerColor }))) continue;
    y += kSize * 1.2 + u * 1.4;
    // A card with ranked rows is about the rows, and a card of words is about its words: their hero is set smaller.
    const heroK = spec.rows?.length ? 0.68 : (spec.heroLines ?? 1) > 1 ? 0.62 : 1;
    const heroStart = u * (centered ? (tall ? 24 : wide ? 20 : 22) : tall ? 20 : wide ? 16 : 17) * scale * heroK;
    const heroLines = centered ? 2 : spec.heroLines ?? 1;
    const hero = textAt(c, spec.hero, { x: inner.x, y, w: colW, h: heroStart * titleLead(spec.hero) * (heroLines > 1 ? 2.05 : 1.05) }, { size: heroStart, min: Math.min(heroStart, u * 7 * scale), font: kit.type.display, weight: 800, ls: -0.035, lines: heroLines, anchor, role: "headline", signal: spec.heroSignal ?? null });
    if (!add(hero)) continue;
    y = hero!.box.y + hero!.box.h + u * 1.6;
    if (spec.sub) {
      const sSize = u * (tall ? 4.4 : 3.8) * scale;
      const sub = textAt(c, spec.sub, { x: inner.x, y, w: colW, h: sSize * 2.5 }, { size: sSize, min: Math.min(sSize, Math.max(13, u * 2.4)), font: kit.type.text, weight: 600, lines: 2, anchor, signal: spec.subSignal ?? null });
      if (!add(sub)) continue;
      y = sub!.box.y + sub!.box.h + u * 2.2;
    }

    // Speakers: a picture in a circle (or initials), the name and the role.
    if (spec.people?.length) {
      const n = Math.min(3, spec.people.length), av = u * 8.5 * scale, gap = u * 2.4;
      const area = { x: inner.x, w: colW };
      const cols = area.w / n < av * 3.2 ? 1 : n;
      const ew = (area.w - gap * (cols - 1)) / cols;
      let ok = true;
      spec.people.slice(0, n).forEach((p, i) => {
        if (!ok) return;
        const col = i % cols, row = Math.floor(i / cols);
        const ex = area.x + col * (ew + gap), ey = y + row * (av + u * 1.6);
        const circle: Rect = { x: ex, y: ey, w: av, h: av };
        if (p.src) layers.push({ type: "image", rect: circle, src: p.src, radius: av / 2, opacity: 1 });
        else if (pair) {
          layers.push({ type: "fill", shape: "circle", rect: circle, color: pair.fill, opacity: 1, radius: 0 });
          const ini = p.name.split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase() || "?";
          const iS = av * 0.36;
          ok = add(textAt(c, ini, { x: ex, y: ey + (av - iS) / 2 - iS * 0.05, w: av, h: iS * 1.2 }, { size: iS, min: iS, font: kit.type.display, weight: 800, anchor: "middle", color: pair.ink }), pair.fill);
        }
        const nS = Math.max(13, u * 3 * scale), rS = Math.max(12, u * 2.3 * scale);
        const tx = ex + av + u * 1.4, tw = ew - av - u * 1.4;
        ok = ok && add(textAt(c, p.name, { x: tx, y: ey + av / 2 - nS * 1.15, w: tw, h: nS * 1.2 }, { size: nS, min: 12, font: kit.type.text, weight: 700 }));
        if (p.role) ok = ok && add(textAt(c, p.role, { x: tx, y: ey + av / 2 + u * 0.3, w: tw, h: rS * 1.2 }, { size: rS, min: 11, font: kit.type.text, weight: 500 }));
      });
      if (!ok) continue;
      y += Math.ceil(n / cols) * (av + u * 1.6) + u * 0.8;
    }

    // Bottom zone: the tiles, then footer, proof line and disclaimer, all left of the QR in the corner.
    const qrSide = qr ? qr.side : 0;
    const leftW = (side ? colW : inner.w) - (qr && !side ? qrSide + u * 2.5 : 0);
    const small = Math.max(12, u * 2.2 * Math.max(scale, 0.85));
    const lines = ([[spec.footer, Math.max(12, u * 2.6 * Math.max(scale, 0.85)), 600, "support"], [spec.proof.line, Math.max(12, u * 2.4 * Math.max(scale, 0.85)), 500, "proof"], [spec.disclaimer, small, 500, "proof"]] as const)
      .filter(([s]) => !!s) as unknown as [string, number, number, TextBlock["role"]][];
    const linesH = lines.reduce((h, [s, size]) => h + size * (s === NOT_CHECKED ? SELF_H : 1.2) + u * 0.7, 0);
    const tileRows = spec.tiles?.length ? Math.ceil(spec.tiles.length / tileCols(c, spec.tiles, leftW, scale)) : 0;
    const tilesH = tileRows ? tileRows * (Math.max(12, u * 2.5 * scale) * 1.2 + u * 0.9 + u * 5.2 * scale * 1.05) + (tileRows - 1) * u * 2.2 : 0;
    const zoneH = Math.max(qr && !side ? qrSide : 0, tilesH + (tilesH ? u * 2.6 : 0) + linesH);
    const zoneTop = inner.y + inner.h - zoneH;
    if (zoneTop < y) continue;
    let by = inner.y + inner.h;
    let fits = true;
    for (const [s, size, weight, role] of [...lines].reverse()) {
      if (s === NOT_CHECKED) {
        const own = selfReported(c, inner.x, by, leftW, size, spec.badge);
        if (!own) { fits = false; break; }
        layers.push(own.pill);
        add(own.words[0], text); add(own.words[1]);
        by -= size * SELF_H + u * 0.7;
        continue;
      }
      const b = textAt(c, s, { x: inner.x, y: by - size * 1.2, w: leftW, h: size * 1.2 }, { size, min: 11, font: kit.type.text, weight, role });
      if (!b) { fits = false; break; }
      add(b);
      by = b.box.y - u * 0.7;
    }
    if (!fits) continue;
    if (tilesH) {
      const t = tilesIn(c, spec.tiles!, { x: inner.x, y: zoneTop, w: leftW, h: tilesH }, scale);
      if (!t) continue;
      layers.push(...t.layers); texts.push(...t.texts);
    }
    let qrRect: Rect | null = qr ? { x: Math.floor(inner.x + inner.w - qrSide), y: Math.floor(inner.y + inner.h - qrSide), w: qrSide, h: qrSide } : null;
    const sideEnd = qrRect ? qrRect.y - u * 3 : inner.y + inner.h - u * 2;
    const sideCol = (w: number): Rect => ({ x: inner.x + inner.w * (1 - w), y: sideTop, w: inner.w * w, h: sideEnd - sideTop });

    // Middle: ranked rows, then the chart or the picture in what is left above the bottom zone (or in the right column).
    const midEnd = zoneTop - u * 2.4;
    if (spec.rows?.length) {
      const rowsH = spec.rows.length * u * ROW_SIZE * scale * ROW_H;
      const at: Rect = side ? { ...sideCol(0.44), h: rowsH } : { x: inner.x, y, w: inner.w, h: rowsH };
      if (at.y + rowsH > (side ? (qrRect ? qrRect.y - u * 2 : inner.y + inner.h) : midEnd)) continue;
      const r = rowsIn(c, spec.rows, at, scale);
      if (!r) continue;
      layers.push(...r.layers); texts.push(...r.texts);
      if (!side) y += rowsH + u * 2;
    }
    if (spec.chart) {
      if (side && !spec.rows?.length) {
        const col = sideCol(0.42);
        if (col.h < u * 10) continue;
        layers.push(...chartLayers(c, spec.chart, col));
      } else {
        const h = Math.min(midEnd - y, (tall ? u * 44 : u * 26) * (centered ? 0.8 : 1));
        if (h < u * 7) continue;
        layers.push(...chartLayers(c, spec.chart, { x: inner.x, y: centered ? midEnd - h : y, w: inner.w, h }));
      }
    } else if (art) {
      // The picture keeps its own ratio, as large as its slot allows; left out when the slot is too small.
      const slot = side ? sideCol(0.42) : { x: inner.x, y, w: inner.w, h: Math.min(midEnd - y, tall ? u * 60 : u * 40) };
      if (slot.h >= u * 12) {
        const k = Math.min(slot.w / art.aspect, slot.h);
        const aw = k * art.aspect, ah = k;
        layers.push({ type: "image", rect: { x: slot.x + (slot.w - aw) / 2, y: slot.y + (slot.h - ah) / 2, w: aw, h: ah }, src: art.src, radius: 0, opacity: 1 });
      }
    } else if (y > midEnd + u * 2.4) continue;
    if (qr && qrRect) layers.push({ type: "qr", rect: qrRect, data: qr.data, dark: qr.dark, light: qr.light });

    // Arabic reads right to left, so the whole card does: every piece moves to its mirrored place in the panel, and
    // words sit flush right. Pictures, bars and figures keep their own direction.
    if (isRtl([spec.kicker, spec.hero, spec.sub, spec.footer].join(" "))) {
      const flip = (r: Rect): Rect => ({ ...r, x: 2 * panel.x + panel.w - r.x - r.w });
      layers.forEach((x, i) => {
        if (x.type === "text" || x.type === "background" || x.rect.w >= W) return;
        const rect = flip(x.rect);
        layers[i] = x.type === "path" ? { ...x, rect, d: translatePath(x.d, rect.x - x.rect.x, 0) } : { ...x, rect };
      });
      for (const b of texts) {
        b.box = flip(b.box);
        if (b.anchor === "start") b.dir = "rtl";
        b.lines = b.lines.map((ln) => ({ ...ln, x: b.anchor === "middle" ? b.box.x + b.box.w / 2 : b.box.x + b.box.w - measure(ln.text, b.size, b.font, b.letterSpacing) }));
      }
      logo = flip(logo); clear = flip(clear); qrRect = qrRect && flip(qrRect);
    }

    // The six checks, as for every visual.
    const textRects = texts.map((t) => t.box);
    const contentRect = union([logo, panel, ...textRects]);
    const worst = Math.min(...texts.map((t) => (onShape.has(t) ? contrast(t.color, onShape.get(t)!) : worstContrastOnScrim(t.color, ground, alpha))));
    const usesSignal = texts.some((t) => t.signal) || layers.some((l) => l.type === "path" && l.stroke && !kit.colors.some((k) => k.value.toUpperCase() === l.stroke!.toUpperCase()) && l.stroke !== text);
    const extras = [style.grain && "grain in the kit's text color", spec.partner && "the partner's logo as uploaded", style.art && "the 3D logo extruded from the kit file", spec.people?.some((p) => p.src) && "speaker photos as uploaded"].filter(Boolean).join("; ");
    const checks: Check[] = [
      logoCheck(kit, ground),
      clearSpaceCheck(kit, textRects, clear, qrRect),
      { name: "Color accuracy", pass: true, onFail: "discard", detail: `brand areas use exact kit values${usesSignal ? "; gain and loss in signal green or red, tuned to pass contrast" : ""}${extras ? `; ${extras}` : ""}` },
      { name: "Text contrast", pass: worst >= kit.rules.minTextContrast, onFail: "scrim", detail: `${worst.toFixed(2)}:1 worst case over any pixel, on a ${Math.round(alpha * 100)}% kit-ground panel (kit minimum ${kit.rules.minTextContrast}:1)` },
      safeAreaCheck(safe, logo, contentRect, qrRect),
      { name: "Text limits", pass: spec.hero.length <= f.maxChars, onFail: "discard", detail: `figure ${spec.hero.length}/${f.maxChars} characters; every line fits its box at ${Math.round(Math.min(...texts.map((t) => t.size)))} px or more` },
    ];
    const rounded = layers.map((x): Layer => x.type === "fill" || x.type === "logo" || x.type === "qr" || x.type === "path" || x.type === "image" ? { ...x, rect: round(x.rect) } as Layer : x);
    return { id: `${f.id}-${variant}-${seed}`, variant, format: f.id, width: W, height: H, ground, usesBackground: true, layers: rounded, safe: round(safe), logoClear: round(clear), checks, pass: checks.every((x) => x.pass) };
  }
  return null;
}

/**
 * How a card looks (update 33), for any card type: a glass or solid panel, grain, a ticker tape of its own words, a
 * badge, and a picture (the 3D logo) for cards with no chart or rows. Everything in kit colors and held to the checks.
 * `scene`: the address of the kit's scene as a picture (shader-scene.ts), for the card whose numbers stand beside it.
 */
export type CardStyle = { panel: "glass" | "solid"; grain: boolean; ticker: boolean; sticker: string | null; art: { src: string; aspect: number } | null; scene: string | null };
export const DEFAULT_STYLE: CardStyle = { panel: "glass", grain: false, ticker: false, sticker: null, art: null, scene: null };

/** A solid signal block and the kit color (ground or text) that reads on it, darkest-first until one passes. */
export function signalBlock(kit: Kit, s: Signal): { fill: string; ink: string } | null {
  const { text, ground } = textPair(kit);
  const dark = luminance(hexToRgb(ground)) < 0.3;
  for (const fill of (s === "gain" ? GAIN : LOSS)[dark ? "dark" : "light"]) {
    const ink = contrast(ground, fill) >= contrast(text, fill) ? ground : text;
    if (contrast(ink, fill) >= kit.rules.minTextContrast) return { fill, ink };
  }
  return null;
}

/**
 * Towers: the share card's picture when it has none. The trade's own price series from the chain (the card's line
 * chart) drawn as isometric towers on a floor, in the kit's accent and second color, the last tower in the signal
 * color under a glow, with a scatter of dots behind. Each tower is a ground-colored silhouette with its faces shaded
 * by opacity over it, so every face is a kit value and nothing shows through. Stays in `region`, clear of `avoid`.
 */
function towerLayers(c: Ctx, region: Rect, series: number[], gain: boolean, avoid: Rect | null, seed: number, flat: boolean): Layer[] {
  const extra = colorOf(c.kit, "extra");
  const a = c.accent ?? c.text, b = extra ?? a, sig = signalColor(c.kit, gain ? "gain" : "loss", 1) ?? a;
  const { x, y, w, h } = region, N = 6;
  // N values from the series, scaled to 0..1; a typed card's two prices become a straight run.
  const src = series.length >= 2 ? series : gain ? [0, 1] : [1, 0];
  const pick = Array.from({ length: N }, (_, i) => { const t = (i / (N - 1)) * (src.length - 1), j = Math.floor(t), r = t - j; return src[j] + ((src[Math.min(j + 1, src.length - 1)] ?? src[j]) - src[j]) * r; });
  const lo = Math.min(...pick), hi = Math.max(...pick), v = pick.map((p) => (hi > lo ? (p - lo) / (hi - lo) : 0.5));
  // In a wide card the towers climb away along the iso axis; in a story's short top band they stand in a row.
  const k = flat ? Math.min(w * 0.05, h * 0.11) : Math.min(w, h) * 0.055, d = k * 0.577, step = k * 2.15;
  const ax = step, ay = flat ? 0 : -step * 0.577;
  const bx0 = flat ? x + (w - step * (N - 1)) / 2 : x + w * 0.14 + k, by0 = y + h * (flat ? 0.86 : 0.84);
  // Towers whose foot would sit on the QR stand in the space above it instead.
  const onQr = avoid && Array.from({ length: N }, (_, i) => [bx0 + ax * i, by0 + ay * i]).some(([bx, by]) => bx + k > avoid.x && bx - k < avoid.x + avoid.w && by + d > avoid.y);
  if (onQr && avoid.y - k - y > h * 0.3) return towerLayers(c, { ...region, h: avoid.y - k - y }, series, gain, null, seed, flat);
  const lastBy = by0 + ay * (N - 1), room = lastBy - d - (y + h * 0.05);
  const tall = (i: number) => room * (0.2 + 0.8 * v[i]) * (flat ? 0.95 : 1);
  const P = (px: number, py: number) => `${f1(px)} ${f1(py)}`;
  const out: Layer[] = [];
  const radial = (cx: number, cy: number, dd: number, color: string, al: number): Layer => ({ type: "gradient", rect: { x: cx - dd / 2, y: cy - dd / 2, w: dd, h: dd }, color, dir: "r", stops: [[0, al], [0.4, al * 0.4], [0.75, al * 0.08], [1, 0]] });
  const lx = bx0 + ax * (N - 1), ltop = lastBy - tall(N - 1);
  out.push(radial(x + w * 0.5, y + h * 0.5, Math.min(w * 1.1, h * 1.3), a, 0.24), radial(lx, ltop, k * 9, sig, 0.34));
  let r = (seed * 9301 + 49297) % 233280;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 26; i++) {
    const px = x + w * (0.06 + rnd() * 0.9), py = y + h * (0.05 + rnd() * 0.9), pr = Math.max(1, k * (0.03 + rnd() * 0.07));
    if (avoid && px > avoid.x - k && py > avoid.y - k) continue;
    out.push({ ...circleLayer("Dot", px, py, pr, c.text, 0.16 + rnd() * 0.36), decor: true } as Layer);
  }
  // The floor: a plate under the towers, its edge a hairline.
  const ux = ax / step, uy = ay / step, m = k * 1.2;
  const f0 = [bx0 - ux * m, by0 - uy * m], f1p = [lx + ux * m, lastBy + uy * m];
  const fl = [[f0[0] - k * 1.5, f0[1] - d * 1.5], [f1p[0] - k * 1.5, f1p[1] - d * 1.5], [f1p[0] + k * 1.5, f1p[1] + d * 1.5], [f0[0] + k * 1.5, f0[1] + d * 1.5]];
  const fx = fl.map((p) => p[0]), fy = fl.map((p) => p[1]);
  out.push(pathLayer("Floor", `M${fl.map(([px, py]) => P(px, py)).join("L")}Z`, { x: Math.min(...fx), y: Math.min(...fy), w: Math.max(...fx) - Math.min(...fx), h: Math.max(...fy) - Math.min(...fy) }, { fill: a, opacity: 0.1, stroke: c.text, strokeWidth: Math.max(1, k * 0.04), decor: true }));
  // Back to front, so nearer towers cover farther ones.
  for (let i = N - 1; i >= 0; i--) {
    const bx = bx0 + ax * i, by = by0 + ay * i, ty = by - tall(i), col = i === N - 1 ? sig : i % 2 ? b : a;
    const rect = { x: bx - k, y: ty - d, w: 2 * k, h: by + d - (ty - d) };
    const face = (dd: string, fill: string, opacity: number) => pathLayer(`Tower ${i + 1}`, dd, rect, { fill, opacity, decor: true });
    out.push(
      face(`M${P(bx, ty - d)}L${P(bx + k, ty)}L${P(bx + k, by)}L${P(bx, by + d)}L${P(bx - k, by)}L${P(bx - k, ty)}Z`, c.ground, 1),
      face(`M${P(bx - k, ty)}L${P(bx, ty + d)}L${P(bx, by + d)}L${P(bx - k, by)}Z`, col, 0.78),
      face(`M${P(bx, ty + d)}L${P(bx + k, ty)}L${P(bx + k, by)}L${P(bx, by + d)}Z`, col, 0.52),
      face(`M${P(bx, ty - d)}L${P(bx + k, ty)}L${P(bx, ty + d)}L${P(bx - k, ty)}Z`, col, 1),
    );
  }
  return out;
}

/** Any card of numbers as label and value rows, for the scene card. Null for cards built around people, and for right-to-left words. */
function shareOf(spec: CardSpec): CardSpec["share"] {
  if (spec.share) return spec.share;
  if (spec.people?.length || isRtl([spec.kicker, spec.hero, spec.sub, spec.footer].join(" "))) return null;
  return { pair: spec.kicker, side: null, rows: spec.tiles ?? (spec.rows ?? []).map((r) => ({ label: `${r.rank}. ${r.who}`, value: r.value })) };
}

/**
 * The share card (update 40, art from update 42): one layout drawn the way DEX and CEX apps share a trade. The logo and
 * the kit's name, the pair with its side (Long 10x), the figure on a solid signal block, label and value rows with
 * hairlines, then the date, the proof line and the disclaimer, with the proof QR in the corner. The picture side is
 * the kit's own picture (the 3D logo) or the trade's price as towers over a glow; a story puts it on top. With `scene` any
 * card of numbers is laid out this way, next to the kit's scene in full view.
 */
function planShare(kit: Kit, f: Format, spec: CardSpec, seed: number, style: CardStyle, scene: string | null = null): Layout | null {
  const share = scene ? shareOf(spec) : spec.share;
  if (!share) return null;
  const W = f.width, H = f.height, u = Math.min(W, H) / 100;
  if (W / H > 2.2) return null; // banners have no room for the rows
  const safe: Rect = { x: W * f.safe.left, y: H * f.safe.top, w: W * (1 - f.safe.left - f.safe.right), h: H * (1 - f.safe.top - f.safe.bottom) };
  const tall = H / W > 1.3, wide = W / H > 1.5;
  // The smallest type, as Design reads it in the feed (design/checks minTextSize).
  const floor = Math.max(12, Math.ceil(Math.min(W, H) * 0.018));
  const { text, ground } = textPair(kit);
  const c: Ctx = { kit, f, u, text, ground, accent: colorOf(kit, "accent"), alpha: 1 };
  const block = (spec.heroSignal && signalBlock(kit, spec.heroSignal)) || opaquePair(c);
  if (!block) return null;
  const qr = qrPlanFor(kit, f, spec.proof.qr);
  const qrSide = qr ? qr.side : 0;
  const colW = tall ? safe.w : safe.w * (wide ? 0.5 : 0.6);
  const artX = safe.x + colW + u * (wide ? 7 : 5);
  const art: Rect = tall ? { x: 0, y: 0, w: W, h: scene ? H * (spec.share ? 0.3 : 0.42) : safe.y + safe.h * 0.12 } : { x: artX, y: 0, w: W - artX, h: H };
  const top = tall ? art.h + u * 5 : safe.y;

  for (let scale = 1; scale >= 0.6; scale -= 0.1) {
    const layers: Layer[] = [{ type: "background" }, { type: "fill", shape: "rect", rect: { x: 0, y: 0, w: W, h: H }, color: ground, opacity: 1, radius: 0 }];
    if (scene) {
      // The scene in full view; the kit's ground ends where the words do.
      const from = tall ? art.h - H * 0.1 : safe.x + colW + u, pic: Rect = tall ? { x: 0, y: 0, w: W, h: art.h } : { x: from, y: 0, w: W - from, h: H };
      layers.push({ type: "image", rect: pic, src: scene, radius: 0, opacity: 1 },
        { type: "gradient", rect: tall ? { x: 0, y: from, w: W, h: art.h - from } : { x: from - 2, y: 0, w: W * 0.2, h: H }, color: ground, dir: tall ? "y" : "x", stops: tall ? [[0, 0], [0.5, 0.5], [1, 1]] : [[0, 1], [0.25, 0.85], [0.6, 0.35], [1, 0]] });
    }
    if (style.grain) layers.push({ type: "image", rect: { x: 0, y: 0, w: W, h: H }, src: grainSrc(text, W, H, seed), radius: 0, opacity: 0.14 });
    if (scene) { /* the scene is the picture */ } else if (style.art) {
      const box = { x: art.x + u * 3, y: art.y + u * 3, w: art.w - u * 6, h: art.h - u * 6 };
      const k = Math.min(box.w / style.art.aspect, box.h), aw = k * style.art.aspect;
      layers.push({ type: "image", rect: { x: box.x + (box.w - aw) / 2, y: box.y + (box.h - k) / 2, w: aw, h: k }, src: style.art.src, radius: 0, opacity: 1 });
    } else layers.push(...towerLayers(c, art, spec.chart?.series ?? [], spec.heroSignal !== "loss", qr ? { x: safe.x + safe.w - qrSide, y: safe.y + safe.h - qrSide, w: qrSide, h: qrSide } : null, seed, tall));
    const texts: TextBlock[] = [];
    const onShape = new Map<TextBlock, string>();
    const add = (b: TextBlock | null, on?: string) => { if (!b) return false; texts.push(b); layers.push(textLayer(b)); if (on) onShape.set(b, on); return true; };

    // The logo and the kit's name.
    const logoH = u * (tall ? 7 : wide ? 6.4 : 5.6);
    let lw = logoH * kit.logo.aspect, lh = logoH;
    if (lw > colW * 0.4) [lw, lh] = [colW * 0.4, (colW * 0.4) / kit.logo.aspect];
    const cs = lh * kit.rules.logoClearSpace;
    const logo: Rect = { x: safe.x, y: top, w: lw, h: lh };
    const clear: Rect = { x: logo.x - cs, y: logo.y - cs, w: lw + 2 * cs, h: lh + 2 * cs };
    layers.push({ type: "logo", rect: logo });
    const nSize = Math.max(floor, Math.min(lh * 0.62, u * 3.4));
    const nx = clear.x + clear.w + 2;
    if (scene && spec.partner) {
      const x = textAt(c, "×", { x: nx, y: logo.y + (lh - nSize * 1.2) / 2, w: nSize, h: nSize * 1.2 }, { size: nSize, min: floor, font: kit.type.text, weight: 600 });
      if (!add(x)) return null;
      const px = x!.box.x + x!.box.w + cs, pw = Math.min(lh * spec.partner.aspect, safe.x + colW - px);
      layers.push({ type: "image", rect: { x: px, y: logo.y + (lh - pw / spec.partner.aspect) / 2, w: pw, h: pw / spec.partner.aspect }, src: spec.partner.src, radius: 0, opacity: 1 });
    } else if (!add(textAt(c, kit.name, { x: nx, y: logo.y + (lh - nSize * 1.2) / 2, w: safe.x + colW - nx, h: nSize * 1.2 }, { size: nSize, min: floor, font: kit.type.text, weight: 600 }))) return null;
    let y = clear.y + clear.h + u * (wide ? 3.4 : 2.4) * scale;

    // The pair, and its side as an outlined chip.
    const pSize = u * (tall ? 6.6 : wide ? 6.2 : 5.2) * scale;
    const pair = textAt(c, share.pair, { x: safe.x, y, w: colW * (share.side ? 0.66 : 1), h: pSize * 1.2 }, { size: pSize, min: Math.max(floor, pSize * 0.6), font: kit.type.display, weight: 700, ls: -0.02 });
    if (!add(pair)) continue;
    if (share.side) {
      // A solid pill (not an outline): Design measures text on a fill, but not on a path it keeps as a picture.
      const pill = (share.side.signal && signalBlock(kit, share.side.signal)) || block;
      const cSize = Math.max(floor, u * 2.4 * scale), chipH = cSize * 2.1, label = share.side.label.toUpperCase();
      const chip: Rect = { x: pair!.box.x + pair!.box.w + u * 2, y: pair!.box.y + (pair!.box.h - chipH) / 2, w: measure(label, cSize, kit.type.text, 0.08) + chipH, h: chipH };
      if (chip.x + chip.w > safe.x + colW) continue;
      layers.push({ type: "fill", shape: "rect", rect: chip, color: pill.fill, opacity: 1, radius: chipH / 2, ...(share.side.signal ? { signal: share.side.signal } : {}) });
      if (!add(textAt(c, label, { x: chip.x + chipH / 2, y: chip.y + (chipH - cSize * 1.2) / 2, w: chip.w - chipH + 2, h: cSize * 1.2 }, { size: cSize, min: cSize, font: kit.type.text, weight: 800, ls: 0.08, color: pill.ink }), pill.fill)) continue;
    }
    y = pair!.box.y + pair!.box.h + u * 2 * scale;

    // The figure on a solid block.
    const hSize = u * (tall ? 17 : wide ? 16.5 : 14) * scale, padX = u * 2.6, padY = u * (wide ? 2.2 : 1.8);
    // Heavy display faces run wider than the measured advance: keep a tenth of the block free.
    const heroOn = (lines: 1 | 2) => textAt(c, spec.hero, { x: safe.x + padX, y: y + padY, w: (colW - 2 * padX) * 0.9, h: hSize * (lines === 2 ? 1.5 : 1) }, { size: hSize * (lines === 2 ? 0.72 : 1), lines, min: hSize * (lines === 2 ? 0.4 : 0.6), font: kit.type.display, weight: 800, ls: -0.035, role: "headline", color: block.ink });
    const hero = (spec.heroLines === 2 && scene ? null : heroOn(1)) ?? (scene ? heroOn(2) : null);
    if (!hero) continue;
    const blockRect: Rect = { x: safe.x, y, w: colW, h: hero.box.h + 2 * padY };
    layers.push({ type: "fill", shape: "rect", rect: blockRect, color: block.fill, opacity: 1, radius: u * 0.6, ...(spec.heroSignal ? { signal: spec.heroSignal } : {}) });
    add(hero, block.fill);
    y = blockRect.y + blockRect.h + u * 2.6 * scale;

    if (scene && spec.sub && !spec.share) {
      const sub = textAt(c, spec.sub, { x: safe.x, y, w: colW, h: u * 5.4 * scale }, { size: u * 4.4 * scale, min: Math.max(floor, u * 2.6 * scale), font: kit.type.text, weight: 600, role: "support", signal: spec.subSignal ?? null });
      if (!add(sub)) continue;
      y = sub!.box.y + sub!.box.h + u * 2.4 * scale;
    }

    // Label and value rows, values set right.
    const rSize = u * (tall ? 4.4 : wide ? 4 : 3.2) * scale, rowH = rSize * (wide ? 2 : 2.15);
    // A count is short and what it counts is not; a trade's rows are the other way round.
    const lab = spec.share ? 0.36 : 0.66;
    let ok = true;
    share.rows.forEach((r, i) => {
      if (!ok) return;
      const ry = y + i * rowH + (rowH - rSize * 1.2) / 2;
      const val = textAt(c, r.value, { x: safe.x + colW * lab, y: ry, w: colW * (1 - lab), h: rSize * 1.2 }, { size: rSize, min: Math.max(floor, rSize * 0.6), font: kit.type.display, weight: 700, signal: r.signal ?? null });
      if (!val) { ok = false; return; }
      const shift = safe.x + colW - (val.box.x + val.box.w);
      val.lines = val.lines.map((l) => ({ ...l, x: l.x + shift }));
      val.box = { ...val.box, x: val.box.x + shift };
      ok = add(textAt(c, r.label, { x: safe.x, y: ry, w: colW * (lab - 0.02), h: rSize * 1.2 }, { size: Math.min(rSize, val.size), min: floor, font: kit.type.text, weight: 500 })) && add(val);
      if (i < share.rows.length - 1) layers.push(pathLayer("Row rule", `M${f1(safe.x)} ${f1(y + (i + 1) * rowH)}H${f1(safe.x + colW)}`, { x: safe.x, y: y + (i + 1) * rowH - 1, w: colW, h: 2 }, { stroke: text, strokeWidth: Math.max(1, u * 0.12), opacity: 0.16, decor: true }));
    });
    if (!ok) continue;
    y += share.rows.length * rowH;

    // Bottom: date, proof line and disclaimer; the QR in the corner (on the picture side, except in a story).
    const leftW = tall && qr ? colW - qrSide - u * 2.5 : colW;
    const lines = ([[spec.footer, Math.max(floor, u * 2.5 * Math.max(scale, 0.85)), 600, "support"], [spec.proof.line, Math.max(floor, u * 2.3 * Math.max(scale, 0.85)), 500, "proof"], [spec.disclaimer, Math.max(floor, u * 2.1 * Math.max(scale, 0.85)), 500, "proof"]] as const)
      .filter(([s]) => !!s) as unknown as [string, number, number, TextBlock["role"]][];
    // The proof line may take two lines rather than drop under the floor.
    const linesH = lines.reduce((h, [, size, , role], i) => h + size * 1.2 * (i === 1 && role === "proof" ? 2 : 1) + u * 0.7, 0);
    const bottom = safe.y + safe.h;
    const left = bottom - Math.max(linesH, tall ? qrSide : 0) - y - u * 2;
    if (left < 0) continue;
    if (scene && !spec.share && spec.chart?.kind === "line" && left > u * 14) layers.push(...chartLayers(c, spec.chart, { x: safe.x, y: y + u * 2, w: colW, h: left - u * 2 }));
    let by = bottom;
    for (const [s, size, weight, role] of [...lines].reverse()) {
      if (s === NOT_CHECKED) {
        const own = selfReported(c, safe.x, by, leftW, size);
        if (!own) { ok = false; break; }
        layers.push(own.pill);
        add(own.words[0], text); add(own.words[1]);
        by -= size * SELF_H + u * 0.7;
        continue;
      }
      const two = s === spec.proof.line;
      const b = textAt(c, s, { x: safe.x, y: by - size * 1.2 * (two ? 2 : 1), w: leftW, h: size * 1.2 * (two ? 2 : 1) }, { size, min: floor, font: kit.type.text, weight, role, lines: two ? 2 : 1, valign: "bottom" });
      if (!add(b)) { ok = false; break; }
      by = b!.box.y - u * 0.7;
    }
    if (!ok) continue;
    const qrRect: Rect | null = qr ? { x: Math.floor(safe.x + safe.w - qrSide), y: Math.floor(bottom - qrSide), w: qrSide, h: qrSide } : null;
    if (qr && qrRect) layers.push({ type: "qr", rect: qrRect, data: qr.data, dark: qr.dark, light: qr.light });

    const textRects = texts.map((t) => t.box);
    const contentRect = union([logo, blockRect, ...textRects]);
    const worst = Math.min(...texts.map((t) => contrast(t.color, onShape.get(t) ?? ground)));
    const checks: Check[] = [
      logoCheck(kit, ground),
      clearSpaceCheck(kit, textRects, clear, qrRect),
      { name: "Color accuracy", pass: true, onFail: "discard", detail: `ground, ${scene ? "scene" : "towers"} and type use ${scene ? "the kit's colors" : "exact kit values"}${spec.heroSignal ? "; the figure block and gains or losses in signal green or red, tuned to pass contrast" : ""}${style.art ? "; the 3D logo extruded from the kit file" : ""}` },
      { name: "Text contrast", pass: worst >= kit.rules.minTextContrast, onFail: "scrim", detail: `${worst.toFixed(2)}:1 worst case, on the kit ground or the figure block (kit minimum ${kit.rules.minTextContrast}:1)` },
      safeAreaCheck(safe, logo, contentRect, qrRect),
      { name: "Text limits", pass: spec.hero.length <= f.maxChars, onFail: "discard", detail: `figure ${spec.hero.length}/${f.maxChars} characters; every line fits its box at ${Math.round(Math.min(...texts.map((t) => t.size)))} px or more` },
    ];
    const rounded = layers.map((x): Layer => x.type === "fill" || x.type === "logo" || x.type === "qr" || x.type === "path" || x.type === "image" ? { ...x, rect: round(x.rect) } as Layer : x);
    return { id: `${f.id}-${scene ? "scene" : "share"}-${seed}`, variant: scene ? "scene" : "share", format: f.id, width: W, height: H, ground, usesBackground: !scene, layers: rounded, safe: round(safe), logoClear: round(clear), checks, pass: checks.every((x) => x.pass) };
  }
  return null;
}

/** What a card says, as a headline and a line under it: for its alt text and captions. */
export function cardWords(spec: CardSpec): { headline: string; support: string | null } {
  const rest = [spec.sub, ...(spec.share?.rows ?? spec.tiles ?? []).map((t) => `${t.label} ${t.value}`), ...(spec.rows ?? []).map((r) => `${r.rank}. ${r.who} ${r.value}`), ...(spec.people ?? []).map((p) => p.name), spec.footer, spec.proof.line === NOT_CHECKED ? (spec.badge ? `${spec.badge.label}, ${spec.badge.line}` : "Self-reported, not checked onchain") : spec.proof.qr && "With a QR code to the proof page"].filter(Boolean).join(", ");
  return { headline: `${spec.kicker}: ${spec.hero}`, support: rest || null };
}

/** A card's variants for a format: the numbers beside the kit's scene (when there is one), the share card (a PnL), the classic card (the story card in 9:16) and the big-number poster. */
export function planCard(kit: Kit, f: Format, spec: CardSpec, seed = 1, style: Partial<CardStyle> = {}): Layout[] {
  if (!f.text) return [];
  const tall = f.height / f.width > 1.3;
  const variants: Variant[] = [tall ? "story" : "card", "poster"];
  const st = { ...DEFAULT_STYLE, ...style };
  const share = spec.share ? planShare(kit, f, spec, seed, st) : null;
  const beside = st.scene ? planShare(kit, f, spec, seed, st, st.scene) : null;
  return [beside, share, ...variants.map((v) => planOne(kit, f, spec, v, seed, st))].filter((l): l is Layout => l !== null);
}

export const contrastOf = (a: string, b: string) => contrast(a, b);
