import { boxContrast, matchFormat, type Px, type TextLine } from "./audit.ts";
import { hexToRgb, type RGB } from "./color.ts";
import type { Box } from "./figure-read.ts";
import { formatById, type FormatId } from "./formats.ts";
import type { Kit } from "./kit.ts";
import { BG_STYLES, statFigure, type BgStyle, type Layout } from "./layout.ts";
import { parseAnnouncement } from "./parse.ts";
import { adaptFrame } from "./design/adapt.ts";
import { autoFixFrame, checkFrame, minTextSize } from "./design/checks.ts";
import { flattenFrame } from "./design/flatten.ts";
import { absRect, emptyDoc, safeOf, textHeight, textLines, WEIGHTS, type Doc, type FontRole, type FrameNode, type Node, type Paint, type TextNode, type Weight } from "./design/model.ts";
import { addNode, makeNode, normalize } from "./design/ops.ts";

/**
 * My templates (update 37): a team's own post becomes its template. The brand audit's readings of one uploaded image
 * (text lines with their boxes, the kit logo, the background) become a layout in the kit's colors and type: where
 * the headline, supporting line and figure go, how big and how aligned, where the logo sits, and whether the ground
 * is solid, a gradient or a photo (which becomes a photo slot). The image itself is never kept: a template is only
 * geometry and kit roles, in the pixels of its X format. Any /design frame can be saved the same way, which is how a
 * read template is reviewed and fixed. Everything here is pure; the page keeps the list in this browser.
 */

export type SlotRole = "headline" | "body" | "figure" | "fixed";
export type TplText = {
  role: SlotRole; x: number; y: number; w: number; h: number; size: number; weight: Weight; color: Paint; align: "start" | "middle";
  font: FontRole; lineHeight: number;
  /** The words of a fixed text (a handle, a URL); for the other roles the words the post had, as an example. */
  text: string;
};
export type TplShape = { shape: "rect" | "ellipse"; x: number; y: number; w: number; h: number; fill: Paint; opacity: number; radius: number; photo: boolean };
export type MyTemplate = {
  v: 1; id: string; name: string; format: FormatId; fill: Paint; scene: BgStyle | null;
  logo: { x: number; y: number; w: number } | null; texts: TplText[]; shapes: TplShape[]; created: number; source: "post" | "design";
};

export const MY_TEMPLATES_KEY = "lumeo.templates.v1";
export const MAX_TEMPLATES = 24;
export const SLOT_NAME: Record<Exclude<SlotRole, "fixed">, string> = { headline: "Headline slot", body: "Supporting line slot", figure: "Figure slot" };
export const PHOTO_SLOT = "Photo slot";
export const newTemplateId = () => `tpl_${Math.random().toString(36).slice(2, 10)}`;

// ---- reading a post -------------------------------------------------------------------------------------------

export type PostBackground = { ground: string; gradient: boolean; photo: Box | null };
export type PostReading = { width: number; height: number; lines: TextLine[]; inks: (string | null)[]; logo: Box | null; background: PostBackground };

const GRID = 16;
const hex = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
const overlapsBox = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * The ground behind the text: the image cut into a 16 × 16 grid, cells under text or the logo left out. Flat cells
 * give the ground color (their median) and, when their brightness runs across the image, a gradient; busy cells
 * (a photo, an illustration) that cover enough of the image give the photo area, the box around them.
 */
