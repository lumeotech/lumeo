import { formatById, type FormatId } from "../formats.ts";
import type { Kit } from "../kit.ts";
import { rank } from "../ranker.ts";
import { layoutToFrame, nextSpot } from "./adapt.ts";
import { autoFixFrame, checkFrame } from "./checks.ts";
import { frameWordsOf } from "./languages.ts";
import { addMaterial, fillsFrame } from "./materials.ts";
import { absRect, descendants, emptyDoc, newNodeId, safeOf, textHeight, textLines, unionRect, type Doc, type FrameNode, type MaterialNode, type Node, type SizeLink, type TextNode } from "./model.ts";
import { deleteNodes, normalize } from "./ops.ts";
import { scenesOf, type VideoPlan } from "./timeline.ts";
import { templateOf, videoCopy } from "./video-templates.ts";
import { engineVariant, frameSentence, layoutsFor } from "./write.ts";
import type { Rect } from "../layout.ts";

export { engineVariant };

/**
 * One design in every size: a frame becomes linked copies in other formats, each laid out again for its own shape
 * (not scaled), checked and auto-fixed. A copy remembers its source, which layer of the source each of its layers
 * came from, and where the reflow put them, so "Update sizes" can push the source's words again and still tell a
 * layer someone moved by hand (it keeps its spot) from one nobody touched.
 *
 * Two ways to lay a copy out:
 * - engine: a frame that still is one of the layout engine's own layouts (Write, templates, the week planner) is
 *   planned again by the engine in the new format, same layout when it fits there, and its materials are put back;
 * - flow: anything else. Backgrounds and edge panels stretch, the logo and the QR keep their corner, and the rest
 *   flows into a column (or a words column and a pictures column on a wide frame) whose text is re-wrapped to it.
 *   When a flow cannot pass even after Auto-fix (decor turned across the whole frame), the source's arrangement is
 *   scaled into the new safe area instead, if that passes; a size that passes neither is reported, never hidden.
 * A scene of a video template (video-templates.ts) has a third way: its template lays it out for the new shape.
 */

/** The sizes "Every size" offers: 1:1, 4:5, 9:16 and 16:9 (the X post image) first, then two more X places. */
export const SIZES: FormatId[] = ["square", "instagram-portrait", "story", "post-16x9"];
export const MORE_SIZES: FormatId[] = ["link-preview", "x-banner"];

const r1 = (n: number) => Math.round(n * 10) / 10;
const rectOf = (n: Node): [number, number, number, number] => [r1(n.x), r1(n.y), r1(n.w), r1(n.h)];
const isFrameNode = (n: Node | undefined): n is FrameNode => n?.type === "frame";

// ---- family ----------------------------------------------------------------------------------------------------

/** The source a frame was sized from (itself when it is not a copy). */
export function sourceOf(d: Doc, id: string): string {
  const f = d.nodes[id];
  return isFrameNode(f) && f.size && isFrameNode(d.nodes[f.size.of]) ? f.size.of : id;
}

/** A source and its sized copies on the canvas, in canvas order. Works from the source or any copy. */
export function sizeFamily(d: Doc, id: string): { source: string; copies: string[] } {
  const source = sourceOf(d, id);
  return { source, copies: d.roots.filter((r) => r !== source && (d.nodes[r] as FrameNode | undefined)?.size?.of === source) };
}

// ---- ids -------------------------------------------------------------------------------------------------------

/** The same nodes under other ids (parents, children and roots follow). */
function renameNodes(d: Doc, map: Map<string, string>): Doc {
  if (!map.size) return d;
  const to = (id: string) => map.get(id) ?? id;
  const nodes: Record<string, Node> = {};
  for (const n of Object.values(d.nodes)) {
    const m = { ...n, id: to(n.id), parent: n.parent && to(n.parent) } as Node;
    if (m.type === "frame") {
      m.children = m.children.map(to);
      if (m.size) m.size = { ...m.size, ids: Object.fromEntries(Object.entries(m.size.ids).map(([c, s]) => [to(c), s])), at: Object.fromEntries(Object.entries(m.size.at).map(([c, r]) => [to(c), r])) };
    }
    nodes[m.id] = m;
  }
  return { ...d, nodes, roots: d.roots.map(to), ...(d.video ? { video: d.video } : {}) };
}

