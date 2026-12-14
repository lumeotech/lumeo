import { contrast, hexToRgb, luminance, worstContrastOnScrim, type RGB } from "./color.ts";
import type { Format } from "./formats.ts";
import { colorOf, textPair, type FontKey, type Kit, type LogoInk } from "./kit.ts";
import type { Parsed } from "./parse.ts";
import { withOwnRules } from "./own-rules.ts";
import { QUIET, qrFor } from "./qr.ts";
import { breakUnits, graphemes, isRtl, keepRules, scriptCharWidth, trackingFor, unspaced } from "./scripts.ts";
import { markPattern, type MarkPose, type PatternPreset } from "./pattern.ts";

/**
 * Layout engine: steps 2, 4 and 5 of the pipeline ("Plan", "Compose", "Check"). Given a kit, a format and the parsed
 * announcement it returns a few deterministic compositions. Logo and text are placed here, from the kit, as vector
 * layers on top of the generated background; the image model never draws them. The same plan is rendered to SVG for
 * the preview and to a canvas for the PNG download, so both show exactly the same thing.
 *
 * Text is measured with per-character width estimates rather than real font metrics, which keeps the engine pure and
 * deterministic (same input, same layout) at the cost of a few percent of slack.
 */

export type Rect = { x: number; y: number; w: number; h: number };
export type Line = { text: string; x: number; y: number };
export type TextBlock = {
  /**
   * proof: the small "Checked on Robinhood Chain" line under visuals made from a transaction. label: a template's
   * own type (the badge's kicker, the quote mark, the big number), placed by the engine and locked in the editor.
   */
  role: "headline" | "support" | "proof" | "label";
  /** Cards: a gain or loss figure in signal green or red (tuned per kit to pass contrast); Design keeps it. */
  signal?: "gain" | "loss";
  font: FontKey;
  weight: number;
  size: number;
  letterSpacing: number; // em
  color: string;
  anchor: "start" | "middle";
  /**
   * A right-to-left composition (update 34, Arabic): with anchor "start" every line sits flush right on box.x + box.w.
   * Each line's x stays the left edge the engine estimated, so a reader that ignores this still draws in the box.
   */
  dir?: "rtl";
  lines: Line[];
  box: Rect;
  /** Two or more colors swept across the words, left to right (the kit's accent into extra, update 37). */
  sweep?: string[];
};
/**
 * Effects of a Design layer (update 37): a turn about a pivot, a soft drop shadow and an outline, drawn the same way by
 * the SVG preview, the SVG export and the PNG canvas. Studio's own plans never set them.
 */
export type Fx = {
  rotate?: { deg: number; cx: number; cy: number };
  shadow?: { color: string; alpha: number; blur: number; dy: number };
  stroke?: { color: string; width: number; opacity: number };
};
/** A gradient of one color whose opacity changes along x or y; `stops` are [offset 0..1, opacity 0..1]. */
export type GradientLayer = { type: "gradient"; rect: Rect; color: string; dir: "x" | "y" | "r"; stops: [number, number][]; fx?: Fx };
export type Layer =
  | { type: "background" }
  | { type: "fill"; shape: "rect" | "circle"; rect: Rect; color: string; opacity: number; radius: number; user?: boolean; hidden?: boolean; fx?: Fx; sweep?: string[]; signal?: "gain" | "loss" }
  | GradientLayer
  /** `mark`: a tile of a logo pattern (backgrounds only), drawn contain-fit in its square cell with a whole-mark pose. */
  | { type: "logo"; rect: Rect; mark?: MarkPose }
  | QrLayer
  | ImageLayer
  | PathLayer
  | { type: "text"; block: TextBlock; hidden?: boolean; fx?: Fx };
/**
 * A vector graphic in kit colors (cards, update 31): a chart line, bars, a panel's edge, a badge shape. `d` is an SVG
 * path in layout pixels; `rect` bounds it (for checks, motion and the editor, where it becomes a placed graphic).
 */
export type PathLayer = { type: "path"; rect: Rect; d: string; fill: string | null; fillOpacity: number; stroke: string | null; strokeWidth: number; opacity: number; name: string; hidden?: boolean;
  /** A hairline that only frames other layers (a panel's edge): Design leaves it out, so it never counts as a picture under text. */
  decor?: boolean };
/** A placed picture (the design editor's image layers), drawn to cover its rect like CSS object-fit: cover. */
export type ImageLayer = { type: "image"; rect: Rect; src: string; radius: number; opacity: number; fx?: Fx };
/**
 * The proof QR on visuals made from a transaction: a tile in the kit's own text/ground pair (dark modules on the
 * lighter of the two) whose code opens the proof page. `rect` is the whole tile, quiet zone included; its side is a
 * whole number of modules. Placed by the engine and locked in the editor.
 */
export type QrLayer = { type: "qr"; rect: Rect; data: string; dark: string; light: string; hidden?: boolean };
export type Check = { name: string; pass: boolean; detail: string; onFail: "discard" | "re-plan" | "scrim" };
/** Studio layouts (stack to stat), the logo mark, the card types (card, poster, story) and a team's own template (mine, update 37). */
export type Variant = "stack" | "center" | "panel" | "float" | "badge" | "quote" | "stat" | "mark" | "card" | "poster" | "story" | "share" | "scene" | "mine";
/** The layouts a text format gets, in the order the engine plans them. */
export const TEXT_VARIANTS = ["stack", "center", "panel", "float", "badge", "quote", "stat"] as const;
export type TextVariant = (typeof TEXT_VARIANTS)[number];
export const VARIANT_LABEL: Record<Variant, string> = {
  stack: "Stack", center: "Center", panel: "Panel", float: "Floating card", badge: "Badge", quote: "Quote", stat: "Big number", mark: "Mark",
  card: "Card", poster: "Poster", story: "Story", share: "Share card", scene: "Beside your scene", mine: "Template",
};
export type Layout = {
  id: string;
  variant: Variant;
  format: Format["id"];
  width: number;
  height: number;
  ground: string;
  usesBackground: boolean;
  layers: Layer[];
  safe: Rect;
  logoClear: Rect;
  checks: Check[];
  pass: boolean;
};

/** A point turned by an effect's rotation (degrees about its pivot). */
export function turnPoint(x: number, y: number, r: Fx["rotate"]): [number, number] {
  if (!r || !r.deg) return [x, y];
  const t = (r.deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), dx = x - r.cx, dy = y - r.cy;
  return [r.cx + dx * c - dy * s, r.cy + dx * s + dy * c];
}