export function readBackground(px: Px, exclude: Box[]): PostBackground {
  const cw = px.width / GRID, ch = px.height / GRID;
  const flat: { c: RGB; l: number }[] = [];
  const busy: { gx: number; gy: number }[] = [];
  for (let gy = 0; gy < GRID; gy++) for (let gx = 0; gx < GRID; gx++) {
    const cell: Box = { x0: gx * cw, y0: gy * ch, x1: (gx + 1) * cw, y1: (gy + 1) * ch };
    if (exclude.some((b) => overlapsBox(b, cell))) continue;
    let n = 0, sr = 0, sg = 0, sb = 0, sl = 0, sl2 = 0;
    const step = Math.max(1, Math.floor(Math.min(cw, ch) / 8));
    for (let y = Math.floor(cell.y0); y < cell.y1; y += step) for (let x = Math.floor(cell.x0); x < cell.x1; x += step) {
      const i = (y * px.width + x) * 4;
      const r = px.data[i], g = px.data[i + 1], b = px.data[i + 2], l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      n++; sr += r; sg += g; sb += b; sl += l; sl2 += l * l;
    }
    if (!n) continue;
    const sd = Math.sqrt(Math.max(0, sl2 / n - (sl / n) ** 2));
    if (sd > 18) busy.push({ gx, gy });
    else flat.push({ c: [sr / n, sg / n, sb / n], l: sl / n });
  }
  const sorted = [...flat].sort((a, b) => a.l - b.l);
  const mid = sorted[Math.floor(sorted.length / 2)]?.c ?? [0, 0, 0];
  const lo = sorted[Math.floor(sorted.length * 0.1)]?.l ?? 0, hi = sorted[Math.floor(sorted.length * 0.9)]?.l ?? 0;
  // The photo: the largest group of touching busy cells (8 neighbours), when it covers enough of the image. Small
  // busy spots (an icon, a pill, a sticker) are not a photo.
  const isBusy = new Set(busy.map((b) => b.gy * GRID + b.gx));
  const seen = new Set<number>();
  let best: number[] = [];
  for (const start of isBusy) {
    if (seen.has(start)) continue;
    const group: number[] = [], todo = [start];
    seen.add(start);
    while (todo.length) {
      const c = todo.pop()!;
      group.push(c);
      const gx = c % GRID, gy = Math.floor(c / GRID);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = gx + dx, ny = gy + dy, n = ny * GRID + nx;
        if (nx >= 0 && ny >= 0 && nx < GRID && ny < GRID && isBusy.has(n) && !seen.has(n)) { seen.add(n); todo.push(n); }
      }
    }
    if (group.length > best.length) best = group;
  }
  let photo: Box | null = null;
  if (best.length >= GRID * GRID * 0.1) {
    const xs = best.map((c) => c % GRID), ys = best.map((c) => Math.floor(c / GRID));
    photo = { x0: Math.min(...xs) * cw, y0: Math.min(...ys) * ch, x1: (Math.max(...xs) + 1) * cw, y1: (Math.max(...ys) + 1) * ch };
  }
  return { ground: hex(mid), gradient: hi - lo > 28, photo };
}

/** Everything a template needs from one uploaded image, read in the browser. */
export function readPost(px: Px, lines: TextLine[], logo: Box | null): PostReading {
  return {
    width: px.width, height: px.height, lines, logo,
    inks: lines.map((l) => boxContrast(px, l.box)?.ink ?? null),
    background: readBackground(px, [...lines.map((l) => l.box), ...(logo ? [logo] : [])]),
  };
}