/** A deep copy of the source's layers into an empty frame `id` of the new size, each under a new id. */
function cloneInto(d: Doc, srcId: string, id: string, W: number, H: number, format: FormatId): { doc: Doc; ids: Record<string, string> } {
  const src = d.nodes[srcId] as FrameNode;
  const all = descendants(d, srcId), map = new Map(all.map((x) => [x, newNodeId()]));
  const nodes: Record<string, Node> = {};
  for (const x of all) {
    const n = d.nodes[x], c = { ...n, id: map.get(x)!, parent: n.parent === srcId ? id : map.get(n.parent!)! } as Node;
    if (c.type === "frame") c.children = (n as FrameNode).children.map((k) => map.get(k)!);
    nodes[c.id] = c;
  }
  const { size: _s, ...rest } = src;
  nodes[id] = { ...rest, id, parent: null, x: 0, y: 0, w: W, h: H, format, children: src.children.map((k) => map.get(k)!), layout: src.layout ? { ...src.layout, hug: false } : null };
  return { doc: { ...emptyDoc(), nodes, roots: [id] }, ids: Object.fromEntries([...map].map(([s, c]) => [c, s])) };
}

// ---- engine ----------------------------------------------------------------------------------------------------

/** The source planned again by the engine in `format` (same layout if it passes there), its materials put back. Null when its words fit no layout there. */
function engineCopy(d: Doc, kit: Kit, srcId: string, format: FormatId, variant: string): { doc: Doc; id: string; ids: Record<string, string>; variant: string } | null {
  const src = d.nodes[srcId] as FrameNode, sentence = frameSentence(d, srcId);
  if (!sentence) return null;
  const ls = rank(layoutsFor(kit, format, sentence, src.seed));
  const l = ls.find((x) => x.variant === variant) ?? ls[0];
  if (!l) return null;
  const made = layoutToFrame(emptyDoc(), kit, l, { x: 0, y: 0 }, { scene: src.scene ?? undefined, seed: src.seed });
  let out = made.doc;
  const id = made.id, ids: Record<string, string> = {};
  // Words by size (headline, then supporting line), logo to logo: the layers Update sizes and the video follow.
  const bySize = (doc: Doc, f: string) => descendants(doc, f).map((x) => doc.nodes[x]).filter((n): n is TextNode => n.type === "text" && !n.hidden).sort((a, b) => b.size - a.size);
  const mine = bySize(out, id), theirs = bySize(d, srcId);
  mine.forEach((t, i) => { if (theirs[i]) ids[t.id] = theirs[i].id; });
  const logo = (doc: Doc, f: string) => descendants(doc, f).find((x) => doc.nodes[x].type === "logo");
  const ml = logo(out, id), tl = logo(d, srcId);
  if (ml && tl) ids[ml] = tl;
  // Materials come back as they were: a background fills the new frame, a block lands where it touches no words.
  const sr = absRect(d, srcId);
  for (const c of src.children) {
    const m = d.nodes[c];
    if (m?.type !== "material") continue;
    const bg = fillsFrame(absRect(d, c), sr);
    const r = addMaterial(out, kit, id, { look: m.look, seed: m.seed, angle: m.angle, src: m.src }, bg ? "background" : "block");
    out = r.doc;
    const n = out.nodes[r.id] as MaterialNode;
    out = { ...out, nodes: { ...out.nodes, [r.id]: { ...n, name: m.name, opacity: m.opacity, ...(m.hidden ? { hidden: true } : {}) } } };
    ids[r.id] = c;
  }
  const f = out.nodes[id] as FrameNode;
  out = { ...out, nodes: { ...out.nodes, [id]: { ...f, fill: src.fill, scene: src.scene, seed: src.seed, radius: src.radius, sentence } } };
  return { doc: out, id, ids, variant: l.variant };
}

// ---- flow ------------------------------------------------------------------------------------------------------

type Unit = { ids: string[]; box: Rect; text: TextNode | null; visual: boolean };

/** Scales a node's contents (not its own position) by kx, ky: child boxes, and with one factor also type and spacing. */
function scaleInside(d: Doc, id: string, kx: number, ky = kx): Doc {
  const nodes = { ...d.nodes }, k = Math.min(kx, ky);
  for (const c of descendants(d, id)) {
    const n = nodes[c], s = { ...n, x: n.x * kx, y: n.y * ky, w: n.w * kx, h: n.h * ky } as Node;
    if (s.type === "text") s.size = (n as TextNode).size * k;
    if (s.type === "frame" && s.layout) s.layout = { ...s.layout, gap: s.layout.gap * k, pad: s.layout.pad * k };
    if ((s.type === "rect" || s.type === "image" || s.type === "frame" || s.type === "material") && "radius" in s) s.radius = (n as { radius: number }).radius * k;
    nodes[c] = s;
  }
  return { ...d, nodes };
}

