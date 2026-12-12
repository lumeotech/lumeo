import { contrast } from "./color.ts";
import { planCard, type CardSpec } from "./cards.ts";
import { formatById, type FormatId } from "./formats.ts";
import { palette, textPair, type ColorRole, type FontKey, type Kit } from "./kit.ts";
import { planLayouts, type BgStyle, type Layout, type Rect } from "./layout.ts";
import { parseAnnouncement } from "./parse.ts";
import { markPattern, PATTERN_LABEL, PATTERN_PRESETS } from "./pattern.ts";
import { SIGNAL_BLACK, SIGNAL_WHITE, signalColors, signalPairs } from "./signal.ts";

/**
 * Auto brand sheet: one page that shows a kit as an identity system. The logo on a construction grid with its clear
 * space and minimum size, the palette with its monochrome + one signal color view, the type, the logo pattern and a
 * few applications made by the real planners. Pure: this returns what goes where, the browser draws it
 * (components/brand-sheet.ts) as PNG and PDF. Everything is in kit colors except the monochrome view's black,
 * white and grey; the logo is only ever placed whole.
 */
export const SHEET_W = 2400;
export const SHEET_H = 1700;
/** The smallest the logo is shown on screen when the kit sets no minimum of its own. */
export const MIN_LOGO_PX = 24;
export const FONT_NAME: Record<FontKey, string> = { display: "Bricolage Grotesque", text: "Instrument Sans", mono: "JetBrains Mono" };

export type SheetBox = { rect: Rect; color: string; alpha: number; radius: number; stroke?: boolean };
export type SheetLine = { x1: number; y1: number; x2: number; y2: number; color: string; alpha: number; width: number; dash?: number };
export type SheetText = { text: string; x: number; y: number; size: number; font: FontKey; weight: number; color: string; alpha: number; anchor: "start" | "middle" | "end" };
/** A layout drawn scaled into `rect` (clipped to it): a pattern swatch or an application. */
export type SheetScene = { name: string; rect: Rect; layout: Layout; style: BgStyle | null; palette: string[] };
export type SheetPlan = {
  width: number; height: number; ground: string; ink: string;
  boxes: SheetBox[]; lines: SheetLine[]; texts: SheetText[]; logos: Rect[]; scenes: SheetScene[];
  /** The construction: the logo, its clear-space box and the clear space x in pixels. */
  construction: { logo: Rect; clear: Rect; x: number };
  /** The logo at its minimum size, and how that minimum is stated. */
  minimum: { rect: Rect; label: string };
  signal: { colors: string[]; pairs: { fg: string; bg: string; ratio: number }[] };
};

const ROLE_LABEL: Record<ColorRole, string> = { ground: "Background", accent: "Primary", text: "Text", extra: "Accent" };
const r1 = (v: number) => Math.round(v * 10) / 10;
/** Black or white, whichever reads better on `bg`. */
const inkOn = (bg: string) => (contrast(SIGNAL_BLACK, bg) >= contrast(SIGNAL_WHITE, bg) ? SIGNAL_BLACK : SIGNAL_WHITE);
const fraction = (c: number) => (c === 0.5 ? "½" : c === 0.25 ? "¼" : String(c));

/** The kit with the Signal palette in its colors (black ground, the accent, white text, grey). */
export function signalKit(kit: Kit): Kit {
  const accent = kit.colors.find((c) => c.role === "accent")?.value ?? kit.colors[0].value;
  const roles: ColorRole[] = ["ground", "accent", "text", "extra"];
  return { ...kit, name: kit.name, colors: signalColors(accent, kit.rules.minTextContrast).map((value, i) => ({ role: roles[i], value })) };
}

/** A whole-sheet layout of one scene's own size (a pattern swatch has no plan of its own, only layers). */
const swatch = (layers: Layout["layers"], w: number, h: number, ground: string): Layout => ({
  id: "swatch", variant: "mark", format: "square", width: w, height: h, ground, usesBackground: false, layers,
  safe: { x: 0, y: 0, w, h }, logoClear: { x: 0, y: 0, w: 0, h: 0 }, checks: [], pass: true,
});