/** The kit role nearest to a color. */
export function nearestRole(kit: Kit, color: string): Paint {
  const c = hexToRgb(color);
  let best = kit.colors[0];
  let bd = Infinity;
  for (const k of kit.colors) {
    const v = hexToRgb(k.value);
    // Plain RGB distance, plus how colorful each is: a grey line of text is the kit's text color, not its orange.
    const chroma = (x: number[]) => Math.max(...x) - Math.min(...x);
    const d = (v[0] - c[0]) ** 2 + (v[1] - c[1]) ** 2 + (v[2] - c[2]) ** 2 + 2 * (chroma(v) - chroma(c)) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  return best.role;
}

type Block = { lines: number[]; box: Box; height: number; text: string };
const FIGURE_ONLY = /^[\s$€£¥+\-−]*\d[\d.,]*\s*(%|[kKmMbB]|x)?\+?$/;

/** Lines that belong together (same size, stacked, overlapping across) as one block of text. */
export function groupLines(lines: TextLine[]): Block[] {
  const blocks: Block[] = [];
  lines.forEach((l, i) => {
    const last = blocks[blocks.length - 1];
    const ratio = last ? l.height / last.height : 0;
    if (last && ratio > 0.75 && ratio < 1.33 && l.box.y0 - last.box.y1 < l.height * 0.9 && l.box.x0 < last.box.x1 && last.box.x0 < l.box.x1) {
      last.lines.push(i);
      last.box = { x0: Math.min(last.box.x0, l.box.x0), y0: last.box.y0, x1: Math.max(last.box.x1, l.box.x1), y1: Math.max(last.box.y1, l.box.y1) };
      last.text = `${last.text} ${l.text}`;
    } else blocks.push({ lines: [i], box: { ...l.box }, height: l.height, text: l.text });
  });
  return blocks;
}

type R = { x: number; y: number; w: number; h: number };
/**
 * Room for a slot: a text placed at `r` may grow to the right (or both ways when centered) up to the safe area or
 * the nearest thing beside it, and down to the next thing below it, so a longer sentence still fits the slot.
 */
function room(r: R, align: "start" | "middle", others: R[], safe: R): R {
  const gap = safe.w * 0.03;
  let right = safe.x + safe.w, left = safe.x, bottom = safe.y + safe.h;
  for (const o of others) {
    const besideY = o.y < r.y + r.h && r.y < o.y + o.h;
    if (besideY && o.x >= r.x + r.w) right = Math.min(right, o.x - gap);
    if (besideY && o.x + o.w <= r.x) left = Math.max(left, o.x + o.w + gap);
    const belowX = o.x < r.x + r.w && r.x < o.x + o.w;
    if (belowX && o.y >= r.y + r.h) bottom = Math.min(bottom, o.y - gap);
  }
  const h = Math.max(r.h, bottom - r.y);
  if (align === "start") return { x: r.x, y: r.y, w: Math.max(r.w, right - r.x), h };
  const cx = r.x + r.w / 2, half = Math.max(r.w / 2, Math.min(cx - left, right - cx));
  return { x: cx - half, y: r.y, w: half * 2, h };
}

/** OCR boxes hug the ink; a text box starts above the caps and needs a full line height per line. */
const fitRoom = (r: R, size: number, lines: number): R => ({ ...r, y: r.y - size * 0.2, h: Math.max(r.h, size * (1.25 + (lines - 1) * 1.1)) });

const nearestWeight = (w: number): Weight => WEIGHTS.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));

/**
 * One read post as a template in the kit. The largest text is the headline, a short number on its own the figure,
 * the next largest block the supporting line, the rest fixed text (a handle, a URL). Sizes are scaled to the X format
 * the image matches; colors go to the nearest kit role. An estimate: the person reviews it in /design.
 */