/**
 * Lays the copy `id` (holding the source's layers at the source's positions, already at its new size) out again:
 * backgrounds and edge panels stretch with the frame, the logo and QR keep their corner of the safe area, and the
 * other layers, grouped where they overlap (a badge and its pill), flow in reading order into a column at the new
 * width. On a wide frame, pictures and materials get a column of their own beside the words. Type starts at the
 * source's size for the new short side and steps down until the column fits.
 */
export function flowFrame(d: Doc, kit: Kit, id: string, src: FrameNode): Doc {
  const f = d.nodes[id] as FrameNode;
  const W = f.w, H = f.h, sw = src.w, sh = src.h, sx = W / sw, sy = H / sh, k0 = Math.min(W, H) / Math.min(sw, sh);
  const S = safeOf(src), T = safeOf(f), area = sw * sh, g = Math.min(W, H) * 0.04;
  const nodes = { ...d.nodes };
  const put = (n: Node) => { nodes[n.id] = n; };
  const kids = f.children.map((c) => nodes[c]).filter(Boolean);
  if (f.layout) return d; // an auto-layout frame places its own children

  const edges = (n: Node) => [n.x <= 1, n.y <= 1, n.x + n.w >= sw - 1, n.y + n.h >= sh - 1].filter(Boolean).length;
  // Backdrop: big fills, edge panels, and anything running edge to edge (guide lines, rules, ribbons off the frame).
  const spans = (n: Node) => (n.x <= 1 && n.x + n.w >= sw - 1) || (n.y <= 1 && n.y + n.h >= sh - 1);
  const back = (n: Node) => n.type !== "text" && n.type !== "device" && n.type !== "logo" && n.type !== "qr" && (n.w * n.h >= area * 0.6 || spans(n) || (edges(n) >= 2 && n.w * n.h >= area * 0.15) || (n.type === "material" && fillsFrame(n, { x: 0, y: 0, w: sw, h: sh })));
  const stretched: string[] = [];
  for (const n of kids) {
    if (n.hidden || back(n)) { put({ ...n, x: n.x * sx, y: n.y * sy, w: n.w * sx, h: n.h * sy } as Node); stretched.push(n.id); }
  }

  // Corners: a logo or QR at the top or bottom of the safe area stays in that corner, sized for the new short side.
  const third = (v: number, lo: number, size: number) => { const rel = (v - lo) / size; return rel < 0.34 ? 0 : rel > 0.66 ? 2 : 1; };
  const R = { ...T };
  let top = T.y, bottom = T.y + T.h;
  for (const n of kids) {
    if (stretched.includes(n.id) || (n.type !== "logo" && n.type !== "qr")) continue;
    const vy = third(n.y + n.h / 2, S.y, S.h);
    if (vy === 1) continue;
    const hx = third(n.x + n.w / 2, S.x, S.w), w = Math.min(n.w * k0, T.w * 0.4, T.h * 0.3), h = n.h * (w / n.w);
    const x = hx === 0 ? T.x : hx === 2 ? T.x + T.w - w : T.x + (T.w - w) / 2, y = vy === 0 ? T.y : T.y + T.h - h;
    put({ ...n, x, y, w, h } as Node);
    stretched.push(n.id);
    if (vy === 0) top = Math.max(top, y + h + g); else bottom = Math.min(bottom, y - g);
  }
  R.y = top; R.h = Math.max(T.h * 0.3, bottom - top);

  // Everything else in units: layers that overlap move together.
  const rest = kids.filter((n) => !stretched.includes(n.id));
  const grow = (r: Rect, p: number) => ({ x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p });
  const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let groups: Node[][] = rest.map((n) => [n]);
  for (let merged = true; merged;) {
    merged = false;
    outer: for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      if (groups[i].some((a) => groups[j].some((b) => hit(grow(a, 2), b)))) { groups[i] = [...groups[i], ...groups[j]]; groups.splice(j, 1); merged = true; break outer; }
    }
  }
  const units: Unit[] = groups.map((ns) => ({
    ids: ns.map((n) => n.id), box: unionRect(ns)!, text: ns.length === 1 && ns[0].type === "text" ? ns[0] : null,
    visual: ns.some((n) => (n.type === "material" || n.type === "device" || n.type === "image" || n.type === "frame") && n.w * n.h >= area * 0.04),
  }));
  if (!units.length) return normalize({ ...d, nodes }, kit);
  // Reading order: top to bottom; side by side (overlapping in height), left to right, pictures first.
  units.sort((a, b) => {
    const side = Math.min(a.box.y + a.box.h, b.box.y + b.box.h) - Math.max(a.box.y, b.box.y) > 0.3 * Math.min(a.box.h, b.box.h);
    return side ? Number(b.visual) - Number(a.visual) || a.box.x - b.box.x : a.box.y - b.box.y;
  });
  const gapAfter = units.map((u, i) => {
    const v = units[i + 1];
    return v && v.box.y >= u.box.y + u.box.h - 1 ? Math.min(v.box.y - (u.box.y + u.box.h), g * 2 / k0) : g / k0;
  });

  const wide = W / H >= 1.25;
  const words = units.filter((u) => !u.visual), pics = units.filter((u) => u.visual);
  const split = wide && words.length > 0 && pics.length > 0;
  const centred = units.some((u) => u.text?.align === "middle") && !units.some((u) => u.text?.align === "start");
  const colW = split ? R.w * 0.56 : wide ? Math.min(R.w, R.h * 2.2) : R.w;
  const cols = split
    ? [{ x: R.x, w: colW, list: words }, { x: R.x + colW + g, w: R.w - colW - g, list: pics }]
    : [{ x: centred ? R.x + (R.w - colW) / 2 : R.x, w: colW, list: units }];
  const lineCount = (t: TextNode) => textLines(kit, t).length;

  // A column at type scale k: each unit's new box (text re-wrapped to the column), and the column's height.
  const plan = (list: Unit[], w: number, k: number, picShare: number) => {
    const out: { u: Unit; w: number; h: number; s: number; size?: number }[] = [];
    let total = 0;
    for (const [i, u] of list.entries()) {
      if (u.text) {
        const t = u.text, full = t.w >= S.w * 0.45 || lineCount(t) > 1;
        const tw = t.autoWidth ? t.w * k : full ? w : Math.min(w, t.w * k);
        const tt = { ...t, w: tw, size: t.size * k };
        out.push({ u, w: tw, h: textHeight(tt, textLines(kit, tt).length), s: k, size: t.size * k });
      } else {
        const cap = u.visual ? Math.min(w / u.box.w, (R.h * picShare * (k / k0)) / u.box.h) : Math.min(k, w / u.box.w);
        out.push({ u, w: u.box.w * cap, h: u.box.h * cap, s: cap });
      }
      total += out[out.length - 1].h + (i < list.length - 1 ? gapAfter[units.indexOf(u)] * k : 0);
    }
    return { out, total };
  };

  for (const c of cols) {
    const share = split ? 1 / c.list.length : 0.42;
    let k = k0, p = plan(c.list, c.w, k, share);
    for (let step = 0; step < 14 && p.total > R.h; step++) { k *= Math.max(0.6, Math.min(0.97, R.h / p.total)); p = plan(c.list, c.w, k, share); }
    // The column keeps its place in the height: centred stays centred, a top block stays at the top.
    const box = unionRect(c.list.map((u) => u.box))!, slack = S.h - box.h;
    const rel = split ? 0.5 : slack > 1 ? Math.max(0, Math.min(1, (box.y - S.y) / slack)) : 0.5;
    let y = R.y + rel * Math.max(0, R.h - p.total);
    for (const [i, e] of p.out.entries()) {
      const mid = centred || (split && c.list === pics);
      const x = mid ? c.x + (c.w - e.w) / 2 : c.x;
      if (e.u.text) put({ ...e.u.text, x, y, w: e.w, size: e.size!, ...(e.u.text.autoWidth ? {} : { autoWidth: undefined }) } as TextNode);
      else for (const nid of e.u.ids) {
        const n = nodes[nid];
        put({ ...n, x: x + (n.x - e.u.box.x) * e.s, y: y + (n.y - e.u.box.y) * e.s, w: n.w * e.s, h: n.h * e.s, ...(n.type === "text" ? { size: n.size * e.s } : {}),
          ...("radius" in n ? { radius: n.radius * e.s } : {}) } as Node);
      }
      y += e.h + (i < p.out.length - 1 ? gapAfter[units.indexOf(e.u)] * (e.size ? e.s : k) : 0);
    }
  }
  let out: Doc = { ...d, nodes };
  for (const n of kids) {
    if (n.type !== "frame") continue;
    const now = out.nodes[n.id];
    out = scaleInside(out, n.id, now.w / n.w, now.h / n.h);
  }
  return normalize(out, kit);
}