/** The applications: real plans from the kit (and one in the Signal palette), each on a pattern background. */
export function sheetApplications(kit: Kit): { name: string; layout: Layout; style: BgStyle; palette: string[] }[] {
  const f = (id: FormatId) => formatById(id)!;
  const sig = signalKit(kit);
  const spec = (k: Kit, hero: string, sub: string): CardSpec => ({ kicker: `${k.name.toUpperCase()} · COMMUNITY`, hero, sub, proof: { line: "", qr: null } });
  const post = planLayouts(kit, f("post-16x9"), parseAnnouncement("Version 2.0 is live: exports are 40% faster"), 1).find((l) => l.pass);
  const poster = planCard(kit, f("square"), spec(kit, "GM", "every post on brand, checked before it ships"), 1).find((l) => l.variant === "poster" && l.pass);
  const story = planCard(sig, f("story"), spec(sig, "Live", "the new release is out today"), 1).find((l) => l.pass);
  const banner = planLayouts(kit, f("x-banner"), parseAnnouncement(`${kit.name}: on brand, every day`), 1).find((l) => l.pass);
  const out: { name: string; layout: Layout | undefined; style: BgStyle; palette: string[] }[] = [
    { name: "Post", layout: post, style: "mark-tile", palette: palette(kit) },
    { name: "Poster card", layout: poster, style: "mark-giant", palette: palette(kit) },
    { name: "Story · Signal", layout: story, style: "mark-posneg", palette: palette(sig) },
    { name: "X banner", layout: banner, style: "mark-closeup", palette: palette(kit) },
  ];
  return out.filter((a): a is { name: string; layout: Layout; style: BgStyle; palette: string[] } => !!a.layout);
}

