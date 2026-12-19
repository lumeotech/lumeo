import { boxContrast, matchFormat, type Px, type TextLine } from "./audit.ts";
import { hexToRgb, type RGB } from "./color.ts";
import type { Box } from "./figure-read.ts";
import { formatById, type FormatId } from "./formats.ts";
import type { Kit } from "./kit.ts";
import { BG_STYLES, statFigure, type BgStyle, type Layout } from "./layout.ts";
import { parseAnnouncement } from "./parse.ts";
import { adaptFrame } from "./design/sizes.ts";
import { autoFixFrame, checkFrame, minTextSize } from "./design/checks.ts";
import { cleanNode } from "./design/file.ts";
import { flattenFrame } from "./design/flatten.ts";
import {
  absRect, emptyDoc, newNodeId, safeOf, textHeight, textLines, textNaturalWidth, WEIGHTS, type Doc, type FontRole, type FrameNode, type Node, type Paint, type ShapeNode, type TextNode, type Weight,
} from "./design/model.ts";
import { addNode, makeNode, normalize } from "./design/ops.ts";

/**
 * My templates (update 37): a team's own post becomes its template. The brand audit's readings of one uploaded image
 * (text lines with their boxes, the kit logo, the background) become a layout in the kit's colors and type: where
 * the headline, supporting line and figure go, how big and how aligned, where the logo sits, and whether the ground
 * is solid, a gradient or a photo (which becomes a photo slot). Any /design frame can be saved the same way, which is
 * how a read template is reviewed and fixed, and how Lumeo's own ad templates are made (src/lib/ad-templates.ts).
 *
 * A template is a frame's layers as Design nodes in kit roles (so cards, effects and paint order survive), with the
 * texts that take the sentence named as slots. Pictures are never kept: an image becomes a photo slot. Everything
 * here is pure; the page keeps the list in this browser (and the account, when signed in).
 */

export type SlotRole = "headline" | "headlineEnd" | "body" | "figure" | "link" | "fixed";
export const SLOT_NAME: Record<Exclude<SlotRole, "fixed">, string> = {
  headline: "Headline slot", headlineEnd: "Headline end slot", body: "Supporting line slot", figure: "Figure slot", link: "Link slot",
};
const SLOT_BY_NAME = Object.fromEntries(Object.entries(SLOT_NAME).map(([k, v]) => [v, k])) as Record<string, Exclude<SlotRole, "fixed">>;
/** The slot a layer is, by its name (a text named "Headline slot" takes the headline, and so on). */
export const slotOf = (n: Node): SlotRole => (n.type === "text" && SLOT_BY_NAME[n.name]) || "fixed";
export const PHOTO_SLOT = "Photo slot";
/** How far a slot's text may grow before it shrinks to fit. */
export type Room = { w: number; h: number };
export type MyTemplate = {
  v: 2; id: string; name: string; format: FormatId; fill: Paint | null; scene: BgStyle | null;
  /** The frame's layers in paint order, positions relative to their parent (top level: to the frame). */
  nodes: Record<string, Node>; children: string[]; room: Record<string, Room>;
  created: number; source: "post" | "design" | "lumeo" | "community";
};

export const MY_TEMPLATES_KEY = "lumeo.templates.v1";
export const MAX_TEMPLATES = 24;
export const MAX_TEMPLATE_NODES = 120;
export const newTemplateId = () => `tpl_${Math.random().toString(36).slice(2, 10)}`;

// ---- reading a post -------------------------------------------------------------------------------------------

export type PostBackground = { ground: string; gradient: boolean; photo: Box | null };
export type PostReading = { width: number; height: number; lines: TextLine[]; inks: (string | null)[]; sweeps: boolean[]; logo: Box | null; background: PostBackground };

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
    sweeps: lines.map((l) => isSweep(px, l.box)),
    background: readBackground(px, [...lines.map((l) => l.box), ...(logo ? [logo] : [])]),
  };
}