/**
 * The fallback when a flow cannot pass (ribbons turned across the frame, say): the source's arrangement kept and
 * scaled as one group into the new safe area, left staying left and centred staying centred; full-bleed layers stretch.
 */
function scaleFrame(d: Doc, kit: Kit, id: string, src: FrameNode): Doc {
  const f = d.nodes[id] as FrameNode, sx = f.w / src.w, sy = f.h / src.h, S = safeOf(src), T = safeOf(f);
  const bleeds = (n: Node) => n.type !== "text" && n.type !== "device" && n.type !== "logo" && n.type !== "qr" && n.w * n.h >= src.w * src.h * 0.6;
  const kids = f.children.map((c) => d.nodes[c]), content = kids.filter((n) => !bleeds(n));
  const nodes = { ...d.nodes };
  for (const n of kids.filter(bleeds)) nodes[n.id] = { ...n, x: n.x * sx, y: n.y * sy, w: n.w * sx, h: n.h * sy } as Node;
  let out: Doc = { ...d, nodes };
  for (const n of kids.filter((x) => bleeds(x) && x.type === "frame")) out = scaleInside(out, n.id, sx, sy);
  const box = unionRect(content);
  if (box && !f.layout) {
    const k = Math.min(T.w / S.w, T.h / S.h, T.w / box.w, T.h / box.h);
    const place = (b0: number, bs: number, s0: number, ss: number, t0: number, ts: number, size: number) => {
      const slack = ss - bs, rel = slack > 1 ? Math.max(0, Math.min(1, (b0 - s0) / slack)) : 0.5;
      return t0 + rel * Math.max(0, ts - size);
    };
    const nx = place(box.x, box.w, S.x, S.w, T.x, T.w, box.w * k), ny = place(box.y, box.h, S.y, S.h, T.y, T.h, box.h * k);
    for (const n of content) {
      out = { ...out, nodes: { ...out.nodes, [n.id]: { ...n, x: nx + (n.x - box.x) * k, y: ny + (n.y - box.y) * k, w: n.w * k, h: n.h * k, ...(n.type === "text" ? { size: n.size * k } : {}) } as Node } };
      if (n.type === "frame") out = scaleInside(out, n.id, k);
    }
  }
  return normalize(out, kit);
}