export function templateFromPost(r: PostReading, kit: Kit, name: string, now = Date.now()): MyTemplate {
  const f = matchFormat(r.width, r.height).format;
  const sx = f.width / r.width, sy = f.height / r.height;
  const toR = (b: Box): R => ({ x: b.x0 * sx, y: b.y0 * sy, w: (b.x1 - b.x0) * sx, h: (b.y1 - b.y0) * sy });
  const fill = nearestRole(kit, r.background.ground);
  const scene: BgStyle | null = r.background.gradient && !r.background.photo ? "calm" : null;
  // Words inside the photo (a screenshot, a mockup) are part of the picture, not the post's own text.
  const ph = r.background.photo;
  const inPhoto = (b: Box) => !!ph && Math.max(0, Math.min(b.x1, ph.x1) - Math.max(b.x0, ph.x0)) * Math.max(0, Math.min(b.y1, ph.y1) - Math.max(b.y0, ph.y0)) > 0.6 * (b.x1 - b.x0) * (b.y1 - b.y0);
  const kept = r.lines.map((l, i) => ({ l, ink: r.inks[i] })).filter((x) => !inPhoto(x.l.box));
  const blocks = groupLines(kept.map((x) => x.l));
  const roles: SlotRole[] = blocks.map(() => "fixed");
  const fig = blocks.findIndex((b) => b.text.length <= 12 && FIGURE_ONLY.test(b.text));
  if (fig >= 0) roles[fig] = "figure";
  const rest = blocks.map((b, i) => i).filter((i) => roles[i] === "fixed").sort((a, b) => blocks[b].height - blocks[a].height || blocks[a].box.y0 - blocks[b].box.y0);
  if (rest.length) roles[rest[0]] = "headline";
  // The supporting line: the nearest sentence under the headline (posts put it right below), else the next largest.
  const head = rest.length ? blocks[rest[0]].box : null;
  const words = rest.slice(1).filter((i) => blocks[i].text.length >= 8);
  const below = head ? words.filter((i) => blocks[i].box.y0 >= head.y1 - 2).sort((a, b) => blocks[a].box.y0 - blocks[b].box.y0) : [];
  const body = below[0] ?? words[0];
  if (body !== undefined) roles[body] = "body";

  const safe = safeOf({ w: f.width, h: f.height, format: f.id } as FrameNode);
  const photo = r.background.photo ? toR(r.background.photo) : null;
  const logoR = r.logo ? toR(r.logo) : null;
  const rects = blocks.map((b) => toR(b.box));
  let texts: TplText[] = blocks.slice(0, 8).map((b, i) => {
    const ls = b.lines.map((j) => kept[j].l);
    const rr = rects[i];
    const cx = rr.x + rr.w / 2;
    const middle = ls.length > 1
      ? Math.max(...ls.map((l) => l.box.x0)) - Math.min(...ls.map((l) => l.box.x0)) > Math.max(...ls.map((l) => (l.box.x0 + l.box.x1) / 2)) - Math.min(...ls.map((l) => (l.box.x0 + l.box.x1) / 2))
      : Math.abs(cx - f.width / 2) < f.width * 0.04;
    const align = middle ? "middle" : "start";
    const size = Math.max(10, Math.round(b.height * sy * 1.25));
    const role = roles[i];
    const others = [...rects.filter((_, j) => j !== i), ...(logoR ? [logoR] : []), ...(photo ? [photo] : [])];
    const ink = kept[b.lines[0]].ink;
    const big = role === "headline" || role === "figure";
    return {
      role, ...fitRoom(room(rr, align, others, safe), size, ls.length), size, weight: nearestWeight(big ? 800 : 500), color: ink ? nearestRole(kit, ink) : "text", align,
      font: big ? "display" : "body", lineHeight: ls.length > 1 ? Math.min(1.6, Math.max(0.9, ((ls[1].box.y0 - ls[0].box.y0) * sy) / size)) : big ? 1.05 : 1.3,
      text: b.text.slice(0, 120),
    };
  });
  // Stray marks (one or two letters) are not text. The kit's clear space around the logo: a fixed text set inside it
  // (a wordmark or a kicker beside the logo) belongs to the logo lockup and is left out; a slot moves just out of it.
  texts = texts.filter((t) => t.role !== "fixed" || (t.text.match(/[\p{L}\p{N}]/gu) ?? []).length >= 3);
  if (logoR) {
    const c = kit.rules.logoClearSpace * logoR.h;
    const hit = (t: TplText) => t.x < logoR.x + logoR.w + c && logoR.x - c < t.x + t.w && t.y < logoR.y + logoR.h + c && logoR.y - c < t.y + t.h;
    texts = texts.filter((t) => t.role !== "fixed" || !hit(t));
    for (const t of texts) {
      if (!hit(t)) continue;
      const besideRow = t.y < logoR.y + logoR.h && logoR.y < t.y + t.h;
      if (besideRow && t.x >= logoR.x && t.align === "start") { const nx = logoR.x + logoR.w + c + 1; t.w = Math.max(t.size, t.w - (nx - t.x)); t.x = nx; }
      else {
        // Down out of the clear space; what sits below it moves down with it, so nothing new overlaps.
        const dy = logoR.y + logoR.h + c + 1 - t.y;
        for (const o of texts) if (o !== t && o.y >= t.y) o.y += dy;
        t.y += dy;
      }
    }
  }
  const shapes: TplShape[] = photo ? [{ shape: "rect", ...photo, fill: fill === "accent" ? "text" : "accent", opacity: 0.35, radius: 0, photo: true }] : [];
  return { v: 1, id: newTemplateId(), name: name.trim().slice(0, 40) || "My template", format: f.id, fill, scene, logo: logoR ? { x: logoR.x, y: logoR.y, w: logoR.w } : null, texts, shapes, created: now, source: "post" };
}