export function brandSheet(kit: Kit, seed = 1): SheetPlan {
  const W = SHEET_W, H = SHEET_H, M = 80, G = 32, colW = (W - 2 * M - 11 * G) / 12;
  const col = (from: number, span: number) => ({ x: M + from * (colW + G), w: span * colW + (span - 1) * G });
  const { text: ink, ground } = textPair(kit);
  const accent = kit.colors.find((c) => c.role === "accent")?.value ?? ink;
  const pal = palette(kit);
  const boxes: SheetBox[] = [], lines: SheetLine[] = [], texts: SheetText[] = [], logos: Rect[] = [], scenes: SheetScene[] = [];
  const t = (text: string, x: number, y: number, size: number, o: Partial<SheetText> = {}) =>
    texts.push({ text, x: r1(x), y: r1(y), size, font: "text", weight: 500, color: ink, alpha: 1, anchor: "start", ...o });
  const label = (text: string, x: number, y: number, o: Partial<SheetText> = {}) => t(text.toUpperCase(), x, y, 17, { font: "mono", alpha: 0.62, ...o });
  const panel = (n: string, title: string, x: number, y: number, w: number, h: number) => {
    boxes.push({ rect: { x, y, w, h }, color: ink, alpha: 0.045, radius: 20 });
    label(`${n}  ${title}`, x + 28, y + 46);
  };

  // Header.
  t(kit.name, M, M + 58, 64, { font: kit.type.display, weight: 800 });
  label("Identity sheet", W - M, M + 22, { anchor: "end" });
  label("Made with Lumeo", W - M, M + 56, { anchor: "end" });
  lines.push({ x1: M, y1: M + 92, x2: W - M, y2: M + 92, color: ink, alpha: 0.18, width: 2 });

  // 01 Logo construction: the mark on a grid of quarter logo heights, the clear space dashed around it.
  const A = { y: 196, h: 600 }, a1 = col(0, 5), a2 = col(5, 7);
  panel("01", "Logo construction", a1.x, A.y, a1.w, A.h);
  const c = kit.rules.logoClearSpace, aspect = kit.logo.aspect;
  const room = A.h - 70 - 28 - 40;
  const lh = Math.min(room / (1 + 2 * c), 560 / (aspect + 2 * c));
  const lw = lh * aspect, x = lh * c;
  const clear: Rect = { x: a1.x + 48, y: A.y + 70 + (A.h - 70 - 28 - (lh + 2 * x)) / 2, w: lw + 2 * x, h: lh + 2 * x };
  const logo: Rect = { x: clear.x + x, y: clear.y + x, w: lw, h: lh };
  const step = lh / 4;
  for (let gx = clear.x; gx <= clear.x + clear.w + 0.01; gx += step) lines.push({ x1: gx, y1: clear.y, x2: gx, y2: clear.y + clear.h, color: ink, alpha: 0.12, width: 1.5 });
  for (let gy = clear.y; gy <= clear.y + clear.h + 0.01; gy += step) lines.push({ x1: clear.x, y1: gy, x2: clear.x + clear.w, y2: gy, color: ink, alpha: 0.12, width: 1.5 });
  const rect = (r: Rect, color: string, alpha: number, width: number, dash?: number) => {
    const e = [[r.x, r.y, r.x + r.w, r.y], [r.x + r.w, r.y, r.x + r.w, r.y + r.h], [r.x, r.y + r.h, r.x + r.w, r.y + r.h], [r.x, r.y, r.x, r.y + r.h]];
    for (const [x1, y1, x2, y2] of e) lines.push({ x1, y1, x2, y2, color, alpha, width, dash });
  };
  rect(clear, accent, 1, 3, 14);
  rect(logo, ink, 0.4, 2);
  logos.push(logo);
  // The x markers: across the gap above the logo and to its left.
  lines.push({ x1: logo.x + lw / 2, y1: clear.y, x2: logo.x + lw / 2, y2: logo.y, color: accent, alpha: 1, width: 3 });
  lines.push({ x1: clear.x, y1: logo.y + lh / 2, x2: logo.x, y2: logo.y + lh / 2, color: accent, alpha: 1, width: 3 });
  t("x", logo.x + lw / 2 + 12, clear.y + x / 2 + 9, 26, { font: "mono", color: accent, weight: 600 });
  t("x", clear.x + x / 2, logo.y + lh / 2 - 14, 26, { font: "mono", color: accent, weight: 600, anchor: "middle" });
  const side = clear.x + clear.w + 56;
  label("Clear space", side, A.y + 120);
  t(`x = ${fraction(c)} logo height`, side, A.y + 162, 30, { font: kit.type.display, weight: 700 });
  t("Nothing else enters the dashed box.", side, A.y + 200, 20, { alpha: 0.7 });
  label("Grid", side, A.y + 262);
  t("¼ logo height", side, A.y + 304, 30, { font: kit.type.display, weight: 700 });
  label("Minimum size", side, A.y + 366);
  const own = kit.rules.own?.minLogo ?? 0;
  const minLabel = own > 0 ? `${own}% of a post's width` : `${MIN_LOGO_PX} px tall on screen`;
  const minH = MIN_LOGO_PX, minimum: Rect = { x: side, y: A.y + 392, w: minH * aspect, h: minH };
  logos.push(minimum);
  lines.push({ x1: side - 10, y1: minimum.y, x2: side - 10, y2: minimum.y + minH, color: accent, alpha: 1, width: 2 });
  t(minLabel, side + minimum.w + 16, minimum.y + minH - 4, 22, { weight: 600 });
  t("Whole mark only: never redrawn,", side, A.y + 480, 20, { alpha: 0.7 });
  t("stretched or recolored.", side, A.y + 508, 20, { alpha: 0.7 });

  // 02 Palette: the kit's colors, then the monochrome + one signal color view.
  panel("02", "Palette", a2.x, A.y, a2.w, A.h);
  const inner = { x: a2.x + 28, w: a2.w - 56 };
  const n = kit.colors.length, sw = (inner.w - (n - 1) * 16) / n;
  kit.colors.forEach((k, i) => {
    const r: Rect = { x: inner.x + i * (sw + 16), y: A.y + 72, w: sw, h: 300 };
    const on = inkOn(k.value);
    boxes.push({ rect: r, color: k.value, alpha: 1, radius: 14 });
    if (contrast(k.value, ground) < 1.15) boxes.push({ rect: r, color: ink, alpha: 0.25, radius: 14, stroke: true });
    t(ROLE_LABEL[k.role].toUpperCase(), r.x + 22, r.y + 40, 17, { font: "mono", color: on, alpha: 0.75 });
    t(k.value.toUpperCase(), r.x + 22, r.y + r.h - 60, 36, { font: kit.type.display, weight: 700, color: on });
    t(k.role === "ground" ? "the ground" : `${contrast(k.value, ground).toFixed(1)}:1 on the ground`, r.x + 22, r.y + r.h - 24, 18, { font: "mono", color: on, alpha: 0.75 });
  });
  const sig = signalKit(kit), sc = sig.colors.map((x) => x.value), pairs = signalPairs(sc);
  label("Monochrome + one signal color", inner.x, A.y + 430);
  const strip = { y: A.y + 452, h: A.h - 452 - 28 };
  const shares: [string, number, string][] = [[sc[0], 0.34, "Black · ground"], [sc[3], 0.14, "Grey"], [sc[2], 0.3, "White"], [sc[1], 0.22, "Signal"]];
  let sx = inner.x;
  for (const [color, share, name] of shares) {
    const w = inner.w * share, on = inkOn(color);
    boxes.push({ rect: { x: sx, y: strip.y, w, h: strip.h }, color, alpha: 1, radius: 0 });
    t(name.toUpperCase(), sx + 18, strip.y + 34, 16, { font: "mono", color: on, alpha: 0.75 });
    t(color, sx + 18, strip.y + strip.h - 46, 22, { font: "mono", weight: 600, color: on });
    t(color === sc[0] ? "every pair passes" : `${contrast(color, sc[0]).toFixed(1)}:1 on black`, sx + 18, strip.y + strip.h - 18, 16, { font: "mono", color: on, alpha: 0.75 });
    sx += w;
  }
  boxes.push({ rect: { x: inner.x, y: strip.y, w: inner.w, h: strip.h }, color: ink, alpha: 0.25, radius: 0, stroke: true });

  // 03 Type.
  const B = { y: 828, h: 376 }, b1 = col(0, 4), b2 = col(4, 8);
  panel("03", "Type", b1.x, B.y, b1.w, B.h);
  t("Aa", b1.x + 28, B.y + 222, 170, { font: kit.type.display, weight: 800 });
  t(FONT_NAME[kit.type.display], b1.x + 300, B.y + 120, 28, { font: kit.type.display, weight: 700 });
  t("Headlines · 800", b1.x + 300, B.y + 152, 17, { font: "mono", alpha: 0.62 });
  t(FONT_NAME[kit.type.text], b1.x + 300, B.y + 206, 28, { font: kit.type.text, weight: 600 });
  t("Body · 500", b1.x + 300, B.y + 238, 17, { font: "mono", alpha: 0.62 });
  t("ABCDEFGHIJKLMNOPQRSTUVWXYZ", b1.x + 28, B.y + 288, 30, { font: kit.type.display, weight: 700 });
  t("abcdefghijklmnopqrstuvwxyz 0123456789", b1.x + 28, B.y + 324, 24, { font: kit.type.text });
  t("Every post on brand, checked before it ships.", b1.x + 28, B.y + 354, 20, { font: kit.type.text, alpha: 0.7 });

  // 04 Pattern: the four presets at full strength.
  panel("04", "Pattern from the logo", b2.x, B.y, b2.w, B.h);
  const pw = (b2.w - 56 - 3 * 16) / 4, ph = B.h - 72 - 28 - 34;
  PATTERN_PRESETS.forEach((p, i) => {
    const r: Rect = { x: b2.x + 28 + i * (pw + 16), y: B.y + 66, w: pw, h: ph };
    scenes.push({ name: PATTERN_LABEL[p], rect: r, layout: swatch(markPattern(pal, Math.round(pw), Math.round(ph), seed + i, p, false), Math.round(pw), Math.round(ph), ground), style: null, palette: pal });
    t(PATTERN_LABEL[p].toUpperCase(), r.x, r.y + r.h + 28, 16, { font: "mono", alpha: 0.62 });
  });

  // 05 Applications: real plans, scaled to one height and centred.
  const C = { y: 1236, h: H - 1236 - M };
  panel("05", "Applications", M, C.y, W - 2 * M, C.h);
  const apps = sheetApplications(kit), ah = C.h - 72 - 28 - 34, gap = 28;
  const widths = apps.map((a) => (a.layout.width / a.layout.height) * ah);
  const total = widths.reduce((s, w) => s + w, 0) + gap * (apps.length - 1);
  let ax = M + (W - 2 * M - total) / 2;
  apps.forEach((a, i) => {
    const r: Rect = { x: ax, y: C.y + 66, w: widths[i], h: ah };
    scenes.push({ name: a.name, rect: r, layout: a.layout, style: a.style, palette: a.palette });
    t(a.name.toUpperCase(), r.x, r.y + r.h + 28, 16, { font: "mono", alpha: 0.62 });
    ax += widths[i] + gap;
  });

  return {
    width: W, height: H, ground, ink, boxes, lines, texts, logos, scenes,
    construction: { logo, clear, x }, minimum: { rect: minimum, label: minLabel }, signal: { colors: sc, pairs },
  };
}

/**
 * A one-page PDF around one JPEG (the sheet drawn at full size): the page is the image's size in points at 150 dpi.
 * Hand-built, a few hundred bytes of PDF objects, so no PDF library ships to the browser.
 */
export function jpegPdf(jpeg: Uint8Array, width: number, height: number): Uint8Array {
  const pw = r1((width * 72) / 150), ph = r1((height * 72) / 150);
  const enc = new TextEncoder();
  const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  const parts: (string | Uint8Array)[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (p: string | Uint8Array) => { parts.push(p); size += typeof p === "string" ? enc.encode(p).length : p.length; };
  const obj = (id: number, body: (string | Uint8Array)[]) => { offsets[id] = size; push(`${id} 0 obj\n`); body.forEach(push); push("\nendobj\n"); };
  push("%PDF-1.4\n");
  obj(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
  obj(2, ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"]);
  obj(3, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`]);
  obj(4, [`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, "\nendstream"]);
  obj(5, [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`]);
  const xref = size;
  push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((i) => `${String(offsets[i]).padStart(10, "0")} 00000 n \n`).join("")}`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { const b = typeof p === "string" ? enc.encode(p) : p; out.set(b, at); at += b.length; }
  return out;
}