// ---- copies ----------------------------------------------------------------------------------------------------

/** The link's layout name for a video template's scene. */
const VIDEO = "video";
const variantOf = (d: Doc, kit: Kit, id: string) => (templateOf(id) ? VIDEO : engineVariant(d, kit, id));

export type SizeResult = { format: FormatId; id: string; pass: boolean; failing: string[] };

/**
 * The source laid out in `format` as one frame `id`: by the engine when the link (or the source) says so, else by
 * flow; then Auto-fix. Returns the frame's doc (only this frame) and its link.
 */
function build(d: Doc, kit: Kit, srcId: string, format: FormatId, id: string, variant: string | null): { doc: Doc; link: SizeLink } {
  const src = d.nodes[srcId] as FrameNode, fm = formatById(format)!;
  let made: { doc: Doc; ids: Record<string, string>; variant: string | null };
  const t = variant === VIDEO ? videoCopy(d, kit, srcId, format) : null;
  const e = variant && variant !== VIDEO ? engineCopy(d, kit, srcId, format, variant) : null;
  let doc: Doc;
  if (t) {
    made = { doc: renameNodes({ ...emptyDoc(), nodes: { ...t.nodes, [t.frame.id]: t.frame }, roots: [t.frame.id] }, new Map([[t.frame.id, id]])), ids: t.ids, variant: VIDEO };
    const base = normalize(made.doc, kit);
    doc = checkFrame(base, kit, id).pass ? base : autoFixFrame(base, kit, id);
  } else if (e) {
    made = { doc: renameNodes(e.doc, new Map([[e.id, id]])), ids: e.ids, variant: e.variant };
    doc = autoFixFrame(made.doc, kit, id);
  } else {
    const c = cloneInto(d, srcId, id, fm.width, fm.height, format), base = normalize(c.doc, kit);
    made = { doc: base, ids: c.ids, variant: null };
    doc = autoFixFrame(flowFrame(base, kit, id, src), kit, id);
    if (!checkFrame(doc, kit, id).pass) {
      const kept = autoFixFrame(scaleFrame(base, kit, id, src), kit, id);
      if (checkFrame(kept, kit, id).pass) doc = kept;
    }
  }
  const f = doc.nodes[id] as FrameNode;
  doc = { ...doc, nodes: { ...doc.nodes, [id]: { ...f, name: fm.name, format, w: fm.width, h: fm.height, ...(src.day ? { day: src.day } : {}), ...(src.posts ? { posts: src.posts } : {}), ...(src.alt ? { alt: src.alt } : {}) } } };
  const at = Object.fromEntries(descendants(doc, id).map((x) => [x, rectOf(doc.nodes[x])]));
  return { doc, link: { of: srcId, variant: made.variant, ids: Object.fromEntries(Object.entries(made.ids).filter(([c]) => doc.nodes[c])), at } };
}