// ---- a template as a frame, and back ----------------------------------------------------------------------------

/** A sentence that fills the template's slots with the words its post had (for previews and a first frame). */
export function exampleSentence(t: MyTemplate): string {
  const w = (r: SlotRole) => t.texts.find((x) => x.role === r)?.text.trim() ?? "";
  const head = [w("figure"), w("headline")].filter(Boolean).join(" ") || "Your headline";
  const body = w("body");
  return (body ? `${head.replace(/[:.]$/, "")}: ${body}` : head).slice(0, 160);
}

/** The words for each slot from one sentence: headline, supporting line, and the figure (taken out of the headline). */
export function slotWords(sentence: string, hasFigureSlot: boolean): { headline: string; body: string | null; figure: string | null } {
  const p = parseAnnouncement(sentence);
  const figure = hasFigureSlot ? statFigure(p) : null;
  let headline = p.headline;
  if (figure) {
    const without = headline.replace(figure, "").replace(/\s+/g, " ").replace(/^[\s:,.-]+|[\s:,-]+$/g, "");
    if ((without.match(/[\p{L}]/gu) ?? []).length >= 3) headline = without;
  }
  return { headline, body: p.support, figure };
}

/**
 * A template as a new frame in `kit` with `sentence` in its slots, at `at`. Each text keeps its slot's size unless
 * the words need more room, then it shrinks (never under the format's minimum). A slot with no words (no supporting
 * line, no figure) is left out. Then the six checks run and Auto-fix repairs what the new words break.
 */
export function templateToFrame(d: Doc, kit: Kit, t: MyTemplate, sentence: string, at: { x: number; y: number }, name?: string): { doc: Doc; id: string } | null {
  let words: ReturnType<typeof slotWords>;
  try { words = slotWords(sentence, t.texts.some((x) => x.role === "figure")); } catch { return null; }
  const frame = makeNode(kit, { type: "frame", format: t.format, name: name ?? t.name, fill: t.fill, scene: t.scene }, at.x, at.y, null) as FrameNode;
  let out = addNode(d, kit, frame);
  for (const s of t.shapes) {
    const n = { ...makeNode(kit, { type: s.shape, w: s.w, h: s.h, fill: s.fill }, s.x, s.y, frame.id), opacity: s.opacity, radius: s.radius } as Node;
    if (s.photo) n.name = PHOTO_SLOT;
    out = addNode(out, kit, n);
  }
  if (t.logo) out = addNode(out, kit, makeNode(kit, { type: "logo", w: t.logo.w }, t.logo.x, t.logo.y, frame.id));
  const min = minTextSize(frame);
  for (const s of t.texts) {
    const text = s.role === "headline" ? words.headline : s.role === "body" ? words.body : s.role === "figure" ? words.figure : s.text;
    if (!text) continue;
    const n = makeNode(kit, { type: "text", text, size: s.size, font: s.font, weight: s.weight, role: s.role === "headline" || s.role === "figure" ? "headline" : "body", color: s.color, w: s.w }, s.x, s.y, frame.id) as TextNode;
    const node: TextNode = { ...n, align: s.align, lineHeight: s.lineHeight, letterSpacing: s.font === "display" ? -0.02 : 0, name: s.role === "fixed" ? "Text" : SLOT_NAME[s.role] };
    while (node.size > min && textHeight(node, textLines(kit, node).length) > s.h * 1.02) node.size = Math.max(min, Math.floor(node.size * 0.94));
    node.h = textHeight(node, textLines(kit, node).length);
    out = addNode(out, kit, node);
  }
  out = normalize(out, kit);
  if (!checkFrame(out, kit, frame.id).pass) out = autoFixFrame(out, kit, frame.id);
  return { doc: out, id: frame.id };
}

/**
 * A /design frame as a template (how a read template is reviewed, and how any frame becomes one). Texts named as
 * slots keep their role; without named slots the first headline-role text is the headline and the first body text
 * the supporting line; other texts stay fixed. Pictures become photo slots: the picture itself is not kept.
 */
