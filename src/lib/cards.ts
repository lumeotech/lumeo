import { contrast, hexToRgb, luminance, worstContrastOnScrim } from "./color.ts";
import type { Format } from "./formats.ts";
import { colorOf, textPair, type FontKey, type Kit } from "./kit.ts";
import { clearSpaceCheck, fit, measure, qrPlanFor, safeAreaCheck, type Check, type Layer, type Layout, type PathLayer, type Rect, type TextBlock, type Variant } from "./layout.ts";

/**
 * Card types (updates 31–33): cards built around data and graphics, not only a headline. A card is described by a
 * CardSpec (a kicker, one big figure, an optional line under it, a chart, stat tiles or ranked rows, a footer, the
 * proof line and QR, a disclaimer) and composed here into the same Layout as every other visual: vector layers in
 * kit colors on the kit's background, drawn the same way in the preview, the PNG and Design, and held to the same six
 * checks. Pure and deterministic, so it is tested directly.
 */

export const CARD_TYPES = ["announcement", "pnl", "milestone", "stats", "recap", "leaderboard", "countdown", "partnership"] as const;
export type CardType = (typeof CARD_TYPES)[number];
export const CARD_LABEL: Record<CardType, string> = {
  announcement: "Announcement", pnl: "PnL", milestone: "Milestone", stats: "Stats", recap: "Recap", leaderboard: "Leaderboard", countdown: "Countdown", partnership: "Partnership",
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
  /** The proof line (always shown: "Checked on …" with a QR, or "Not checked onchain …" without one). */
  proof: { line: string; qr: string | null };
  disclaimer?: string | null;
};

const PANEL_ALPHA = 0.86;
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
    const h = Math.max(r.h * 0.03, (Math.max(0, v) / hi) * r.h), x = r.x + i * (w + gap) + gap / 2, y = r.y + r.h - h, rr = Math.min(w / 2, h / 2, w * 0.25);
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