/** Puts a built frame (its own little doc) on the canvas at `at`, at roots index `index` (the end by default). */
function place(d: Doc, built: Doc, id: string, link: SizeLink, at: { x: number; y: number }, index = d.roots.length): Doc {
  const f = built.nodes[id] as FrameNode;
  const roots = [...d.roots];
  roots.splice(index, 0, id);
  return { ...d, nodes: { ...d.nodes, ...built.nodes, [id]: { ...f, x: at.x, y: at.y, size: link } }, roots };
}

const report = (d: Doc, kit: Kit, id: string, format: FormatId): SizeResult => {
  const r = checkFrame(d, kit, id);
  return { format, id, pass: r.pass, failing: r.checks.filter((c) => !c.pass).map((c) => c.name) };
};

/** The same design in another format, as a new linked frame at `at` (beside the canvas by default), checked and auto-fixed. */
export function adaptFrame(d: Doc, kit: Kit, frameId: string, format: FormatId, at?: { x: number; y: number }): { doc: Doc; id: string } {
  const srcId = sourceOf(d, frameId), id = newNodeId();
  const b = build(d, kit, srcId, format, id, variantOf(d, kit, srcId));
  return { doc: normalize(place(d, b.doc, id, b.link, at ?? nextSpot(d)), kit), id };
}

/**
 * "Every size": the frame in each of `formats` it is not already in, in a row to the right of the canvas, on the
 * source's top edge. A format that already has a linked copy is left to Update sizes. Each copy is reported with
 * the checks it still fails after Auto-fix (none, nearly always), never hidden.
 */
export function adaptToAll(d: Doc, kit: Kit, frameId: string, formats: FormatId[] = SIZES): { doc: Doc; ids: string[]; results: SizeResult[] } {
  const srcId = sourceOf(d, frameId), src = d.nodes[srcId] as FrameNode;
  const have = new Set([src.format, ...sizeFamily(d, srcId).copies.map((c) => (d.nodes[c] as FrameNode).format)]);
  const variant = variantOf(d, kit, srcId);
  let out = d, x = nextSpot(d).x;
  const y = absRect(d, srcId).y, ids: string[] = [], results: SizeResult[] = [];
  for (const fmt of formats) {
    if (have.has(fmt) || !formatById(fmt)?.text) continue;
    const id = newNodeId(), b = build(out, kit, srcId, fmt, id, variant);
    out = place(out, b.doc, id, b.link, { x, y });
    ids.push(id);
    results.push(report(out, kit, id, fmt));
    x += formatById(fmt)!.width + 120;
  }
  return { doc: normalize(out, kit), ids, results };
}

/** Layers of a copy someone moved or resized by hand since the reflow placed them. */
export function tweakedIn(d: Doc, copyId: string): string[] {
  const f = d.nodes[copyId];
  if (!isFrameNode(f) || !f.size) return [];
  return descendants(d, copyId).filter((x) => {
    const was = f.size!.at[x], now = rectOf(d.nodes[x]);
    return was && now.some((v, i) => Math.abs(v - was[i]) > 0.6);
  });
}

/**
 * "Update sizes": every copy laid out again from the source as it is now (its words, materials, background, post),
 * in its own place on the canvas and under the same layer ids. A layer moved by hand in a copy keeps its box unless
 * `reset` is set. Copies whose source was a layout of the engine stay in that layout when the new words fit it.
 */