export function frameToTemplate(d: Doc, kit: Kit, frameId: string, name: string, now = Date.now()): MyTemplate | null {
  const frame = d.nodes[frameId];
  if (!frame || frame.type !== "frame" || !frame.format) return null;
  const o = absRect(d, frameId);
  const kids: Node[] = [];
  const walk = (id: string) => { for (const c of (d.nodes[id] as FrameNode).children) { const n = d.nodes[c]; if (!n || n.hidden) continue; kids.push(n); if (n.type === "frame") walk(c); } };
  walk(frameId);
  const rel = (n: Node): R => { const a = absRect(d, n.id); return { x: a.x - o.x, y: a.y - o.y, w: a.w, h: a.h }; };
  const textNodes = kids.filter((n): n is TextNode => n.type === "text");
  const byName = (s: string) => textNodes.find((n) => n.name === s);
  const head = byName(SLOT_NAME.headline) ?? textNodes.find((n) => n.role === "headline" && n.name !== SLOT_NAME.figure);
  const body = byName(SLOT_NAME.body) ?? textNodes.find((n) => n.role === "body" && n !== head);
  const fig = byName(SLOT_NAME.figure);
  const safe = safeOf(frame);
  const rects = kids.filter((n) => n.type !== "frame").map((n) => ({ n, r: rel(n) }));
  const texts: TplText[] = textNodes.slice(0, 8).map((n) => {
    const role: SlotRole = n === head ? "headline" : n === body ? "body" : n === fig ? "figure" : "fixed";
    const r = rel(n);
    return {
      role, ...(role === "fixed" ? r : room(r, n.align, rects.filter((x) => x.n !== n).map((x) => x.r), safe)),
      size: n.size, weight: n.weight, color: n.color, align: n.align, font: n.font, lineHeight: n.lineHeight, text: n.text.slice(0, 120),
    };
  });
  const shapes: TplShape[] = kids.flatMap((n): TplShape[] => {
    const r = rel(n);
    if (n.type === "rect" || n.type === "ellipse") return [{ shape: n.type, ...r, fill: n.fill, opacity: n.opacity, radius: n.radius, photo: n.name === PHOTO_SLOT }];
    if (n.type === "image") return [{ shape: "rect", ...r, fill: "accent", opacity: 0.35, radius: n.radius, photo: true }];
    return [];
  }).slice(0, 12);
  const logo = kids.find((n) => n.type === "logo");
  return {
    v: 1, id: newTemplateId(), name: name.trim().slice(0, 40) || "My template", format: frame.format, fill: frame.fill ?? "ground", scene: frame.scene,
    logo: logo ? { x: rel(logo).x, y: rel(logo).y, w: logo.w } : null, texts, shapes, created: now, source: "design",
  };
}

/**
 * A template as a studio Layout for one sentence, in `format` (the template's own, or adapted to another X format).
 * Its checks are the design checks of the frame it came from, so the studio shows the same pass or fail.
 */
export function templateLayout(t: MyTemplate, kit: Kit, sentence: string, format: FormatId = t.format): Layout | null {
  const made = templateToFrame(emptyDoc(), kit, t, sentence, { x: 0, y: 0 });
  if (!made) return null;
  let { doc, id } = made;
  if (format !== t.format) {
    if (!formatById(format)?.text) return null;
    const a = adaptFrame(doc, kit, id, format, { x: 0, y: 0 });
    doc = a.doc; id = a.id;
  }
  const rep = checkFrame(doc, kit, id);
  const { layout } = flattenFrame(doc, kit, id);
  return { ...layout, id: `mine-${t.id}-${format}`, variant: "mine", checks: rep.checks.map(({ name, pass, detail, onFail }) => ({ name, pass, detail, onFail })), pass: rep.pass };
}

// ---- storage ----------------------------------------------------------------------------------------------------

const ROLES: SlotRole[] = ["headline", "body", "figure", "fixed"];
const PAINTS: Paint[] = ["ground", "accent", "text", "extra"];
const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const paint = (v: unknown): Paint => (PAINTS.includes(v as Paint) ? (v as Paint) : "text");