/** A line whose ink runs from one strong color to another across it (a gradient headline, as in the ads). */
function isSweep(px: Px, b: Box): boolean {
  const w = b.x1 - b.x0;
  if (w < 40) return false;
  const left = boxContrast(px, { ...b, x1: b.x0 + w * 0.22 })?.ink, right = boxContrast(px, { ...b, x0: b.x1 - w * 0.22 })?.ink;
  if (!left || !right) return false;
  const l = hexToRgb(left), r = hexToRgb(right);
  const chroma = (c: RGB) => Math.max(...c) - Math.min(...c);
  return chroma(l) > 70 && chroma(r) > 70 && Math.hypot(l[0] - r[0], l[1] - r[1], l[2] - r[2]) > 90;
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

/** A post text before it becomes a node: its slot, its box (with room to grow) and its type. */
type PlainText = {
  role: SlotRole; x: number; y: number; w: number; h: number; size: number; weight: Weight; color: Paint; align: "start" | "middle";
  font: FontRole; lineHeight: number; letterSpacing: number; sweep: boolean; text: string;
};

const textNode = (id: string, parent: string | null, t: Omit<PlainText, "role" | "h"> & { name: string; h?: number; role: "headline" | "body" }): TextNode => ({
  id, parent, name: t.name, type: "text", x: t.x, y: t.y, w: t.w, h: t.h ?? t.size * 1.2, opacity: 1, text: t.text, font: t.font, size: t.size, weight: t.weight, color: t.color,
  align: t.align, lineHeight: t.lineHeight, letterSpacing: t.letterSpacing, role: t.role, ...(t.sweep ? { sweep: true } : {}),
});

/**
 * One read post as a template in the kit. The largest text is the headline (its last line its own "end" slot when
 * the post set it in another color or a gradient, as ads do), a short number on its own the figure, the sentence
 * under the headline the supporting line, the rest fixed text (a handle, a URL); a short line in capitals is a mono
 * kicker. Sizes are scaled to the X format the image matches; colors go to the nearest kit role, a gradient to the
 * kit's sweep. A picture area becomes a photo slot drawn as a card. An estimate: the person reviews it in /design.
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
  const kept = r.lines.map((l, i) => ({ l, ink: r.inks[i], sweep: r.sweeps[i] ?? false })).filter((x) => !inPhoto(x.l.box));
  let blocks = groupLines(kept.map((x) => x.l));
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
  // The headline's last line in its own color or a gradient (the ad look) is the headline's end slot.
  const hb = roles.indexOf("headline");
  if (hb >= 0 && blocks[hb].lines.length >= 2) {
    const ls = blocks[hb].lines, last = kept[ls[ls.length - 1]], first = kept[ls[0]];
    const differs = last.sweep || (!!last.ink && !!first.ink && nearestRole(kit, last.ink) !== nearestRole(kit, first.ink));
    if (differs) {
      const a = blockOf(kept.map((x) => x.l), ls.slice(0, -1)), b = blockOf(kept.map((x) => x.l), ls.slice(-1));
      blocks = [...blocks.slice(0, hb), a, b, ...blocks.slice(hb + 1)];
      roles.splice(hb, 1, "headline", "headlineEnd");
    }
  }

  const safe = safeOf({ w: f.width, h: f.height, format: f.id } as FrameNode);
  const photo = r.background.photo ? toR(r.background.photo) : null;
  const logoR = r.logo ? toR(r.logo) : null;
  const rects = blocks.map((b) => toR(b.box));
  const headSize = hb >= 0 ? blocks[hb].height * sy * 1.25 : Infinity;
  let texts: PlainText[] = blocks.slice(0, 10).map((b, i) => {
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
    const big = role === "headline" || role === "headlineEnd" || role === "figure";
    // A short line in capitals, well under the headline's size: the kicker or tag, set in mono and spaced.
    const kicker = role === "fixed" && b.text.length <= 32 && /\p{Lu}/u.test(b.text) && b.text === b.text.toUpperCase() && size < headSize * 0.4;
    const sweep = b.lines.some((j) => kept[j].sweep) && (big || role === "body");
    return {
      role, ...fitRoom(room(rr, align, others, safe), size, ls.length), size, weight: nearestWeight(big ? 800 : kicker ? 500 : 500), color: ink ? nearestRole(kit, ink) : "text", align,
      font: big ? "display" : kicker ? "mono" : "body", letterSpacing: big ? -0.02 : kicker ? 0.16 : 0, sweep,
      lineHeight: ls.length > 1 ? Math.min(1.6, Math.max(0.9, ((ls[1].box.y0 - ls[0].box.y0) * sy) / size)) : big ? 1.05 : 1.3,
      text: b.text.slice(0, 120),
    };
  });
  // Stray marks (one or two letters) are not text. The kit's clear space around the logo: a fixed text set inside it
  // (a wordmark or a kicker beside the logo) belongs to the logo lockup and is left out; a slot moves just out of it.
  texts = texts.filter((t) => t.role !== "fixed" || (t.text.match(/[\p{L}\p{N}]/gu) ?? []).length >= 3);
  if (logoR) {
    const c = kit.rules.logoClearSpace * logoR.h;
    const hit = (t: PlainText) => t.x < logoR.x + logoR.w + c && logoR.x - c < t.x + t.w && t.y < logoR.y + logoR.h + c && logoR.y - c < t.y + t.h;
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

  const nodes: Record<string, Node> = {};
  const children: string[] = [];
  const room_: Record<string, Room> = {};
  let k = 0;
  const put = (n: Node) => { nodes[n.id] = n; children.push(n.id); };
  if (photo) {
    // A picture inside the post is a card: rounded, lifted by a soft shadow and edged in the kit's text color. A
    // picture that runs off the edge stays a plain area.
    const bleeds = photo.x <= 2 || photo.y <= 2 || photo.x + photo.w >= f.width - 2 || photo.y + photo.h >= f.height - 2;
    // A card is opaque (the ground, as the ads' white card on paper) so its shadow reads; an edge-to-edge area is a tint.
    const card: ShapeNode = bleeds
      ? { id: `t${k++}`, parent: null, name: PHOTO_SLOT, type: "rect", ...photo, opacity: 0.08, fill: fill === "text" ? "ground" : "text", radius: 0 }
      : { id: `t${k++}`, parent: null, name: PHOTO_SLOT, type: "rect", ...photo, opacity: 1, fill: "ground", radius: Math.round(Math.min(f.width, f.height) * 0.025),
        shadow: 0.6, stroke: { paint: "text", width: 2, opacity: 0.12 } };
    put(card);
  }
  if (logoR) put({ id: `t${k++}`, parent: null, name: "Logo", type: "logo", x: logoR.x, y: logoR.y, w: logoR.w, h: logoR.w / kit.logo.aspect, opacity: 1 });
  for (const t of texts) {
    const id = `t${k++}`;
    put(textNode(id, null, { ...t, name: t.role === "fixed" ? "Text" : SLOT_NAME[t.role], role: t.role === "body" || (t.role === "fixed" && !t.sweep && t.size < headSize * 0.5) ? "body" : "headline" }));
    if (t.role !== "fixed") room_[id] = { w: t.w, h: t.h };
  }
  return { v: 2, id: newTemplateId(), name: name.trim().slice(0, 40) || "My template", format: f.id, fill, scene, nodes, children, room: room_, created: now, source: "post" };
}

function blockOf(lines: TextLine[], idx: number[]): Block {
  const ls = idx.map((i) => lines[i]);
  return {
    lines: idx, height: Math.max(...ls.map((l) => l.height)), text: ls.map((l) => l.text).join(" "),
    box: { x0: Math.min(...ls.map((l) => l.box.x0)), y0: Math.min(...ls.map((l) => l.box.y0)), x1: Math.max(...ls.map((l) => l.box.x1)), y1: Math.max(...ls.map((l) => l.box.y1)) },
  };
}

// ---- a template as a frame, and back ----------------------------------------------------------------------------

const textsOf = (t: MyTemplate) => Object.values(t.nodes).filter((n): n is TextNode => n.type === "text");
const hasSlot = (t: MyTemplate, r: SlotRole) => textsOf(t).some((n) => slotOf(n) === r);

/** A sentence that fills the template's slots with the words its post had (for previews and a first frame). */
export function exampleSentence(t: MyTemplate): string {
  const w = (r: SlotRole) => textsOf(t).find((x) => slotOf(x) === r)?.text.trim() ?? "";
  const head = [w("figure"), w("headline"), w("headlineEnd")].filter(Boolean).join(" ") || "Your headline";
  const body = w("body"), link = w("link");
  return [body ? `${head.replace(/[:.]$/, "")}: ${body}` : head, link].filter(Boolean).join(" ").slice(0, 160);
}

/** A domain or link in a sentence (lumeo.technology/studio, https://x.com/team). */
const LINK = /\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?/i;

export type SlotWords = { headline: string; headlineEnd: string | null; body: string | null; figure: string | null; link: string | null };
/**
 * The words for each slot from one sentence: the headline (its last word or two in the end slot, when the template
 * has one), the supporting line, the figure (taken out of the headline) and a link (taken out of the sentence).
 */
export function slotWords(sentence: string, has: { figure?: boolean; end?: boolean; link?: boolean } = {}): SlotWords {
  let s = sentence, link: string | null = null;
  const m = has.link ? s.match(LINK) : null;
  if (m && m.index !== undefined) {
    link = m[0].replace(/^https?:\/\//i, "").replace(/[/.,]+$/, "");
    s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").replace(/[\s:,;-]+$/, "").trim() || s;
  }
  const p = parseAnnouncement(s);
  const figure = has.figure ? statFigure(p) : null;
  let headline = p.headline;
  if (figure) {
    const without = headline.replace(figure, "").replace(/\s+/g, " ").replace(/^[\s:,.-]+|[\s:,-]+$/g, "");
    if ((without.match(/[\p{L}]/gu) ?? []).length >= 3) headline = without;
  }
  let headlineEnd: string | null = null;
  if (has.end) {
    const ws = headline.split(" ");
    // The last word, or the last two when the last is short ("is live", "v2 is out").
    const n = ws.length >= 3 && ws[ws.length - 1].replace(/[^\p{L}\p{N}]/gu, "").length <= 3 ? 2 : 1;
    if (ws.length > n) { headlineEnd = ws.slice(-n).join(" "); headline = ws.slice(0, -n).join(" "); }
  }
  return { headline: cap(headline), headlineEnd, body: p.support ? cap(p.support) : p.support, figure, link };
}
/** A slot's words start with a capital ("sync in half the time" after a colon), unless the word is cased on purpose ("iPhone"). */
const cap = (s: string) => (/^\p{Ll}\p{Ll}/u.test(s) ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);

/** Fixed words may carry the kit's name: {brand} as written, {BRAND} in capitals. */
const fillTokens = (s: string, kit: Kit) => s.replace(/\{brand\}/g, kit.name).replace(/\{BRAND\}/g, kit.name.toUpperCase());

/**
 * A template as a new frame in `kit` with `sentence` in its slots, at `at`. Each slot keeps its type size unless
 * the words need more room than the slot has, then it shrinks (never under the format's minimum). A slot with no
 * words is left out, and so is a group that only held it (a link pill without a link). Then the six checks run and
 * Auto-fix repairs what the new words break.
 */
export function templateToFrame(d: Doc, kit: Kit, t: MyTemplate, sentence: string, at: { x: number; y: number }, name?: string): { doc: Doc; id: string } | null {
  let words: SlotWords;
  try { words = slotWords(sentence, { figure: hasSlot(t, "figure"), end: hasSlot(t, "headlineEnd"), link: hasSlot(t, "link") }); } catch { return null; }
  // A sentence without a number: its headline takes the figure's place, so the big slot is not left empty.
  if (hasSlot(t, "figure") && !words.figure && words.headline && !words.headlineEnd) words = { ...words, figure: words.headline, headline: "" };
  const wordFor = (r: SlotRole): string | null => (r === "fixed" ? null : words[r]);
  const frame = makeNode(kit, { type: "frame", format: t.format, name: name ?? t.name, fill: t.fill, scene: t.scene }, at.x, at.y, null) as FrameNode;
  let out = addNode(d, kit, frame);
  const skip = new Set<string>();
  for (const n of textsOf(t)) if (slotOf(n) !== "fixed" && !wordFor(slotOf(n))) skip.add(n.id);
  const textsUnder = (id: string): TextNode[] => {
    const n = t.nodes[id];
    return n?.type === "frame" ? n.children.flatMap((c) => (t.nodes[c]?.type === "text" ? [t.nodes[c] as TextNode] : textsUnder(c))) : [];
  };
  for (const n of Object.values(t.nodes)) {
    if (n.type !== "frame") continue;
    const ts = textsUnder(n.id);
    if (ts.length && ts.every((x) => skip.has(x.id))) skip.add(n.id);
  }
  const min = minTextSize(frame);
  const place = (tid: string, parent: string) => {
    const n = t.nodes[tid];
    if (!n || skip.has(tid)) return;
    const id = newNodeId();
    if (n.type === "frame") {
      out = addNode(out, kit, { ...n, id, parent, children: [] });
      n.children.forEach((c) => place(c, id));
      return;
    }
    if (n.type === "logo") { out = addNode(out, kit, { ...n, id, parent, h: n.w / kit.logo.aspect }); return; }
    if (n.type === "text") {
      const role = slotOf(n);
      const node: TextNode = { ...n, id, parent, text: role === "fixed" ? fillTokens(n.text, kit) : wordFor(role)! };
      const rm = t.room[tid];
      if (rm) {
        node.w = rm.w;
        node.autoWidth = false;
        while (node.size > min && textHeight(node, textLines(kit, node).length) > rm.h * 1.02) node.size = Math.max(min, Math.floor(node.size * 0.94));
        // No lone word on the last line: narrow the box (same number of lines) until a word moves down to keep it company.
        const count = textLines(kit, node).length;
        const lone = () => { const ls = textLines(kit, node); return ls.length > 1 && !ls[ls.length - 1].includes(" "); };
        for (let w = rm.w; lone() && w > rm.w * 0.55; ) {
          w = Math.floor(w * 0.96);
          const narrower = { ...node, w };
          if (textLines(kit, narrower).length !== count) break;
          node.w = w;
        }
      }
      if (node.autoWidth) node.w = Math.ceil(textNaturalWidth(kit, node) + 2);
      else if (role === "fixed") {
        // Fixed words read from a post keep to one line in the kit's typeface when it runs a little wider than the post's.
        const nat = Math.ceil(textNaturalWidth(kit, node) + 2);
        if (nat > node.w && nat <= node.w * 1.6) { if (node.align === "middle") node.x -= (nat - node.w) / 2; node.w = nat; }
      }
      node.h = textHeight(node, textLines(kit, node).length);
      out = addNode(out, kit, node);
      return;
    }
    out = addNode(out, kit, { ...n, id, parent } as Node);
  };
  t.children.forEach((c) => place(c, frame.id));
  out = normalize(out, kit);
  if (!checkFrame(out, kit, frame.id).pass) out = autoFixFrame(out, kit, frame.id);
  return { doc: out, id: frame.id };
}

/**
 * A /design frame as a template (how a read template is reviewed, and how any frame becomes one). Texts named as
 * slots keep their role; with no named slots the first headline-role text is the headline and the first body text
 * the supporting line; other texts stay fixed. A picture becomes a photo slot in its place, with its effects: the
 * picture itself is not kept. The proof QR is left out (it belongs to one transaction).
 */
export function frameToTemplate(d: Doc, kit: Kit, frameId: string, name: string, now = Date.now()): MyTemplate | null {
  const frame = d.nodes[frameId];
  if (!frame || frame.type !== "frame" || !frame.format) return null;
  const o = absRect(d, frameId);
  const all: Node[] = [];
  const walk = (id: string) => { for (const c of (d.nodes[id] as FrameNode).children) { const n = d.nodes[c]; if (!n || n.hidden) continue; all.push(n); if (n.type === "frame") walk(c); } };
  walk(frameId);
  const texts = all.filter((n): n is TextNode => n.type === "text");
  const named = texts.some((n) => slotOf(n) !== "fixed");
  const head = named ? null : texts.find((n) => n.role === "headline" && !n.source);
  const body = named ? null : texts.find((n) => n.role === "body" && n !== head && !n.source);
  const rel = (n: Node): R => { const a = absRect(d, n.id); return { x: a.x - o.x, y: a.y - o.y, w: a.w, h: a.h }; };
  const safe = safeOf(frame);
  const obstacles = all.filter((n) => n.type !== "frame").map((n) => ({ n, r: rel(n) }));
  const nodes: Record<string, Node> = {};
  const room_: Record<string, Room> = {};
  let k = 0;
  const copy = (id: string, parent: string | null): string | null => {
    const n = d.nodes[id];
    if (!n || n.hidden || n.type === "qr" || k >= MAX_TEMPLATE_NODES) return null;
    const tid = `t${k++}`;
    if (n.type === "frame") {
      nodes[tid] = { ...n, id: tid, parent, children: [], day: undefined, sentence: undefined } as FrameNode;
      (nodes[tid] as FrameNode).children = n.children.map((c) => copy(c, tid)).filter((c): c is string => !!c);
    } else if (n.type === "image") {
      nodes[tid] = { id: tid, parent, name: PHOTO_SLOT, type: "rect", x: n.x, y: n.y, w: n.w, h: n.h, opacity: 0.1, fill: "text", radius: n.radius,
        ...(n.rotate ? { rotate: n.rotate } : {}), ...(n.shadow ? { shadow: n.shadow } : {}), ...(n.stroke ? { stroke: n.stroke } : {}) };
    } else if (n.type === "text") {
      const { source: _s, signal: _g, ...plain } = n;
      void _s; void _g;
      const nm = n === head ? SLOT_NAME.headline : n === body ? SLOT_NAME.body : n.name;
      nodes[tid] = { ...plain, id: tid, parent, name: nm, autoWidth: false };
      if (SLOT_BY_NAME[nm]) {
        // A slot on the frame itself may grow into the free space beside and below it; one inside a card keeps its box.
        room_[tid] = parent === null && !n.rotate ? (({ w, h }) => ({ w, h }))(room(rel(n), n.align, obstacles.filter((x) => x.n !== n).map((x) => x.r), safe)) : { w: n.w, h: n.h * 1.1 };
      }
    } else nodes[tid] = { ...n, id: tid, parent, ...(n.type === "device" ? { src: null } : {}) } as Node;
    return tid;
  };
  const children = frame.children.map((c) => copy(c, null)).filter((c): c is string => !!c);
  return {
    v: 2, id: newTemplateId(), name: name.trim().slice(0, 40) || "My template", format: frame.format, fill: frame.fill, scene: frame.scene,
    nodes, children, room: room_, created: now, source: "design",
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

const PAINTS: Paint[] = ["ground", "accent", "text", "extra"];
const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

/** One template from storage, a file or the account, checked node by node. Null when it cannot be trusted. */
export function cleanTemplate(v: unknown): MyTemplate | null {
  const t = v as Partial<MyTemplate>;
  if (!t || typeof t !== "object" || t.v !== 2) return null;
  const f = typeof t.format === "string" ? formatById(t.format) : null;
  if (!f?.text || !t.nodes || typeof t.nodes !== "object" || !Array.isArray(t.children)) return null;
  const raw: Record<string, Node> = {};
  for (const [id, v] of Object.entries(t.nodes).slice(0, MAX_TEMPLATE_NODES)) {
    if (!/^[\w-]{1,48}$/.test(id)) continue;
    const n = cleanNode(id, v);
    // Templates hold no pictures, no proof QR and no chain figures: those belong to one post.
    if (!n || n.type === "image" || n.type === "qr") continue;
    if (n.type === "device") n.src = null;
    if (n.type === "text") { delete n.source; delete n.signal; }
    if (n.type === "frame") delete n.day;
    raw[id] = n;
  }
  const nodes: Record<string, Node> = {};
  const seen = new Set<string>();
  const walk = (id: string, parent: string | null): boolean => {
    if (seen.has(id) || !raw[id]) return false;
    seen.add(id);
    const n = { ...raw[id], parent } as Node;
    if (n.type === "frame") n.children = n.children.filter((c) => walk(c, id));
    nodes[id] = n;
    return true;
  };
  const children = t.children.filter((id): id is string => typeof id === "string" && walk(id, null));
  const room_: Record<string, Room> = {};
  for (const [id, r] of Object.entries((t.room ?? {}) as Record<string, Room>)) {
    const w = num(r?.w, 1, f.width * 2), h = num(r?.h, 1, f.height * 2);
    if (nodes[id]?.type === "text" && w && h) room_[id] = { w, h };
  }
  return {
    v: 2, id: typeof t.id === "string" && /^[\w-]{1,40}$/.test(t.id) ? t.id : newTemplateId(), name: typeof t.name === "string" && t.name.trim() ? t.name.trim().slice(0, 40) : "My template",
    format: f.id, fill: t.fill === null ? null : PAINTS.includes(t.fill as Paint) ? (t.fill as Paint) : "ground", scene: BG_STYLES.includes(t.scene as BgStyle) ? (t.scene as BgStyle) : null,
    nodes, children, room: room_, created: num(t.created, 0, 1e14) ?? 0, source: t.source === "design" || t.source === "lumeo" || t.source === "community" ? t.source : "post",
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

/**
 * Puts a picture into a frame's photo slot: the slot becomes an image in the same place with the same turn, shadow,
 * outline and corner radius. Used when a post read in /audit opens in /design with its own picture (which stays in
 * this browser). Returns the doc unchanged when the frame has no photo slot.
 */
export function fillPhotoSlot(doc: Doc, frameId: string, src: string): Doc {
  const find = (id: string): ShapeNode | null => {
    const n = doc.nodes[id];
    if (!n) return null;
    if (n.type === "rect" && n.name === PHOTO_SLOT) return n;
    return n.type === "frame" ? n.children.reduce<ShapeNode | null>((hit, c) => hit ?? find(c), null) : null;
  };
  const slot = find(frameId);
  if (!slot) return doc;
  const { fill: _f, sweep: _s, fade: _d, ...rest } = slot;
  return { ...doc, nodes: { ...doc.nodes, [slot.id]: { ...rest, type: "image", name: "Photo", src, opacity: 1 } as Node } };
}