export function updateSizes(d: Doc, kit: Kit, frameId: string, opts: { reset?: boolean } = {}): { doc: Doc; results: SizeResult[]; kept: number } {
  const { source, copies } = sizeFamily(d, frameId);
  let out = d, kept = 0;
  const results: SizeResult[] = [];
  for (const cid of copies) {
    const old = out.nodes[cid] as FrameNode, link = old.size!, fmt = old.format;
    if (!fmt || !formatById(fmt)) continue;
    const tweaks = opts.reset ? [] : tweakedIn(out, cid);
    const b = build(out, kit, source, fmt, cid, link.variant);
    // Same source layer, same id: the video's motion and anything else keyed by id keeps following it.
    const back = new Map(Object.entries(link.ids).map(([c, s]) => [s, c]));
    const rename = new Map(Object.entries(b.link.ids).flatMap(([c, s]): [string, string][] => (back.has(s) ? [[c, back.get(s)!]] : [])));
    let built = renameNodes(b.doc, rename);
    const to = (c: string) => rename.get(c) ?? c;
    const newLink: SizeLink = {
      of: source, variant: b.link.variant,
      ids: Object.fromEntries(Object.entries(b.link.ids).map(([c, s]) => [to(c), s])),
      at: Object.fromEntries(Object.entries(b.link.at).map(([c, r]) => [to(c), r])),
    };
    for (const t of tweaks) {
      const n = built.nodes[t], o = out.nodes[t];
      if (!n || !o || n.parent === null) continue;
      built = { ...built, nodes: { ...built.nodes, [t]: { ...n, x: o.x, y: o.y, w: o.w, h: o.h, ...(n.type === "text" && o.type === "text" ? { size: o.size } : {}) } as Node } };
      kept++;
    }
    // A kept box can collide with what the new words moved (a shorter headline lifts the line under it): Auto-fix then
    // separates them, the smallest move that passes.
    built = normalize(built, kit);
    if (tweaks.length && !checkFrame(built, kit, cid).pass) built = autoFixFrame(built, kit, cid);
    const index = out.roots.indexOf(cid);
    const removed = deleteNodes(out, kit, [cid]);
    out = place(removed, built, cid, newLink, { x: old.x, y: old.y }, index);
    results.push(report(out, kit, cid, fmt));
  }
  return { doc: normalize(out, kit), results, kept };
}

/**
 * Another kit on the same design: its type can be wider and its colors closer, so a frame that passed in `from` and
 * fails in `to` gets Auto-fix. A frame that already failed is left to the person, and one Auto-fix cannot save stays
 * as it was and is counted. A sized copy remembers its new places, so Update sizes does not take the refit for a hand move.
 */
export function refitForKit(d: Doc, from: Kit, to: Kit): { doc: Doc; fitted: number; left: number } {
  let out = d, fitted = 0, left = 0;
  for (const id of d.roots) {
    const f = d.nodes[id];
    if (!isFrameNode(f) || checkFrame(d, to, id).pass || !checkFrame(d, from, id).pass) continue;
    let next = autoFixFrame(out, to, id);
    if (!checkFrame(next, to, id).pass) { left++; continue; }
    if (f.size) {
      const own = new Set(tweakedIn(d, id)), at = { ...f.size.at };
      for (const x of Object.keys(at)) if (!own.has(x) && next.nodes[x]) at[x] = rectOf(next.nodes[x]);
      next = { ...next, nodes: { ...next.nodes, [id]: { ...(next.nodes[id] as FrameNode), size: { ...f.size, at } } } };
    }
    out = next;
    fitted++;
  }
  return { doc: out, fitted, left };
}

/** The frames that take a size together: every scene of a video someone put together, or the frame alone. */
function together(d: Doc, frameId: string): string[] {
  const id = sourceOf(d, frameId), scenes = d.video?.scenes?.map((s) => s.frame) ?? [];
  return scenes.includes(id) ? scenes.filter((x) => isFrameNode(d.nodes[x])) : [id];
}

/**
 * "Every size" for a video: each of its scenes in each format, so the 9:16 and 1:1 videos have all of them. The copies
 * go under the scenes, one row per format in the order they play. A frame that is no scene gets adaptToAll.
 */
export function adaptScenes(d: Doc, kit: Kit, frameId: string, formats: FormatId[] = SIZES): { doc: Doc; ids: string[]; results: SizeResult[] } {
  const scenes = together(d, frameId);
  if (scenes.length < 2) return adaptToAll(d, kit, frameId, formats);
  let out = d, y = Math.max(...d.roots.map((id) => { const r = absRect(d, id); return r.y + r.h; })) + 160;
  const x0 = Math.min(...scenes.map((id) => d.nodes[id].x)), ids: string[] = [], results: SizeResult[] = [];
  for (const fmt of formats) {
    let row = 0;
    scenes.forEach((id, i) => {
      const r = adaptToAll(out, kit, id, [fmt]);
      out = r.doc;
      for (const c of r.ids) {
        const n = out.nodes[c];
        out = { ...out, nodes: { ...out.nodes, [c]: { ...n, x: x0 + i * (n.w + 120), y } as Node } };
        row = n.h + 120;
      }
      ids.push(...r.ids); results.push(...r.results);
    });
    y += row;
  }
  return { doc: out, ids, results };
}