/** The axis-aligned box a turned rect covers (the rect itself when nothing turns). */
export function fxBounds(rect: Rect, fx: Fx | undefined): Rect {
  const r = fx?.rotate;
  if (!r || !r.deg) return rect;
  const pts = [[rect.x, rect.y], [rect.x + rect.w, rect.y], [rect.x, rect.y + rect.h], [rect.x + rect.w, rect.y + rect.h]].map(([x, y]) => turnPoint(x, y, r));
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

// ---- text measuring --------------------------------------------------------------------------------------------

function charWidth(ch: string, font: FontKey) {
  // Japanese, Chinese, Korean, Thai, Devanagari, Arabic and accented capitals (update 34) have their own estimates.
  const other = scriptCharWidth(ch);
  if (other !== null) return font === "mono" && other ? Math.max(other, 0.6) : other;
  if (font === "mono") return 0.6;
  if (ch === " ") return 0.26;
  if ("iljI.,:;'!|".includes(ch)) return 0.3;
  if ("mwMW@".includes(ch)) return 0.86;
  if (/[A-Z$]/.test(ch)) return 0.66;
  if (/[0-9]/.test(ch)) return 0.6;
  return 0.56;
}

/** Estimated advance width of `text` at `size` px, letter spacing in em. Errs on the wide side. */
export function measure(text: string, size: number, font: FontKey, letterSpacing = 0) {
  letterSpacing = trackingFor(text, letterSpacing); // never on Arabic, Devanagari or Thai, as the renderers draw them
  let w = 0;
  for (const ch of text) w += charWidth(ch, font);
  return (w * 1.04 + letterSpacing * Math.max(0, text.length - 1)) * size;
}

export function wrap(text: string, size: number, maxW: number, font: FontKey, ls = 0): string[] {
  if (unspaced(text)) return wrapUnits(text, size, maxW, font, ls);
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && measure(next, size, font, ls) > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Wrapping for Chinese, Japanese and Thai (update 34): a line may also break between the pieces breakUnits finds. */
function wrapUnits(text: string, size: number, maxW: number, font: FontKey, ls: number): string[] {
  const lines: string[] = [];
  let cur = "";
  const units = breakUnits(text);
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    // A Chinese, Japanese or Thai word wider than the line breaks between its letters (the line rules still hold).
    if (unspaced(u.t) && graphemes(u.t).length > 1 && measure(u.t, size, font, ls) > maxW) {
      units.splice(i, 1, ...keepRules(graphemes(u.t)).map((t, k) => ({ t, space: k === 0 && u.space })));
      if (units[i].t === u.t) { /* one piece the rules keep together: it stays whole */ } else { i--; continue; }
    }
    const next = cur ? `${cur}${u.space ? " " : ""}${u.t}` : u.t;
    if (cur && measure(next, size, font, ls) > maxW) {
      lines.push(cur);
      cur = u.t;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** A last line too short to stand alone: under 6 characters, or under 3 in scripts that pack a word into one or two. */
const isOrphan = (lines: string[]) => lines.length > 1 && [...lines[lines.length - 1]].length < (unspaced(lines[lines.length - 1]) ? 3 : 6);

/**
 * Largest size from `start` down to `min` at which the text wraps into `maxLines` lines inside the box. A wrap that
 * leaves one short word alone on the last line ("Dev burn / 03"), or cuts a Chinese, Japanese or Thai word in two, is
 * skipped while a smaller size still avoids it.
 */
export function fit(text: string, box: { w: number; h: number }, o: { start: number; min: number; maxLines: number; lh: number; font: FontKey; ls: number }) {
  let fallback: { size: number; lines: string[] } | null = null;
  const whole = unspaced(text) ? breakUnits(text).filter((u) => unspaced(u.t)) : [];
  for (let size = o.start; size >= o.min; size *= 0.95) {
    const lines = wrap(text, size, box.w, o.font, o.ls);
    const widest = Math.max(...lines.map((l) => measure(l, size, o.font, o.ls)));
    if (lines.length > o.maxLines || lines.length * size * o.lh > box.h || widest > box.w) continue;
    if (!isOrphan(lines) && whole.every((u) => measure(u.t, size, o.font, o.ls) <= box.w)) return { size: Math.floor(size), lines };
    fallback ??= { size: Math.floor(size), lines };
  }
  return fallback;
}

// ---- geometry --------------------------------------------------------------------------------------------------

const inset = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (a: Rect, b: Rect) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;
const union = (rs: Rect[]): Rect => {
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
};
const round = (r: Rect): Rect => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const r3 = (v: number) => Math.round(v * 1000) / 1000;

// ---- planning --------------------------------------------------------------------------------------------------

const SCRIM_ALPHA = 0.86;

type TextPlan = { blocks: TextBlock[]; box: Rect };

/** The proof line's size: small, from the format's shorter side, shrunk (never below about 2% of the shorter side) until it fits. */
function proofFit(text: string, w: number, f: Format, font: FontKey): number | null {
  const short = Math.min(f.width, f.height);
  for (let size = Math.max(14, short * 0.034); size >= Math.max(11, short * 0.022); size -= 1) {
    if (measure(text, size, font, 0) <= w) return Math.floor(size);
  }
  return null;
}

/**
 * Headline (and supporting line, when it fits) laid out in `area`, aligned to its bottom or middle. With `proof`, a
 * one-line proof link goes last, inside the same text box, so the scrim, the safe area and the contrast check cover it.
 */
function planText(p: Parsed, area: Rect, color: string, anchor: "start" | "middle", valign: "bottom" | "middle", f: Format, kit: Kit, proof: string | null = null, headScale = 1): TextPlan | null {
  const wide = f.width / f.height > 1.5;
  // The full line first; where it is too wide, the short form ("Proof: lumeo.technology/p/…").
  const proofText = proof ? [proof, proof.replace(/^Checked on [^:]+: /, "Proof: ")].find((t) => proofFit(t, area.w, f, kit.type.text) !== null) ?? null : null;
  const pSize = proofText ? proofFit(proofText, area.w, f, kit.type.text) : null;
  const proofRoom = pSize ? pSize * 1.3 + pSize * 1.1 : 0;
  area = { ...area, h: area.h - proofRoom };
  if (area.h <= 0) return null;
  const head = fit(p.headline, area, {
    start: f.height * (wide ? 0.22 : 0.12) * headScale, min: f.height * (wide ? 0.07 : 0.045), maxLines: wide ? 2 : 4, lh: 1.0, font: kit.type.display, ls: -0.02,
  });
  if (!head) return null;
  const headH = head.lines.length * head.size;
  let support: { size: number; lines: string[] } | null = null;
  if (p.support) {
    const sSize = Math.max(f.height * 0.035, head.size * 0.4);
    const room = { w: area.w, h: area.h - headH - sSize * 0.6 };
    support = room.h > 0 ? fit(p.support, room, { start: sSize, min: f.height * 0.03, maxLines: 2, lh: 1.3, font: kit.type.text, ls: 0 }) : null;
  }
  const gap = support ? support.size * 0.6 : 0;
  const textH = headH + (support ? gap + support.lines.length * support.size * 1.3 : 0);
  const total = textH + proofRoom;
  const top = valign === "bottom" ? area.y + area.h + proofRoom - total : area.y + (area.h + proofRoom - total) / 2;
  const x = anchor === "middle" ? area.x + area.w / 2 : area.x;
  const width = (lines: string[], size: number, font: FontKey, ls: number) => Math.max(...lines.map((l) => measure(l, size, font, ls)));
  const boxOf = (y: number, h: number, w: number): Rect => ({ x: anchor === "middle" ? x - w / 2 : x, y, w, h });

  const blocks: TextBlock[] = [];
  const hw = width(head.lines, head.size, kit.type.display, -0.02);
  blocks.push({
    role: "headline", font: kit.type.display, weight: 800, size: head.size, letterSpacing: -0.02, color, anchor,
    lines: head.lines.map((t, i) => ({ text: t, x, y: top + head.size * (i + 0.8) })), box: boxOf(top, headH, hw),
  });
  if (support) {
    const sTop = top + headH + gap;
    const sw = width(support.lines, support.size, kit.type.text, 0);
    blocks.push({
      role: "support", font: kit.type.text, weight: 500, size: support.size, letterSpacing: 0, color, anchor,
      lines: support.lines.map((t, i) => ({ text: t, x, y: sTop + support!.size * 1.3 * i + support!.size * 0.95 })),
      box: boxOf(sTop, support.lines.length * support.size * 1.3, sw),
    });
  }
  if (proofText && pSize) {
    const pTop = top + textH + pSize * 1.1;
    blocks.push({
      role: "proof", font: kit.type.text, weight: 500, size: pSize, letterSpacing: 0, color, anchor,
      lines: [{ text: proofText, x, y: pTop + pSize * 0.95 }], box: boxOf(pTop, pSize * 1.3, measure(proofText, pSize, kit.type.text, 0)),
    });
  }
  // Right to left: the same column, flush right, so headline, supporting line and proof line share their right edge.
  if (anchor === "start" && isRtl(`${p.headline} ${p.support ?? ""}`)) {
    const right = area.x + area.w;
    for (const b of blocks) {
      b.dir = "rtl";
      b.box = { ...b.box, x: right - b.box.w };
      b.lines = b.lines.map((ln) => ({ ...ln, x: right - measure(ln.text, b.size, b.font, b.letterSpacing) }));
    }
  }
  return { blocks, box: union(blocks.map((b) => b.box)) };
}

/** The proof QR for a format: module size grows with the format (at least 3 px), the tile is a whole number of modules. */
type QrPlan = { data: string; module: number; side: number; dark: string; light: string };

/** Below this contrast between the kit's text and ground colors the code is not drawn (it would not scan reliably). */
export const QR_MIN_CONTRAST = 3;

export function qrPlanFor(kit: Kit, f: Format, data: string | null | undefined): QrPlan | null {
  if (!data || !f.text) return null;
  const { text, ground } = textPair(kit);
  if (contrast(text, ground) < QR_MIN_CONTRAST) return null;
  const [light, dark] = luminance(hexToRgb(text)) >= luminance(hexToRgb(ground)) ? [text, ground] : [ground, text];
  const module = Math.max(3, Math.round(Math.min(f.width, f.height) / 225));
  return { data, module, side: (qrFor(data).size + 2 * QUIET) * module, dark, light };
}

/** Pixels per module of a placed QR layer. */
export const qrModule = (x: QrLayer) => x.rect.w / (qrFor(x.data).size + 2 * QUIET);

function logoRect(kit: Kit, f: Format, safe: Rect, align: "start" | "middle", scale = 1): Rect {
  const wide = f.width / f.height > 1.5;
  let h = f.height * (wide ? 0.13 : 0.08) * scale;
  let w = h * kit.logo.aspect;
  // The kit's own minimum width (update 40) wins over the default size, up to the usual cap below.
  const min = ((kit.rules.own?.minLogo ?? 0) / 100) * f.width;
  if (w < min) [w, h] = [min, min / kit.logo.aspect];
  if (w > safe.w * 0.4) [w, h] = [safe.w * 0.4, (safe.w * 0.4) / kit.logo.aspect];
  return { x: align === "middle" ? safe.x + (safe.w - w) / 2 : safe.x, y: safe.y, w, h };
}

function checksFor(kit: Kit, f: Format, p: Parsed | null, ground: string, safe: Rect, logo: Rect, clear: Rect, text: TextPlan | null, contrastInfo: { ratio: number; how: string } | null, qr: Rect | null = null, pieces: Rect[] | null = null): Check[] {
  const out: Check[] = [];
  out.push(logoCheck(kit, ground));
  out.push(clearSpaceCheck(kit, pieces ?? (text ? [text.box] : []), clear, qr));
  out.push({ name: "Color accuracy", pass: true, onFail: "discard", detail: "flat brand areas use exact kit values" });
  if (contrastInfo) {
    const ok = contrastInfo.ratio >= kit.rules.minTextContrast;
    out.push({ name: "Text contrast", pass: ok, onFail: "scrim", detail: `${contrastInfo.ratio.toFixed(2)}:1 ${contrastInfo.how} (kit minimum ${kit.rules.minTextContrast}:1)` });
  }
  out.push(safeAreaCheck(safe, logo, text ? text.box : null, qr));
  if (p && f.text) {
    const ok = p.headline.length <= f.maxChars;
    out.push({ name: "Text limits", pass: ok, onFail: "discard", detail: `headline ${p.headline.length}/${f.maxChars} characters` });
  }
  return out;
}

/** Under this contrast a color of the logo is lost in what it stands on (#111111 on a dark navy is 1.1:1). */
export const LOGO_MIN_CONTRAST = 1.5;

/** True when most of the logo is lost on `ground`. Never for colors that were not read, or a logo on its own plate. */
export function logoLost(ink: LogoInk | undefined, ground: RGB | string): boolean {
  let lost = 0, all = 0;
  for (const c of ink ?? []) { all += c.share; if (contrast(c.hex, ground) < LOGO_MIN_CONTRAST) lost += c.share; }
  return lost > all / 2;
}

/** Logo integrity: the kit's own file, whole, in colors that show on the ground it stands on. Shared with the editor, the cards and the videos. */
export function logoCheck(kit: Kit, ground: string): Check {
  const lost = logoLost(kit.logo.ink, ground);
  return { name: "Logo integrity", pass: !lost, onFail: "discard", detail: lost ? lostLogo(luminance(hexToRgb(ground)) < 0.18) : `kit file placed at its own ratio ${kit.logo.aspect.toFixed(2)}, not generated` };
}
export const lostLogo = (onDark: boolean) =>
  `the logo is too close in color to what is behind it to be seen. Pick a ${onDark ? "lighter" : "darker"} background in the kit, or upload a ${onDark ? "light" : "dark"} version of the logo`;

/**
 * Clear space: no text in the logo's clear space; with a proof QR, neither the code nor any text may touch it (a code
 * under text, or in the logo's space, would be unreadable). Shared with the editor's re-check.
 */
export function clearSpaceCheck(kit: Kit, texts: Rect[], clear: Rect | null, qr: Rect | null): Check {
  const fail = (detail: string): Check => ({ name: "Clear space", pass: false, onFail: "re-plan", detail });
  if (clear && texts.some((t) => overlaps(t, clear))) return fail("text enters the logo's clear space");
  if (qr && clear && overlaps(qr, clear)) return fail("the proof QR enters the logo's clear space");
  if (qr && texts.some((t) => overlaps(t, qr))) return fail("text covers the proof QR");
  return { name: "Clear space", pass: true, onFail: "re-plan", detail: `${kit.rules.logoClearSpace} × logo height kept clear${qr ? ", proof QR clear of text" : ""}` };
}

/** Safe area: the logo, the text and (when there is one) the proof QR stay inside it. Shared with the editor. */
export function safeAreaCheck(safe: Rect, logo: Rect | null | undefined, text: Rect | null, qr: Rect | null): Check {
  const outside = [logo, text, qr].filter((r): r is Rect => !!r && !inside(r, safe));
  const what = qr ? "headline, logo and proof QR" : "headline and logo";
  const bad = qr && outside.includes(qr) ? "the proof QR" : "headline or logo";
  return { name: "Safe area", pass: !outside.length, onFail: "re-plan", detail: outside.length ? `${bad} outside the safe area` : `${what} inside the safe area` };
}

function finish(l:Omit<Layout, "pass" | "id">, seed: number): Layout {
  const r = (v: number) => Math.round(v * 100) / 100;
  const layers = l.layers.map((x) => {
    if (x.type === "fill" || x.type === "logo" || x.type === "qr") return { ...x, rect: round(x.rect) };
    if (x.type === "gradient") return { ...x, rect: round(x.rect), stops: x.stops.map(([o, a]) => [r3(clamp01(o)), r3(a)] as [number, number]) };
    if (x.type === "text") return { ...x, block: { ...x.block, box: round(x.block.box), lines: x.block.lines.map((ln) => ({ ...ln, x: r(ln.x), y: r(ln.y) })) } };
    return x;
  });
  return { ...l, layers, safe: round(l.safe), logoClear: round(l.logoClear), id: `${l.format}-${l.variant}-${seed}`, pass: l.checks.every((c) => c.pass) };
}

/** Scrim opacity so text passes the kit's contrast on any background pixel under it. */
function scrimFor(text: string, ground: string, min: number) {
  const soft = worstContrastOnScrim(text, ground, SCRIM_ALPHA);
  if (soft >= min) return { alpha: SCRIM_ALPHA, ratio: soft, how: `worst case over any pixel, under a ${Math.round(SCRIM_ALPHA * 100)}% kit-ground scrim` };
  return { alpha: 1, ratio: contrast(text, ground), how: "on an opaque kit-ground scrim (a soft one was not enough)" };
}

/**
 * The figure a big-number layout shows: the first number in the sentence that reads as a quantity on its own (not
 * part of a word like "v2", not a clock time like "17:00", not a numbered item like "03"). A clear quantity ("40%",
 * "1,000", "3x", "$5k") wins over a plain number ("2.0"). Kept exactly as typed.
 */
export function statFigure(p: Parsed): string | null {
  const text = `${p.headline} ${p.support ?? ""}`;
  const ok = p.figures.filter((fig) => {
    const i = text.indexOf(fig);
    if (i < 0 || /^0\d/.test(fig)) return false;
    const before = text[i - 1] ?? " ", after = text.slice(i + fig.length, i + fig.length + 2);
    return !/[A-Za-z:.]/.test(before) && !/^:\d/.test(after);
  });
  return ok.find((fig) => /%|[kKmMbBx]$|,\d|^\$/.test(fig)) ?? ok[0] ?? null;
}

/** A short kicker for the badge when the sentence has no short lead of its own. */
export function badgeWord(text: string): string {
  const t = text.toLowerCase();
  if (/\bhiring\b|\bjoin (us|the team)\b/.test(t)) return "Hiring";
  if (/\b(call|space|meetup|ama|workshop|stream|event|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(t)) return "Event";
  if (/\b(docs?|guide|tutorial|how to)\b/.test(t)) return "Docs";
  if (/\brecap\b|\bthis (week|month)\b/.test(t)) return "Recap";
  if (/\b(release|released|version|launch|launched|new)\b|\bv\d/.test(t)) return "New";
  if (/\blive\b|\bout now\b/.test(t)) return "Live";
  return "Update";
}

/** The kit color with the best contrast on `fill`. */
function bestOn(kit: Kit, fill: string) {
  let best = { color: kit.colors[0].value, ratio: 0 };
  for (const c of kit.colors) {
    const r = contrast(c.value, fill);
    if (r > best.ratio) best = { color: c.value, ratio: r };
  }
  return best;
}

function planVariant(variant: TextVariant, kit: Kit, f: Format, p: Parsed, seed: number, proof: string | null, qr: QrPlan | null = null): Layout | null {
  const W = f.width, H = f.height;
  const safe: Rect = { x: W * f.safe.left, y: H * f.safe.top, w: W * (1 - f.safe.left - f.safe.right), h: H * (1 - f.safe.top - f.safe.bottom) };
  const { text: textColor, ground } = textPair(kit);
  const accent = colorOf(kit, "accent");
  const wide = W / H > 1.5;

  const short = Math.min(W, H);
  const fig = variant === "stat" ? statFigure(p) : null;
  if (variant === "stat" && !fig) return null;

  // Up to two tries: if text would touch the logo's clear space, the text area shrinks and the plan runs again.
  for (let attempt = 0; attempt < 2; attempt++) {
    const shrink = attempt * 0.12;
    let logo: Rect, area: Rect, anchor: "start" | "middle" = "start", valign: "bottom" | "middle" = "bottom";
    let panel: Rect | null = null, card: Rect | null = null;
    let words = p;
    if (variant === "stack" || variant === "badge" || variant === "quote" || variant === "stat") {
      logo = logoRect(kit, f, safe, "start");
      const top = logo.y + logo.h + kit.rules.logoClearSpace * logo.h * 2;
      area = { x: safe.x, y: top + safe.h * shrink, w: safe.w * (wide ? (variant === "stat" ? 0.58 : 0.62) : 1), h: safe.y + safe.h - top - safe.h * shrink };
    } else if (variant === "float") {
      // float: an opaque rounded card in the kit ground, floating on the scene; logo and text sit inside it.
      card = wide ? { x: safe.x, y: safe.y, w: safe.w * 0.62, h: safe.h }
        : { x: safe.x, y: safe.y + safe.h * (H > W ? 0.4 : 0.3), w: safe.w, h: safe.h * (H > W ? 0.6 : 0.7) };
      const pad = Math.min(card.w, card.h) * (wide ? 0.1 : 0.08);
      const cSafe: Rect = { x: card.x + pad, y: card.y + pad, w: card.w - 2 * pad, h: card.h - 2 * pad };
      logo = logoRect(kit, f, cSafe, "start", 0.85);
      const top = logo.y + logo.h + kit.rules.logoClearSpace * logo.h * 2;
      area = { x: cSafe.x, y: top + cSafe.h * shrink, w: cSafe.w, h: cSafe.y + cSafe.h - top - cSafe.h * shrink };
    } else if (variant === "center") {
      logo = logoRect(kit, f, safe, "middle", 0.85);
      const top = logo.y + logo.h + kit.rules.logoClearSpace * logo.h * 2;
      area = { x: safe.x + safe.w * 0.08, y: top + safe.h * shrink, w: safe.w * 0.84, h: safe.y + safe.h - top - safe.h * shrink };
      anchor = "middle";
      valign = "middle";
    } else {
      // panel: an opaque block in the kit ground; the generated scene shows beside (wide) or above (square) it.
      panel = wide ? { x: 0, y: 0, w: safe.x + safe.w * 0.58, h: H } : { x: 0, y: H * 0.46, w: W, h: H * 0.54 };
      const pSafe: Rect = wide
        ? { ...safe, w: panel.w - safe.x - W * 0.04 }
        : { x: safe.x, y: panel.y + H * 0.06, w: safe.w, h: safe.y + safe.h - panel.y - H * 0.06 };
      logo = logoRect(kit, f, pSafe, "start");
      const top = logo.y + logo.h + kit.rules.logoClearSpace * logo.h * 2;
      area = { x: pSafe.x, y: top + pSafe.h * shrink, w: pSafe.w, h: pSafe.y + pSafe.h - top - pSafe.h * shrink };
    }
    // The proof QR takes a corner of the safe area that the text column then gives up (see placeQr).
    let qrRect: Rect | null = null;
    if (qr) ({ qrRect, area } = placeQr(variant, wide, safe, area, anchor, qr));
    const clear = inset(logo, kit.rules.logoClearSpace * logo.h);
    const fullScrim = variant === "center" || variant === "quote" || variant === "stat";
    const s = scrimFor(textColor, ground, kit.rules.minTextContrast);

    // A template's own type above the text (the badge, the quote mark, the big number in tall formats): its room
    // comes off the top of the text area, and it is placed right above the text once the text is planned.
    let kicker: { h: number; gap: number; size: number } | null = null;
    let kickerText = fig ?? "";
    let figCol: Rect | null = null;
    let mark: { size: number; w: number; x: number; top: number; bottom: number } | null = null;
    if (variant === "badge") {
      const size = Math.max(16, Math.round(short * 0.04));
      const lead = !!p.support && p.headline.length <= 24 && p.support.length <= f.maxChars && measure(p.headline.toUpperCase(), size, kit.type.text, 0.08) + size * 1.8 <= area.w;
      kickerText = (lead ? p.headline : badgeWord(`${p.headline} ${p.support ?? ""}`)).toUpperCase();
      if (lead) words = { ...p, headline: p.support!, support: null };
      kicker = { h: size * 2, gap: size * 0.9, size };
    } else if (variant === "quote") {
      // A hanging quote mark: large, in its own column left of the words, its top level with the headline's.
      kickerText = "“";
      // Its column is at least one em wide, as the design editor measures any text layer.
      const size = Math.round(H * (wide ? 0.2 : 0.11)), w = Math.max(measure(kickerText, size, kit.type.display, 0), size), gap = size * 0.06;
      mark = { size, w, x: area.x, top: area.y, bottom: area.y + area.h };
      area = { ...area, x: area.x + w + gap, w: area.w - w - gap };
    } else if (variant === "stat") {
      const unit = measure(kickerText, 1, kit.type.display, -0.03);
      if (wide) {
        // Wide formats: the number stands in its own column on the right, clear of the proof QR.
        const x0 = safe.x + safe.w * 0.64;
        const bottom = qrRect && qr ? qrRect.y - qr.module * 3 : safe.y + safe.h;
        figCol = { x: x0, y: safe.y, w: safe.x + safe.w - x0, h: bottom - safe.y };
      } else {
        const size = Math.min(area.w / unit, (area.h * 0.42) / 0.82, H * 0.3);
        // Digits sit on the baseline; the gap keeps the em box the design editor measures (0.2 below it) off the text.
        kicker = { h: size * 0.82, gap: size * 0.18, size };
      }
    }
    if (kicker) area = { ...area, y: area.y + kicker.h + kicker.gap, h: area.h - kicker.h - kicker.gap };

    const text = area.h > 0 ? planText(words, area, textColor, anchor, valign, f, kit, proof, variant === "stat" ? 0.6 : 1) : null;
    if (!text) return null;

    // The template's own pieces: fills drawn under the text, label blocks drawn with it.
    const extraFills: Layer[] = [];
    const labels: TextBlock[] = [];
    let labelContrast: { ratio: number; how: string } | null = null;
    const head = text.blocks[0];
    const inAccent = (what: string) => {
      const ratio = accent ? worstContrastOnScrim(accent, ground, s.alpha) : 0;
      if (accent && ratio >= kit.rules.minTextContrast) {
        labelContrast = { ratio, how: `${what} in the kit accent, worst case over any pixel` };
        return accent;
      }
      return textColor;
    };
    if (variant === "badge" && kicker) {
      const size = kicker.size, padX = size * 0.9;
      const pillW = measure(kickerText, size, kit.type.text, 0.08) + 2 * padX;
      // Right to left (update 34): the badge sits over the right end of the column, its word centred in it.
      const rtl = head.dir === "rtl";
      const pill: Rect = { x: rtl ? text.box.x + text.box.w - pillW : text.box.x, y: text.box.y - kicker.gap - kicker.h, w: pillW, h: kicker.h };
      const fillColor = accent ?? textColor;
      const on = bestOn(kit, fillColor);
      let labelColor = on.color;
      extraFills.push({ type: "fill", shape: "rect", rect: pill, color: fillColor, opacity: 1, radius: pill.h / 2 });
      if (on.ratio >= kit.rules.minTextContrast) labelContrast = { ratio: on.ratio, how: "label on the badge" };
      else {
        // Outlined badge: the kit ground inside a ring of the accent, so the label keeps the kit's text pair.
        const b = Math.max(2, size * 0.12);
        extraFills.push({ type: "fill", shape: "rect", rect: { x: pill.x + b, y: pill.y + b, w: pill.w - 2 * b, h: pill.h - 2 * b }, color: ground, opacity: 1, radius: pill.h / 2 - b });
        labelColor = textColor;
        labelContrast = { ratio: contrast(textColor, ground), how: "label on an outlined badge in the kit ground" };
      }
      labels.push({
        role: "label", font: kit.type.text, weight: 700, size, letterSpacing: 0.08, color: labelColor, anchor: rtl ? "middle" : "start",
        lines: [{ text: kickerText, x: rtl ? pill.x + pill.w / 2 : pill.x + padX, y: pill.y + kicker.h / 2 + size * 0.36 }], box: pill,
      });
    } else if (variant === "quote" && mark) {
      // Ink tops level: the headline's capitals start about 0.08 em under its box, the mark's ink 0.72 em above its
      // baseline. Its box is its em box (0.8 above the baseline, 0.2 below), kept inside the text area.
      const baseline = Math.min(Math.max(head.box.y + head.size * 0.08 + mark.size * 0.72, mark.top + mark.size * 0.8), mark.bottom - mark.size * 0.2);
      labels.push({
        role: "label", font: kit.type.display, weight: 800, size: mark.size, letterSpacing: 0, color: inAccent("quote mark"), anchor: "start",
        lines: [{ text: kickerText, x: mark.x, y: baseline }], box: { x: mark.x, y: baseline - mark.size * 0.8, w: mark.w, h: mark.size },
      });
    } else if (variant === "stat") {
      const unit = measure(kickerText, 1, kit.type.display, -0.03);
      let size: number, box: Rect, x: number, anchorF: "start" | "middle";
      if (figCol) {
        size = Math.floor(Math.min(figCol.w / unit, (figCol.h * 0.9) / 0.82, H * 0.5));
        const w = unit * size, h = size * 0.82;
        x = figCol.x + figCol.w / 2;
        box = { x: x - w / 2, y: figCol.y + (figCol.h - h) / 2, w, h };
        anchorF = "middle";
      } else {
        size = Math.floor(kicker!.size);
        box = { x: text.box.x, y: text.box.y - kicker!.gap - kicker!.h, w: unit * size, h: kicker!.h };
        x = box.x;
        anchorF = "start";
      }
      // A number no bigger than the headline is not a big-number layout.
      if (size < head.size * 1.25) return null;
      labels.push({ role: "label", font: kit.type.display, weight: 800, size, letterSpacing: -0.03, color: inAccent("big number"), anchor: anchorF, lines: [{ text: kickerText, x, y: box.y + size * 0.78 }], box });
    }
    const allText: TextPlan = labels.length ? { blocks: text.blocks, box: union([text.box, ...labels.map((b) => b.box)]) } : text;

    const out: Layer[] = [{ type: "background" }];
    let contrastInfo: { ratio: number; how: string };
    if (card) {
      out.push({ type: "fill", shape: "rect", rect: card, color: ground, opacity: 1, radius: Math.round(short * 0.03) });
      contrastInfo = { ratio: contrast(textColor, ground), how: "on the kit ground card" };
    } else if (panel) {
      // A soft fade from the panel into the scene, then the panel itself.
      const fade = wide ? W * 0.12 : H * 0.12;
      out.push(wide
        ? { type: "gradient", rect: { x: panel.w, y: 0, w: fade, h: H }, color: ground, dir: "x", stops: [[0, 1], [1, 0]] }
        : { type: "gradient", rect: { x: 0, y: panel.y - fade, w: W, h: fade }, color: ground, dir: "y", stops: [[0, 0], [1, 1]] });
      out.push({ type: "fill", shape: "rect", rect: panel, color: ground, opacity: 1, radius: 0 });
      contrastInfo = { ratio: contrast(textColor, ground), how: "on the kit ground panel" };
    } else {
      const pad = Math.max(text.blocks[0].size * 0.5, H * 0.04);
      if (fullScrim) {
        out.push({ type: "fill", shape: "rect", rect: { x: 0, y: 0, w: W, h: H }, color: ground, opacity: s.alpha, radius: 0 });
      } else if (wide) {
        // Horizontal scrim: solid behind logo and text, fading out to the right.
        const solid = Math.max(allText.box.x + allText.box.w, logo.x + logo.w) + pad;
        const w = Math.min(W, solid + W * 0.28);
        out.push({ type: "gradient", rect: { x: 0, y: 0, w, h: H }, color: ground, dir: "x", stops: [[0, s.alpha], [solid / w, s.alpha], [1, 0]] });
      } else {
        // Vertical scrim: a light veil under the logo, clear in the middle, solid behind the text.
        const logoEnd = (logo.y + logo.h + pad) / H;
        const textStart = (allText.box.y - pad) / H;
        const veil = Math.min(s.alpha, 0.7);
        out.push({
          type: "gradient", rect: { x: 0, y: 0, w: W, h: H }, color: ground, dir: "y",
          // The clear middle needs room to fade on both sides: without it the veil's end shows as a hard line.
          stops: [[0, veil], [logoEnd, veil * 0.6], ...(textStart - logoEnd > 0.28 ? [[textStart - 0.18, 0] as [number, number]] : []), [textStart, s.alpha], [1, s.alpha]],
        });
      }
      contrastInfo = { ratio: s.ratio, how: s.how };
    }
    const lc = labelContrast as { ratio: number; how: string } | null;
    if (lc && lc.ratio < contrastInfo.ratio) contrastInfo = lc;
    if (accent && (variant === "stack" || variant === "panel" || variant === "float")) {
      const hb = text.blocks[0].box;
      const barW = Math.min(hb.w, W * 0.05);
      out.push({ type: "fill", shape: "rect", rect: { x: text.blocks[0].dir === "rtl" ? hb.x + hb.w - barW : hb.x, y: hb.y - H * 0.035, w: barW, h: Math.max(4, H * 0.008) }, color: accent, opacity: 1, radius: 2 });
    }
    out.push(...extraFills);
    out.push({ type: "logo", rect: logo });
    if (qr && qrRect) out.push({ type: "qr", rect: qrRect, data: qr.data, dark: qr.dark, light: qr.light });
    for (const b of labels) out.push({ type: "text", block: b });
    for (const b of text.blocks) out.push({ type: "text", block: b });

    const checks = checksFor(kit, f, words, ground, safe, logo, clear, allText, contrastInfo, qrRect, labels.length ? [text.box, ...labels.map((b) => b.box)] : null);
    const clearOk = checks.find((c) => c.name === "Clear space")!.pass;
    if (!clearOk && attempt === 0) continue;
    return finish({ variant, format: f.id, width: W, height: H, ground, usesBackground: true, layers: out, safe, logoClear: clear, checks }, seed);
  }
  return null;
}

/**
 * Where the proof QR goes, and the text area that is left. Wide formats put it in the bottom-right corner of the safe
 * area (the stack and panel text columns end well before it; the centred column narrows on both sides). Tall and
 * square formats put it top-right for stack and panel (opposite the logo, above the text) and bottom-centre for the
 * centred layout, whose text area then ends above it.
 */
function placeQr(variant: TextVariant, wide: boolean, safe: Rect, area: Rect, anchor: "start" | "middle", qr: QrPlan): { qrRect: Rect; area: Rect } {
  const T = qr.side, gap = qr.module * 3;
  const right = Math.floor(safe.x + safe.w - T), bottom = Math.floor(safe.y + safe.h - T);
  if (wide) {
    const qrRect = { x: right, y: bottom, w: T, h: T };
    const over = area.x + area.w - (right - gap);
    if (over <= 0) return { qrRect, area };
    if (anchor === "middle") return { qrRect, area: { ...area, x: area.x + over, w: area.w - 2 * over } };
    return { qrRect, area: { ...area, w: area.w - over } };
  }
  if (variant === "center") {
    const qrRect = { x: Math.round(safe.x + (safe.w - T) / 2), y: bottom, w: T, h: T };
    return { qrRect, area: { ...area, h: Math.min(area.h, bottom - gap - area.y) } };
  }
  const qrRect = { x: right, y: Math.ceil(safe.y), w: T, h: T };
  const top = Math.max(area.y, qrRect.y + T + gap);
  return { qrRect, area: { ...area, y: top, h: area.h - (top - area.y) } };
}

/** Token logo: the mark alone, centered on a solid kit color. No generated background, so no GPU job. */
function planMark(kit: Kit, f: Format, groundColor: string, seed: number): Layout {
  const W = f.width, H = f.height;
  const safe: Rect = { x: W * f.safe.left, y: H * f.safe.top, w: W * (1 - f.safe.left - f.safe.right), h: H * (1 - f.safe.top - f.safe.bottom) };
  let w = safe.w, h = w / kit.logo.aspect;
  if (h > safe.h) [w, h] = [safe.h * kit.logo.aspect, safe.h];
  const logo: Rect = { x: (W - w) / 2, y: (H - h) / 2, w, h };
  const clear = inset(logo, Math.min(kit.rules.logoClearSpace * h, (W - w) / 2, (H - h) / 2));
  const layers: Layer[] = [{ type: "fill", shape: "rect", rect: { x: 0, y: 0, w: W, h: H }, color: groundColor, opacity: 1, radius: 0 }, { type: "logo", rect: logo }];
  const checks = checksFor(kit, f, null, groundColor, safe, logo, clear, null, null);
  return finish({ variant: "mark", format: f.id, width: W, height: H, ground: groundColor, usesBackground: false, layers, safe, logoClear: clear, checks }, seed);
}

/**
 * Several compositions for one request: same kit, same text, different layout. `opts.proof` adds the proof line and
 * `opts.qr` the proof QR (for visuals made from a transaction; `qr` is the proof URL). Every check applies to both.
 * A layout that cannot fit the QR and still pass is planned without it (the proof line stays).
 */
export function planLayouts(kit: Kit, f: Format, p: Parsed | null, seed: number, opts: { proof?: string | null; qr?: string | null } = {}): Layout[] {
  if (!f.text || !p) {
    const grounds = [...new Set([colorOf(kit, "ground"), colorOf(kit, "text"), colorOf(kit, "accent")].filter(Boolean) as string[])];
    return grounds.slice(0, 3).map((g) => withOwnRules(kit, planMark(kit, f, g, seed)));
  }
  const qr = qrPlanFor(kit, f, opts.qr);
  return TEXT_VARIANTS.map((v) => {
    const withQr = qr ? planVariant(v, kit, f, p, seed, opts.proof ?? null, qr) : null;
    if (withQr?.pass) return withQr;
    return planVariant(v, kit, f, p, seed, opts.proof ?? null) ?? withQr;
  }).filter((l): l is Layout => l !== null).map((l) => withOwnRules(kit, l));
}

/** A path moved by (dx, dy): absolute commands are shifted, relative ones (lowercase) stay as they are. */
export function translatePath(d: string, dx: number, dy: number): string {
  if (!dx && !dy) return d;
  const r = (v: number) => String(Math.round(v * 10) / 10);
  return d.replace(/([MLHVQTCSAZmlhvqtcsaz])([^MLHVQTCSAZmlhvqtcsaz]*)/g, (_, cmd: string, args: string) => {
    if (cmd !== cmd.toUpperCase() || cmd === "Z") return cmd + args;
    const n = (args.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
    const out = n.map((v, i) => {
      if (cmd === "H") return r(v + dx);
      if (cmd === "V") return r(v + dy);
      if (cmd === "A") return i % 7 === 5 ? r(v + dx) : i % 7 === 6 ? r(v + dy) : String(v);
      return r(v + (i % 2 ? dy : dx));
    });
    return cmd + out.join(" ");
  });
}

/** A path layer as a standalone SVG picture of its rect (Design places card graphics as pictures). */
export function pathSvgUrl(x: PathLayer): string {
  const esc = (s: string) => s.replace(/[<>&"]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${x.rect.w}" height="${x.rect.h}" viewBox="${x.rect.x} ${x.rect.y} ${x.rect.w} ${x.rect.h}"><path d="${esc(x.d)}" fill="${x.fill ?? "none"}" fill-opacity="${x.fillOpacity}" stroke="${x.stroke ?? "none"}" stroke-width="${x.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" opacity="${x.opacity}"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** The proof QR layer of a layout, if it has one. */
export const qrLayerOf = (l: Layout) => l.layers.find((x): x is QrLayer => x.type === "qr") ?? null;

// ---- mock background -------------------------------------------------------------------------------------------

export const BG_STYLES = ["glow", "mesh", "horizon", "orbit", "calm", "aurora", "grid", "halftone", "spotlight", "bands", "split", "mark-tile", "mark-closeup", "mark-posneg", "mark-giant"] as const;
export type BgStyle = (typeof BG_STYLES)[number];
export const BG_LABEL: Record<BgStyle, string> = {
  glow: "Glow", mesh: "Mesh", horizon: "Horizon", orbit: "Orbit", calm: "Calm", aurora: "Aurora", grid: "Grid", halftone: "Halftone", spotlight: "Spotlight", bands: "Bands", split: "Split",
  "mark-tile": "Logo tile", "mark-closeup": "Logo close-up", "mark-posneg": "Logo pos/neg", "mark-giant": "Logo giant crop",
};

/**
 * Preview backgrounds: a seeded scene from the kit palette that stands in for the GPU render. Every style is built
 * from the ground color plus soft shapes in the kit's other colors, so nothing outside the palette appears.
 * - glow: two soft radial glows (the default).
 * - mesh: four glows, one near each corner, for a richer blend.
 * - horizon: a band of light rising from the bottom edge with a low sun.
 * - orbit: thin concentric rings around an off-centre point.
 * - calm: the ground with one faint glow, for text-first posts.
 * - aurora: wide soft bands of the accent and second color across the upper half (update 33).
 * - grid: a floor grid in perspective running to a glowing horizon.
 * - halftone: a dot screen that grows from one corner, over a soft glow.
 * - spotlight: a tall beam of light from the top edge.
 * - bands: stacked bands of light rising from the bottom, a little retro.
 * - split: two tones with a hard edge, one side washed in the accent.
 * - mark-*: a pattern of the kit's own logo (pattern.ts), quiet enough to sit behind words.
 */
export function mockBackground(palette: string[], W: number, H: number, seed: number, style: BgStyle = "glow"): Layer[] {
  if (style.startsWith("mark-")) return markPattern(palette, W, H, seed, style.slice(5) as PatternPreset);
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
  const ground = palette[0], accent = palette[1] ?? palette[0], second = palette[3] ?? palette[2] ?? accent;
  const big = Math.max(W, H);
  const glow = (cx: number, cy: number, d: number): Rect => ({ x: cx - d / 2, y: cy - d / 2, w: d, h: d });
  const base: Layer = { type: "fill", shape: "rect", rect: { x: 0, y: 0, w: W, h: H }, color: ground, opacity: 1, radius: 0 };
  const radial = (cx: number, cy: number, d: number, color: string, a: number): Layer => ({ type: "gradient", rect: glow(cx, cy, d), color, dir: "r", stops: [[0, a], [0.38, a * 0.42], [0.72, a * 0.1], [1, 0]] });
  if (style === "mesh") {
    return [base,
      radial(W * (0.05 + rnd() * 0.15), H * (0.05 + rnd() * 0.2), big * 0.9, second, 0.5),
      radial(W * (0.85 + rnd() * 0.15), H * (rnd() * 0.25), big * 1.0, accent, 0.7),
      radial(W * (0.8 + rnd() * 0.2), H * (0.85 + rnd() * 0.15), big * 0.9, second, 0.45),
      radial(W * (0.1 + rnd() * 0.2), H * (0.9 + rnd() * 0.1), big * 0.8, accent, 0.4),
    ];
  }
  if (style === "horizon") {
    const cx = W * (0.55 + rnd() * 0.3);
    return [base,
      { type: "gradient", rect: { x: 0, y: H * 0.45, w: W, h: H * 0.55 }, color: second, dir: "y", stops: [[0, 0], [0.6, 0.18], [1, 0.42]] },
      radial(cx, H * 1.02, big * (0.9 + rnd() * 0.2), accent, 0.8),
      { type: "gradient", rect: { x: 0, y: H * 0.86, w: W, h: H * 0.14 }, color: ground, dir: "y", stops: [[0, 0], [1, 0.55]] },
    ];
  }
  if (style === "orbit") {
    const cx = W * (0.72 + rnd() * 0.16), cy = H * (0.3 + rnd() * 0.4), r0 = Math.min(W, H) * 0.16;
    const rings: Layer[] = [0, 1, 2, 3, 4].map((k) => {
      const d = 2 * (r0 + k * Math.min(W, H) * 0.11);
      return { type: "fill", shape: "circle", rect: glow(cx, cy, d), color: k % 2 ? second : accent, opacity: 0.1 - k * 0.015, radius: 0 } as Layer;
    }).reverse();
    return [base, radial(cx, cy, big * 0.9, accent, 0.35), ...rings, { type: "fill", shape: "circle", rect: glow(cx, cy, r0 * 0.9), color: accent, opacity: 0.85, radius: 0 }];
  }
  if (style === "calm") return [base, radial(W * (0.8 + rnd() * 0.2), H * (rnd() * 0.3), big * 1.2, accent, 0.22)];
  const f1 = (v: number) => Math.round(v * 10) / 10;
  const path = (name: string, d: string, o: Partial<PathLayer>): Layer => ({ type: "path", name, d, rect: { x: 0, y: 0, w: W, h: H }, fill: null, fillOpacity: 1, stroke: null, strokeWidth: 0, opacity: 1, ...o });
  if (style === "aurora") {
    const band = (cy: number, w: number, h: number, cx: number, color: string, a: number): Layer => ({ type: "gradient", rect: { x: cx - w / 2, y: cy - h / 2, w, h }, color, dir: "r", stops: [[0, a], [0.45, a * 0.45], [0.8, a * 0.08], [1, 0]] });
    return [base,
      band(H * (0.18 + rnd() * 0.1), W * 1.5, H * 0.42, W * (0.3 + rnd() * 0.2), accent, 0.62),
      band(H * (0.38 + rnd() * 0.1), W * 1.3, H * 0.34, W * (0.6 + rnd() * 0.2), second, 0.5),
      band(H * (0.1 + rnd() * 0.08), W * 0.9, H * 0.24, W * (0.75 + rnd() * 0.2), accent, 0.38),
      { type: "gradient", rect: { x: 0, y: H * 0.55, w: W, h: H * 0.45 }, color: ground, dir: "y", stops: [[0, 0], [1, 0.7]] },
    ];
  }
  if (style === "grid") {
    const hy = H * (0.36 + rnd() * 0.1), vx = W * (0.4 + rnd() * 0.2), sw = Math.max(1.5, Math.min(W, H) / 380);
    let d = "";
    for (let i = -14; i <= 14; i++) { const bx = vx + i * W * 0.11; d += `M${f1(vx)} ${f1(hy)}L${f1(vx + (bx - vx) * 3)} ${f1(H + (H - hy) * 2)}`; }
    for (let k = 1; k <= 14; k++) { const t = (k / 14) ** 2.2, yy = hy + (H - hy) * t; d += `M0 ${f1(yy)}H${W}`; }
    return [base,
      radial(vx, hy, big * 1.1, accent, 0.55),
      path("Grid", d, { stroke: accent, strokeWidth: sw, opacity: 0.5 }),
      { type: "gradient", rect: { x: 0, y: hy - H * 0.08, w: W, h: H * 0.24 }, color: ground, dir: "y", stops: [[0, 0], [0.33, 0.85], [1, 0]] },
      radial(W - vx, hy * 0.4, big * 0.8, second, 0.3),
    ];
  }
  if (style === "halftone") {
    const step = big / 46, cx = rnd() < 0.5 ? W : 0, cy = rnd() < 0.5 ? 0 : H, far = Math.hypot(W, H) * 0.75;
    let d = "";
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) {
      const k = 1 - Math.hypot(x - cx, y - cy) / far;
      if (k <= 0.04) continue;
      const r = step * 0.46 * k ** 1.3;
      d += `M${f1(x - r)} ${f1(y)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0Z`;
    }
    return [base, radial(cx, cy, big * 1.3, second, 0.4), path("Halftone", d, { fill: accent, opacity: 0.42 })];
  }
  const small = Math.min(W, H);
  const line = (r: Rect, color: string, opacity: number): Layer => ({ type: "fill", shape: "rect", rect: r, color, opacity, radius: 0 });
  if (style === "spotlight") {
    const cx = W * (0.55 + rnd() * 0.3);
    return [base,
      { type: "gradient", rect: { x: cx - W * 0.5, y: -H * 0.9, w: W, h: H * 2.1 }, color: accent, dir: "r", stops: [[0, 0.7], [0.3, 0.32], [0.65, 0.08], [1, 0]] },
      { type: "gradient", rect: { x: cx - W * 0.22, y: -H * 0.4, w: W * 0.44, h: H * 1.2 }, color: second, dir: "r", stops: [[0, 0.5], [0.5, 0.15], [1, 0]] },
      { type: "gradient", rect: { x: 0, y: H * 0.7, w: W, h: H * 0.3 }, color: ground, dir: "y", stops: [[0, 0], [1, 0.6]] },
    ];
  }
  if (style === "bands") {
    const n = 5, top = H * (0.45 + rnd() * 0.1), bh = (H - top) / (n * 1.6);
    const out: Layer[] = [base, radial(W * (0.6 + rnd() * 0.3), H, big * 0.9, accent, 0.45)];
    for (let k = 0; k < n; k++) out.push(line({ x: 0, y: top + k * bh * 1.6, w: W, h: bh * (0.5 + k * 0.15) }, k % 2 ? second : accent, 0.12 + k * 0.07));
    return out;
  }
  if (style === "split") {
    const wide = W >= H, at = wide ? W * (0.55 + rnd() * 0.15) : H * (0.35 + rnd() * 0.15);
    return [base,
      wide ? line({ x: at, y: 0, w: W - at, h: H }, accent, 0.22) : line({ x: 0, y: 0, w: W, h: at }, accent, 0.22),
      radial(wide ? at : W * 0.8, wide ? H * 0.3 : at, big * 0.8, second, 0.4),
      wide ? line({ x: at - small * 0.004, y: 0, w: small * 0.008, h: H }, accent, 0.6) : line({ x: 0, y: at - small * 0.004, w: W, h: small * 0.008 }, accent, 0.6),
    ];
  }
  const d1 = big * (1.1 + rnd() * 0.2), d2 = big * (0.9 + rnd() * 0.2);
  return [
    base,
    { type: "gradient", rect: glow(W * (0.85 + rnd() * 0.15), H * (rnd() * 0.3), d1), color: accent, dir: "r", stops: [[0, 0.75], [0.35, 0.32], [0.7, 0.08], [1, 0]] },
    { type: "gradient", rect: glow(W * (0.55 + rnd() * 0.2), H * (0.95 + rnd() * 0.15), d2), color: second, dir: "r", stops: [[0, 0.6], [0.4, 0.22], [0.75, 0.05], [1, 0]] },
  ];
}