/** One template from storage, a file or the account, checked field by field. Null when it cannot be trusted. */
export function cleanTemplate(v: unknown): MyTemplate | null {
  const t = v as Partial<MyTemplate>;
  if (!t || typeof t !== "object" || t.v !== 1) return null;
  const f = typeof t.format === "string" ? formatById(t.format) : null;
  if (!f?.text || !Array.isArray(t.texts) || !Array.isArray(t.shapes)) return null;
  const W = f.width * 2, H = f.height * 2;
  const box = (o: Record<string, unknown>) => {
    const x = num(o.x, -W, W), y = num(o.y, -H, H), w = num(o.w, 1, W), h = num(o.h, 1, H);
    return x === null || y === null || w === null || h === null ? null : { x, y, w, h };
  };
  const texts = t.texts.slice(0, 8).flatMap((raw): TplText[] => {
    const o = raw as unknown as Record<string, unknown>;
    const b = box(o), size = num(o.size, 6, 600), lh = num(o.lineHeight, 0.7, 3);
    if (!b || !size || !lh || !ROLES.includes(o.role as SlotRole) || typeof o.text !== "string") return [];
    return [{
      role: o.role as SlotRole, ...b, size, lineHeight: lh, weight: WEIGHTS.includes(o.weight as Weight) ? (o.weight as Weight) : 700, color: paint(o.color),
      align: o.align === "middle" ? "middle" : "start", font: o.font === "body" ? "body" : "display", text: o.text.slice(0, 120),
    }];
  });
  const shapes = t.shapes.slice(0, 12).flatMap((raw): TplShape[] => {
    const o = raw as unknown as Record<string, unknown>;
    const b = box(o);
    if (!b) return [];
    return [{ shape: o.shape === "ellipse" ? "ellipse" : "rect", ...b, fill: paint(o.fill), opacity: num(o.opacity, 0, 1) ?? 1, radius: num(o.radius, 0, 5000) ?? 0, photo: o.photo === true }];
  });
  const lg = t.logo as Record<string, unknown> | null | undefined;
  const logo = lg && num(lg.x, -W, W) !== null && num(lg.y, -H, H) !== null && num(lg.w, 4, W) ? { x: lg.x as number, y: lg.y as number, w: lg.w as number } : null;
  return {
    v: 1, id: typeof t.id === "string" && /^[\w-]{1,40}$/.test(t.id) ? t.id : newTemplateId(), name: typeof t.name === "string" && t.name.trim() ? t.name.trim().slice(0, 40) : "My template",
    format: f.id, fill: PAINTS.includes(t.fill as Paint) ? (t.fill as Paint) : "ground", scene: BG_STYLES.includes(t.scene as BgStyle) ? (t.scene as BgStyle) : null,
    logo, texts, shapes, created: num(t.created, 0, 1e14) ?? 0, source: t.source === "design" ? "design" : "post",
  };
}

/** The list in browser storage (newest first, at most MAX_TEMPLATES). Never throws. */
export function readTemplates(raw: string | null): MyTemplate[] {
  try {
    const o = raw ? (JSON.parse(raw) as { templates?: unknown[] }) : null;
    return (Array.isArray(o?.templates) ? o.templates : []).map(cleanTemplate).filter((t): t is MyTemplate => !!t).slice(0, MAX_TEMPLATES);
  } catch {
    return [];
  }
}
export const templatesJson = (ts: MyTemplate[]) => JSON.stringify({ templates: ts.slice(0, MAX_TEMPLATES) });

/** Adds or replaces (same id) a template at the front; the oldest drops off past the cap. */
export const upsertTemplate = (ts: MyTemplate[], t: MyTemplate) => [t, ...ts.filter((x) => x.id !== t.id)].slice(0, MAX_TEMPLATES);

/** Templates from two devices as one list: same id keeps the newer copy, then newest first. */
export function mergeTemplates(a: MyTemplate[], b: MyTemplate[]): MyTemplate[] {
  const byId = new Map<string, MyTemplate>();
  for (const t of [...a, ...b]) { const k = byId.get(t.id); if (!k || t.created > k.created) byId.set(t.id, t); }
  return [...byId.values()].sort((x, y) => y.created - x.created).slice(0, MAX_TEMPLATES);
}