/** "Update sizes" for a video: the copies of every scene. */
export function updateScenes(d: Doc, kit: Kit, frameId: string, opts: { reset?: boolean } = {}): { doc: Doc; results: SizeResult[]; kept: number } {
  return together(d, frameId).reduce((a, id) => { const r = updateSizes(a.doc, kit, id, opts); return { doc: r.doc, results: [...a.results, ...r.results], kept: a.kept + r.kept }; }, { doc: d, results: [] as SizeResult[], kept: 0 });
}

// ---- export ----------------------------------------------------------------------------------------------------

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** "1x1", "4x5", "9x16", "16x9"; a size with no small ratio is named by its pixels ("1200x630"). */
export function sizeLabel(w: number, h: number): string {
  const W = Math.round(w), H = Math.round(h), k = gcd(W, H), a = W / k, b = H / k;
  return a <= 21 && b <= 21 ? `${a}x${b}` : `${W}x${H}`;
}

const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "design";

/**
 * The files of the sizes ZIP: one PNG per frame of the family named by its size ("lumeo-launch-9x16.png"), the MP4
 * beside it when there is a video, and the post once (post.txt, post-<lang>.txt) with its alt text.
 */
export function sizeFiles(d: Doc, frameId: string, o: { video?: boolean } = {}): { png: { name: string; frame: string }[]; mp4: { name: string; format: FormatId | null; frame: string }[]; texts: { name: string; text: string }[] } {
  const { source, copies } = sizeFamily(d, frameId);
  const base = slugOf(d.name), seen = new Map<string, number>();
  const png: { name: string; frame: string }[] = [], mp4: { name: string; format: FormatId | null; frame: string }[] = [];
  for (const id of [source, ...copies]) {
    const f = d.nodes[id] as FrameNode;
    let label = sizeLabel(f.w, f.h);
    const n = (seen.get(label) ?? 0) + 1;
    seen.set(label, n);
    if (n > 1) label += `-${n}`;
    png.push({ name: `${base}-${label}.png`, frame: id });
    if (o.video) mp4.push({ name: `${base}-${label}.mp4`, format: f.format, frame: id });
  }
  const src = d.nodes[source] as FrameNode, texts: { name: string; text: string }[] = [];
  const w = frameWordsOf(d, source);
  const posts = src.posts?.length ? src.posts : w ? [{ lang: "en", text: [w.headline, w.support].filter(Boolean).join(/[.!?:]$/.test(w.headline) ? " " : ": ") }] : [];
  posts.forEach((p, i) => texts.push({ name: i ? `post-${p.lang}.txt` : "post.txt", text: `${p.text}\n` }));
  if (src.alt) texts.push({ name: "alt.txt", text: `${src.alt}\n` });
  return { png, mp4, texts };
}

/**
 * The video plan of one size: the design's scenes (the source shape's) swapped for their copies in `frame`'s format,
 * each layer keeping the motion of the source layer it came from. Null when no scene has a copy in that size.
 */
export function sizePlan(d: Doc, plan: VideoPlan | undefined, frame: string): VideoPlan | null {
  const target = d.nodes[frame] as FrameNode, src = sourceOf(d, frame);
  const scenes = scenesOf(d, plan, src);
  if (!target.size) return scenes.some((s) => s.frame === frame) ? { ...(plan ?? { v: 1, motion: {}, music: "none", voice: null }), scenes } : null;
  const motion: VideoPlan["motion"] = {};
  const mine = scenes.flatMap((s) => {
    const copy = sizeFamily(d, s.frame).copies.map((c) => d.nodes[c] as FrameNode).find((c) => c.format === target.format && c.w === target.w && c.h === target.h);
    if (!copy?.size) return [];
    for (const [c, s0] of Object.entries(copy.size.ids)) { const m = plan?.motion[s0]; if (m) motion[c] = m; }
    return [{ ...s, frame: copy.id }];
  });
  if (!mine.length) return null;
  return { v: 1, scenes: mine, motion: { ...(plan?.motion ?? {}), ...motion }, music: plan?.music ?? "none", voice: plan?.voice ?? null, ...(plan?.captions ? { captions: plan.captions } : {}) };
}