function textAt(c: Ctx, s: string, box: Rect, o: { size: number; min: number; font: FontKey; weight: number; ls?: number; lines?: number; anchor?: "start" | "middle"; color?: string; role?: TextBlock["role"]; signal?: Signal | null; valign?: "top" | "bottom" }): TextBlock | null {
  const ls = o.ls ?? 0;
  const got = fit(s, box, { start: o.size, min: o.min, maxLines: o.lines ?? 1, lh: o.role === "headline" ? 1.0 : 1.2, font: o.font, ls });
  if (!got) return null;
  const size = got.size, h = got.lines.length * size * (o.role === "headline" ? 1.0 : 1.2);
  const anchor = o.anchor ?? "start";
  const x = anchor === "middle" ? box.x + box.w / 2 : box.x;
  const top = o.valign === "bottom" ? box.y + box.h - h : box.y;
  const w = Math.max(...got.lines.map((l) => measure(l, size, o.font, ls)));
  const color = (o.signal && signalColor(c.kit, o.signal, c.alpha)) || o.color || c.text;
  return {
    role: o.role ?? "support", font: o.font, weight: o.weight, size, letterSpacing: ls, color, anchor, ...(o.signal && color !== c.text ? { signal: o.signal } : {}),
    lines: got.lines.map((t, i) => ({ text: t, x, y: top + size * (o.role === "headline" ? i + 0.8 : i * 1.2 + 0.95) })),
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

/** Stat tiles in one row (or two rows of two on narrow cards): small label over a value. */
function tilesIn(c: Ctx, tiles: Tile[], area: Rect, scale: number): Placed | null {
  if (!tiles.length) return { layers: [], rect: { ...area, h: 0 }, texts: [] };
  const cols = area.w / c.u < 70 && tiles.length > 3 ? 2 : tiles.length;
  const rows = Math.ceil(tiles.length / cols), gap = c.u * 2.2;
  const w = (area.w - gap * (cols - 1)) / cols;
  const labelSize = Math.max(12, c.u * 2.5 * scale), valueSize = c.u * 5.2 * scale;
  const tileH = labelSize * 1.2 + c.u * 0.9 + valueSize * 1.05;
  const layers: Layer[] = [], texts: TextBlock[] = [];
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i], col = i % cols, row = Math.floor(i / cols);
    const x = area.x + col * (w + gap), y = area.y + row * (tileH + gap);
    const lab = textAt(c, `${t.label}${t.typed ? " *" : ""}`.toUpperCase(), { x, y, w, h: labelSize * 1.2 }, { size: labelSize, min: 12, font: c.kit.type.text, weight: 600, ls: 0.1 });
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

/**
 * One card variant. Top-down: logo, kicker, the big figure, the line under it, then the chart and the tiles or rows;
 * bottom-up: the disclaimer, the proof line (with the QR in the corner) and the footer. A plan that does not fit
 * is tried again smaller (down to 60%), then given up.
 */
function planOne(kit: Kit, f: Format, spec: CardSpec, variant: Variant, seed: number, extra: (c: Ctx, panel: Rect) => Layer[]): Layout | null {
  const W = f.width, H = f.height, u = Math.min(W, H) / 100;
  const safe: Rect = { x: W * f.safe.left, y: H * f.safe.top, w: W * (1 - f.safe.left - f.safe.right), h: H * (1 - f.safe.top - f.safe.bottom) };
  const wide = W / H > 1.5, tall = H / W > 1.3;
  const { text, ground } = textPair(kit);
  const accent = colorOf(kit, "accent");
  // The panel is the kit ground at 86% over the scene; opaque when some text color would not pass on the soft one.
  const colors = [text, ...[spec.heroSignal, spec.subSignal, spec.chart?.signal].filter(Boolean).map((s) => signalColor(kit, s as Signal) ?? text)];
  const alpha = colors.every((col) => worstContrastOnScrim(col, ground, PANEL_ALPHA) >= kit.rules.minTextContrast) ? PANEL_ALPHA : 1;
  const c: Ctx = { kit, f, u, text, ground, accent, alpha };
  const qr = qrPlanFor(kit, f, spec.proof.qr);

  for (let scale = 1; scale >= 0.6; scale -= 0.1) {
    const pad = u * (wide ? 4.4 : 5.2);
    const panel: Rect = { x: safe.x, y: safe.y, w: safe.w, h: safe.h };
    const inner: Rect = { x: panel.x + pad, y: panel.y + pad, w: panel.w - 2 * pad, h: panel.h - 2 * pad };
    const layers: Layer[] = [{ type: "background" }];
    layers.push({ type: "fill", shape: "rect", rect: panel, color: ground, opacity: alpha, radius: u * 3 });
    layers.push(pathLayer("Panel edge", roundRectPath(panel, u * 3), { x: panel.x - 2, y: panel.y - 2, w: panel.w + 4, h: panel.h + 4 }, { stroke: text, strokeWidth: Math.max(1.5, u * 0.18), opacity: 0.16, decor: true }));
    layers.push(...extra(c, panel));
    const texts: TextBlock[] = [];
    const add = (b: TextBlock | null) => { if (!b) return false; texts.push(b); layers.push(textLayer(b)); return true; };

    // Top block: logo, kicker, the figure, the line under it.
    const centered = variant === "poster";
    let y = inner.y;
    const logoH = u * (wide ? 9 : 8);
    let lw = logoH * kit.logo.aspect, lh = logoH;
    if (lw > inner.w * 0.4) [lw, lh] = [inner.w * 0.4, (inner.w * 0.4) / kit.logo.aspect];
    const logo: Rect = { x: centered ? inner.x + (inner.w - lw) / 2 : inner.x, y, w: lw, h: lh };
    const clear: Rect = { x: logo.x - lh * kit.rules.logoClearSpace, y: logo.y - lh * kit.rules.logoClearSpace, w: lw + 2 * lh * kit.rules.logoClearSpace, h: lh * (1 + 2 * kit.rules.logoClearSpace) };
    layers.push({ type: "logo", rect: logo });
    y = logo.y + lh + lh * kit.rules.logoClearSpace + u * 1.2;

    // Wide classic cards keep the chart (or the ranked rows) in a right column beside the figures.
    const side = wide && variant === "card" && (!!spec.chart || !!spec.rows?.length);
    const colW = side ? inner.w * 0.52 : inner.w;
    const anchor = centered ? "middle" : "start";
    const kickerColor = accent && worstContrastOnScrim(accent, ground, alpha) >= kit.rules.minTextContrast ? accent : text;
    const kSize = Math.max(13, u * 2.9 * scale);
    if (!add(textAt(c, spec.kicker.toUpperCase(), { x: inner.x, y, w: colW, h: kSize * 1.2 }, { size: kSize, min: 12, font: kit.type.text, weight: 700, ls: 0.14, anchor, color: kickerColor }))) continue;
    y += kSize * 1.2 + u * 1.4;
    // A card with ranked rows is about the rows: its hero ("Top 5") is set smaller.
    const heroK = spec.rows?.length ? 0.68 : 1;
    const heroStart = u * (centered ? (tall ? 24 : wide ? 20 : 22) : tall ? 20 : wide ? 16 : 17) * scale * heroK;
    const hero = textAt(c, spec.hero, { x: inner.x, y, w: colW, h: heroStart * (centered ? 2.05 : 1.05) }, { size: heroStart, min: Math.min(heroStart, u * 7 * scale), font: kit.type.display, weight: 800, ls: -0.035, lines: centered ? 2 : 1, anchor, role: "headline", signal: spec.heroSignal ?? null });
    if (!add(hero)) continue;
    y = hero!.box.y + hero!.box.h + u * 1.6;
    if (spec.sub) {
      const sSize = u * (tall ? 4.4 : 3.8) * scale;
      const sub = textAt(c, spec.sub, { x: inner.x, y, w: colW, h: sSize * 2.5 }, { size: sSize, min: Math.min(sSize, Math.max(13, u * 2.4)), font: kit.type.text, weight: 600, lines: 2, anchor, signal: spec.subSignal ?? null });
      if (!add(sub)) continue;
      y = sub!.box.y + sub!.box.h + u * 2.2;
    }

    // Bottom zone: the tiles, then footer, proof line and disclaimer, all left of the QR in the corner.
    const qrSide = qr ? qr.side : 0;
    const leftW = (side ? colW : inner.w) - (qr && !side ? qrSide + u * 2.5 : 0);
    const small = Math.max(12, u * 2.2 * Math.max(scale, 0.85));
    const lines = ([[spec.footer, Math.max(12, u * 2.6 * Math.max(scale, 0.85)), 600, "support"], [spec.proof.line, Math.max(12, u * 2.4 * Math.max(scale, 0.85)), 500, "proof"], [spec.disclaimer, small, 500, "proof"]] as const)
      .filter(([s]) => !!s) as unknown as [string, number, number, TextBlock["role"]][];
    const linesH = lines.reduce((h, [, size]) => h + size * 1.2 + u * 0.7, 0);
    const tileCols = spec.tiles?.length ? (leftW / u < 70 && spec.tiles.length > 3 ? 2 : spec.tiles.length) : 0;
    const tileRows = tileCols ? Math.ceil(spec.tiles!.length / tileCols) : 0;
    const tilesH = tileRows ? tileRows * (Math.max(12, u * 2.5 * scale) * 1.2 + u * 0.9 + u * 5.2 * scale * 1.05) + (tileRows - 1) * u * 2.2 : 0;
    const zoneH = Math.max(qr && !side ? qrSide : 0, tilesH + (tilesH ? u * 2.6 : 0) + linesH);
    const zoneTop = inner.y + inner.h - zoneH;
    if (zoneTop < y) continue;
    let by = inner.y + inner.h;
    let fits = true;
    for (const [s, size, weight, role] of [...lines].reverse()) {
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
    const qrRect: Rect | null = qr ? { x: Math.floor(inner.x + inner.w - qrSide), y: Math.floor(inner.y + inner.h - qrSide), w: qrSide, h: qrSide } : null;

    // Middle: ranked rows, then the chart in what is left above the bottom zone (or in the right column).
    const midEnd = zoneTop - u * 2.4;
    if (spec.rows?.length) {
      const rowsH = spec.rows.length * u * ROW_SIZE * scale * ROW_H;
      const at: Rect = side ? { x: inner.x + inner.w * 0.56, y: inner.y + u * 2, w: inner.w * 0.44, h: rowsH } : { x: inner.x, y, w: inner.w, h: rowsH };
      if (at.y + rowsH > (side ? (qrRect ? qrRect.y - u * 2 : inner.y + inner.h) : midEnd)) continue;
      const r = rowsIn(c, spec.rows, at, scale);
      if (!r) continue;
      layers.push(...r.layers); texts.push(...r.texts);
      if (!side) y += rowsH + u * 2;
    }
    if (spec.chart) {
      if (side && !spec.rows?.length) {
        const top = inner.y + u * 2, end = qrRect ? qrRect.y - u * 3 : inner.y + inner.h - u * 2;
        if (end - top < u * 10) continue;
        layers.push(...chartLayers(c, spec.chart, { x: inner.x + inner.w * 0.58, y: top, w: inner.w * 0.42, h: end - top }));
      } else {
        const h = Math.min(midEnd - y, (tall ? u * 44 : u * 26) * (centered ? 0.8 : 1));
        if (h < u * 7) continue;
        layers.push(...chartLayers(c, spec.chart, { x: inner.x, y: centered ? midEnd - h : y, w: inner.w, h }));
      }
    } else if (y > midEnd + u * 2.4) continue;
    if (qr && qrRect) layers.push({ type: "qr", rect: qrRect, data: qr.data, dark: qr.dark, light: qr.light });


    // The six checks, as for every visual.
    const textRects = texts.map((t) => t.box);
    const contentRect = union([logo, panel, ...textRects]);
    const worst = Math.min(...texts.map((t) => worstContrastOnScrim(t.color, ground, alpha)));
    const usesSignal = texts.some((t) => t.signal) || layers.some((l) => l.type === "path" && l.stroke && !kit.colors.some((k) => k.value.toUpperCase() === l.stroke!.toUpperCase()) && l.stroke !== text);
    const checks: Check[] = [
      { name: "Logo integrity", pass: true, onFail: "discard", detail: `kit file placed at its own ratio ${kit.logo.aspect.toFixed(2)}, not generated` },
      clearSpaceCheck(kit, textRects.filter((r) => r !== logo), clear, qrRect),
      { name: "Color accuracy", pass: true, onFail: "discard", detail: `brand areas use exact kit values${usesSignal ? "; gain and loss in signal green or red, tuned to pass contrast" : ""}` },
      { name: "Text contrast", pass: worst >= kit.rules.minTextContrast, onFail: "scrim", detail: `${worst.toFixed(2)}:1 worst case over any pixel, on a ${Math.round(alpha * 100)}% kit-ground panel (kit minimum ${kit.rules.minTextContrast}:1)` },
      safeAreaCheck(safe, logo, contentRect, qrRect),
      { name: "Text limits", pass: spec.hero.length <= f.maxChars, onFail: "discard", detail: `figure ${spec.hero.length}/${f.maxChars} characters; every line fits its box at ${Math.round(Math.min(...texts.map((t) => t.size)))} px or more` },
    ];
    const rounded = layers.map((x): Layer => x.type === "fill" || x.type === "logo" || x.type === "qr" ? { ...x, rect: round(x.rect) } : x.type === "path" ? { ...x, rect: round(x.rect) } : x);
    return { id: `${f.id}-${variant}-${seed}`, variant, format: f.id, width: W, height: H, ground, usesBackground: true, layers: rounded, safe: round(safe), logoClear: round(clear), checks, pass: checks.every((x) => x.pass) };
  }
  return null;
}

/** Extra graphic layers a card can carry (update 33: ticker tape, grain, stickers…), drawn between the panel and the content. */
export type CardExtras = (c: { kit: Kit; u: number; text: string; ground: string; accent: string | null }, panel: Rect) => Layer[];

/** A card's variants for a format: the classic card (the story card in 9:16) and the big-number poster. */
export function planCard(kit: Kit, f: Format, spec: CardSpec, seed = 1, extras?: CardExtras): Layout[] {
  if (!f.text) return [];
  const tall = f.height / f.width > 1.3;
  const variants: Variant[] = [tall ? "story" : "card", "poster"];
  return variants.map((v) => planOne(kit, f, spec, v, seed, extras ?? (() => []))).filter((l): l is Layout => l !== null);
}

export const contrastOf = (a: string, b: string) => contrast(a, b);
