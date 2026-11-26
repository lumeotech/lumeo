import { contrast, worstContrastOnScrim } from "./color.ts";
import type { Format } from "./formats.ts";
import { colorOf, textPair, type FontKey, type Kit } from "./kit.ts";
import type { Parsed } from "./parse.ts";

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
  role: "headline" | "support";
  font: FontKey;
  weight: number;
  size: number;
  letterSpacing: number; // em
  color: string;
  anchor: "start" | "middle";
  lines: Line[];
  box: Rect;
};
export type Layer =
  | { type: "background" }
  | { type: "fill"; shape: "rect" | "circle"; rect: Rect; color: string; opacity: number; radius: number }
  | { type: "logo"; rect: Rect }
  | { type: "text"; block: TextBlock };
export type Check = { name: string; pass: boolean; detail: string; onFail: "discard" | "re-plan" | "scrim" };
export type Variant = "stack" | "center" | "panel" | "mark";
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

// ---- text measuring --------------------------------------------------------------------------------------------

function charWidth(ch: string, font: FontKey) {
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
  let w = 0;
  for (const ch of text) w += charWidth(ch, font);
  return (w * 1.04 + letterSpacing * Math.max(0, text.length - 1)) * size;
}

export function wrap(text: string, size: number, maxW: number, font: FontKey, ls = 0): string[] {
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

/** Largest size from `start` down to `min` at which the text wraps into `maxLines` lines inside the box. */
export function fit(text: string, box: { w: number; h: number }, o: { start: number; min: number; maxLines: number; lh: number; font: FontKey; ls: number }) {
  for (let size = o.start; size >= o.min; size *= 0.95) {
    const lines = wrap(text, size, box.w, o.font, o.ls);
    const widest = Math.max(...lines.map((l) => measure(l, size, o.font, o.ls)));
    if (lines.length <= o.maxLines && lines.length * size * o.lh <= box.h && widest <= box.w) return { size: Math.floor(size), lines };
  }
  return null;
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

// ---- planning --------------------------------------------------------------------------------------------------

const SCRIM_ALPHA = 0.86;

type TextPlan = { blocks: TextBlock[]; box: Rect };

/** Headline (and supporting line, when it fits) laid out in `area`, aligned to its bottom or middle. */
function planText(p: Parsed, area: Rect, color: string, anchor: "start" | "middle", valign: "bottom" | "middle", f: Format, kit: Kit): TextPlan | null {
  const wide = f.width / f.height > 1.5;
  const head = fit(p.headline, area, {
    start: f.height * (wide ? 0.22 : 0.12), min: f.height * (wide ? 0.07 : 0.045), maxLines: wide ? 2 : 4, lh: 1.0, font: kit.type.display, ls: -0.02,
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
  const total = headH + (support ? gap + support.lines.length * support.size * 1.3 : 0);
  const top = valign === "bottom" ? area.y + area.h - total : area.y + (area.h - total) / 2;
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
  return { blocks, box: union(blocks.map((b) => b.box)) };
}

function logoRect(kit: Kit, f: Format, safe: Rect, align: "start" | "middle", scale = 1): Rect {
  const wide = f.width / f.height > 1.5;
  let h = f.height * (wide ? 0.13 : 0.08) * scale;
  let w = h * kit.logo.aspect;
  if (w > safe.w * 0.4) [w, h] = [safe.w * 0.4, (safe.w * 0.4) / kit.logo.aspect];
  return { x: align === "middle" ? safe.x + (safe.w - w) / 2 : safe.x, y: safe.y, w, h };
}

function checksFor(kit: Kit, f: Format, p: Parsed | null, safe: Rect, logo: Rect, clear: Rect, text: TextPlan | null, scrimRects: Rect[], contrastInfo: { ratio: number; how: string } | null): Check[] {
  const out: Check[] = [];
  out.push({ name: "Logo integrity", pass: true, onFail: "discard", detail: `kit file placed at its own ratio ${kit.logo.aspect.toFixed(2)}, not generated` });
  const intruders = [...(text ? [text.box] : []), ...scrimRects].filter((r) => overlaps(r, clear));
  out.push({ name: "Clear space", pass: !intruders.length, onFail: "re-plan", detail: intruders.length ? "text or scrim enters the logo's clear space" : `${kit.rules.logoClearSpace} × logo height kept clear` });
  out.push({ name: "Color accuracy", pass: true, onFail: "discard", detail: "flat brand areas use exact kit values" });
  if (contrastInfo) {
    const ok = contrastInfo.ratio >= kit.rules.minTextContrast;
    out.push({ name: "Text contrast", pass: ok, onFail: "scrim", detail: `${contrastInfo.ratio.toFixed(2)}:1 ${contrastInfo.how} (kit minimum ${kit.rules.minTextContrast}:1)` });
  }
  const items = [logo, ...(text ? [text.box] : [])];
  const out_ = items.filter((r) => !inside(r, safe));
  out.push({ name: "Safe area", pass: !out_.length, onFail: "re-plan", detail: out_.length ? "headline or logo outside the safe area" : "headline and logo inside the safe area" });
  if (p && f.text) {
    const ok = p.headline.length <= f.maxChars;
    out.push({ name: "Text limits", pass: ok, onFail: "discard", detail: `headline ${p.headline.length}/${f.maxChars} characters` });
  }
  return out;
}

function finish(l: Omit<Layout, "pass" | "id">, seed: number): Layout {
  const r = (v: number) => Math.round(v * 100) / 100;
  const layers = l.layers.map((x) => {
    if (x.type === "fill" || x.type === "logo") return { ...x, rect: round(x.rect) };
    if (x.type === "text") return { ...x, block: { ...x.block, box: round(x.block.box), lines: x.block.lines.map((ln) => ({ ...ln, x: r(ln.x), y: r(ln.y) })) } };
    return x;
  });
  return { ...l, layers, safe: round(l.safe), logoClear: round(l.logoClear), id: `${l.format}-${l.variant}-${seed}`, pass: l.checks.every((c) => c.pass) };
}

/** Scrim colour and opacity so text passes the kit's contrast on any background pixel. */
function scrimFor(text: string, ground: string, min: number) {
  const soft = worstContrastOnScrim(text, ground, SCRIM_ALPHA);
  if (soft >= min) return { alpha: SCRIM_ALPHA, ratio: soft, how: `worst case on a ${Math.round(SCRIM_ALPHA * 100)}% scrim over any pixel` };
  return { alpha: 1, ratio: contrast(text, ground), how: "on an opaque scrim (a soft one was not enough)" };
}

function planVariant(variant: Exclude<Variant, "mark">, kit: Kit, f: Format, p: Parsed, seed: number): Layout | null {
  const W = f.width, H = f.height;
  const safe: Rect = { x: W * f.safe.left, y: H * f.safe.top, w: W * (1 - f.safe.left - f.safe.right), h: H * (1 - f.safe.top - f.safe.bottom) };
  const { text: textColor, ground } = textPair(kit);
  const accent = colorOf(kit, "accent");
  const wide = W / H > 1.5;
  const layers: Layer[] = [{ type: "background" }];

  // Up to two tries: if the scrim would touch the logo's clear space, the text area shrinks and the plan runs again.
  for (let attempt = 0; attempt < 2; attempt++) {
    const shrink = attempt * 0.12;
    let logo: Rect, area: Rect, anchor: "start" | "middle" = "start", valign: "bottom" | "middle" = "bottom";
    let panel: Rect | null = null;
    if (variant === "stack") {
      logo = logoRect(kit, f, safe, "start");
      const c = kit.rules.logoClearSpace * logo.h;
      const top = logo.y + logo.h + c * 2;
      area = { x: safe.x, y: top + safe.h * shrink, w: safe.w * (wide ? 0.72 : 1), h: safe.y + safe.h - top - safe.h * shrink };
    } else if (variant === "center") {
      logo = logoRect(kit, f, safe, "middle", 0.85);
      const c = kit.rules.logoClearSpace * logo.h;
      const top = logo.y + logo.h + c * 2;
      area = { x: safe.x + safe.w * 0.08, y: top + safe.h * shrink, w: safe.w * 0.84, h: safe.y + safe.h - top - safe.h * shrink };
      anchor = "middle";
      valign = "middle";
    } else {
      // panel: an opaque block in the kit ground; the generated scene shows beside (wide) or above (square) it.
      if (wide) panel = { x: 0, y: 0, w: safe.x + safe.w * 0.6, h: H };
      else panel = { x: 0, y: H * 0.5, w: W, h: H * 0.5 };
      const pSafe: Rect = wide ? { ...safe, w: panel.w - safe.x - W * 0.04 } : { x: safe.x, y: panel.y + H * 0.06, w: safe.w, h: safe.y + safe.h - panel.y - H * 0.06 };
      logo = logoRect(kit, f, pSafe, "start");
      const c = kit.rules.logoClearSpace * logo.h;
      const top = logo.y + logo.h + c * 2;
      area = { x: pSafe.x, y: top + pSafe.h * shrink, w: pSafe.w, h: pSafe.y + pSafe.h - top - pSafe.h * shrink };
    }
    const clearD = kit.rules.logoClearSpace * logo.h;
    const clear = inset(logo, clearD);
    const text = area.h > 0 ? planText(p, area, textColor, anchor, valign, f, kit) : null;
    if (!text) return null;

    const out: Layer[] = [...layers];
    const scrims: Rect[] = [];
    let contrastInfo: { ratio: number; how: string };
    if (panel) {
      out.push({ type: "fill", shape: "rect", rect: panel, color: ground, opacity: 1, radius: 0 });
      contrastInfo = { ratio: contrast(textColor, ground), how: "on the kit ground panel" };
      if (contrastInfo.ratio < kit.rules.minTextContrast) contrastInfo.how += ", no kit pair passes";
    } else {
      const s = scrimFor(textColor, ground, kit.rules.minTextContrast);
      const pad = Math.max(text.blocks[0].size * 0.35, H * 0.03);
      const rect = inset(text.box, pad);
      scrims.push(rect);
      out.push({ type: "fill", shape: "rect", rect, color: ground, opacity: s.alpha, radius: pad * 0.8 });
      // The logo sits on a chip of the ground colour so it reads on any scene.
      const chip = inset(logo, logo.h * 0.22);
      out.push({ type: "fill", shape: "rect", rect: chip, color: ground, opacity: s.alpha, radius: logo.h * 0.3 });
      contrastInfo = { ratio: s.ratio, how: s.how };
    }
    if (accent && variant !== "center") {
      const hb = text.blocks[0].box;
      out.push({ type: "fill", shape: "rect", rect: { x: hb.x, y: hb.y - H * 0.03, w: Math.min(hb.w, W * 0.06), h: Math.max(4, H * 0.008) }, color: accent, opacity: 1, radius: 2 });
    }
    out.push({ type: "logo", rect: logo });
    for (const b of text.blocks) out.push({ type: "text", block: b });

    const checks = checksFor(kit, f, p, safe, logo, clear, text, scrims, contrastInfo);
    const clearOk = checks.find((c) => c.name === "Clear space")!.pass;
    if (!clearOk && attempt === 0) continue;
    return finish({ variant, format: f.id, width: W, height: H, ground, usesBackground: true, layers: out, safe, logoClear: clear, checks }, seed);
  }
  return null;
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
  const checks = checksFor(kit, f, null, safe, logo, clear, null, [], null);
  return finish({ variant: "mark", format: f.id, width: W, height: H, ground: groundColor, usesBackground: false, layers, safe, logoClear: clear, checks }, seed);
}

/** Several compositions for one request: same kit, same text, different layout. */
export function planLayouts(kit: Kit, f: Format, p: Parsed | null, seed: number): Layout[] {
  if (!f.text || !p) {
    const grounds = [...new Set([colorOf(kit, "ground"), colorOf(kit, "text"), colorOf(kit, "accent")].filter(Boolean) as string[])];
    return grounds.slice(0, 3).map((g) => planMark(kit, f, g, seed));
  }
  return (["stack", "center", "panel"] as const).map((v) => planVariant(v, kit, f, p, seed)).filter((l): l is Layout => l !== null);
}

// ---- mock background -------------------------------------------------------------------------------------------

/** Mock mode only: a seeded flat-shape scene from the kit palette, standing in for the GPU result. */
export function mockBackground(palette: string[], W: number, H: number, seed: number): Layer[] {
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
  const out: Layer[] = [{ type: "fill", shape: "rect", rect: { x: 0, y: 0, w: W, h: H }, color: palette[0], opacity: 1, radius: 0 }];
  for (let i = 0; i < 5; i++) {
    const d = Math.max(W, H) * (0.25 + rnd() * 0.5);
    out.push({ type: "fill", shape: "circle", rect: { x: W * rnd() - d / 4, y: H * rnd() - d / 2, w: d, h: d }, color: palette[1 + (i % Math.max(1, palette.length - 1))] ?? palette[0], opacity: 0.35 + rnd() * 0.4, radius: 0 });
  }
  return out;
}
