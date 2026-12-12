import { formatById, type FormatId } from "../formats.ts";
import { pathSvgUrl } from "../layout.ts";
import { joinLines } from "../scripts.ts";
import { planLayouts } from "../layout.ts";
import { parseAnnouncement } from "../parse.ts";
import { proofLine, proofUrl } from "../proof.ts";
import type { Kit } from "../kit.ts";
import type { BgStyle, Layout, Rect } from "../layout.ts";
import { autoFixFrame } from "./checks.ts";
import { ASCENT, absRect, descendants, safeOf, unionRect, WEIGHTS, type ChainSource, type Doc, type FrameNode, type Node, type Paint, type TextNode } from "./model.ts";
import { addNode, duplicateNodes, makeNode, normalize } from "./ops.ts";

/**
 * Bridges between the design editor and the rest of Lumeo:
 * - a planned studio Layout (from the layout engine, the AI art director or a transaction) becomes a frame whose
 *   layers can then be edited one by one;
 * - one frame becomes the same design in another format (or every format), re-checked and auto-fixed.
 */

/** The kit role whose value is `hex` (layouts carry exact kit values), or a fallback role. */
function roleOf(kit: Kit, hex: string, fallback: Paint): Paint {
  return kit.colors.find((c) => c.value.toUpperCase() === hex.toUpperCase())?.role ?? fallback;
}

const nearestWeight = (w: number) => WEIGHTS.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));

/** Where new root frames go: to the right of everything on the canvas. */
export function nextSpot(d: Doc, gap = 160): { x: number; y: number } {
  const rs = d.roots.map((id) => absRect(d, id));
  if (!rs.length) return { x: 0, y: 0 };
  return { x: Math.max(...rs.map((r) => r.x + r.w)) + gap, y: Math.min(...rs.map((r) => r.y)) };
}

/**
 * A planned Layout as a new top-level frame at (x, y). The generated scene becomes the frame's scene; scrims become
 * fade fills; text keeps its lines, sizes and kit colors; chain figures and the proof line keep their source.
 */
export function layoutToFrame(d: Doc, kit: Kit, l: Layout, at: { x: number; y: number }, opts: { name?: string; scene?: BgStyle; seed?: number; source?: Omit<ChainSource, "kind"> } = {}): { doc: Doc; id: string } {
  const frame = makeNode(kit, { type: "frame", format: l.format, w: l.width, h: l.height, name: opts.name, fill: roleOf(kit, l.ground, "ground"), scene: l.usesBackground ? opts.scene ?? "glow" : null }, at.x, at.y, null) as FrameNode;
  if (opts.seed) frame.seed = opts.seed;
  let out = addNode(d, kit, frame);
  for (const x of l.layers) {
    let n: Node | null = null;
    if (x.type === "fill") {
      n = { ...makeNode(kit, { type: x.shape === "circle" ? "ellipse" : "rect", w: x.rect.w, h: x.rect.h, fill: roleOf(kit, x.color, "accent") }, x.rect.x, x.rect.y, frame.id), opacity: x.opacity, radius: x.radius, ...(x.signal ? { signal: x.signal } : {}) } as Node;
      if (x.rect.w >= l.width - 1 && x.rect.h >= l.height - 1) n.name = "Panel";
    } else if (x.type === "gradient") {
      n = { ...makeNode(kit, { type: x.dir === "r" ? "ellipse" : "rect", w: x.rect.w, h: x.rect.h, fill: roleOf(kit, x.color, "ground") }, x.rect.x, x.rect.y, frame.id), name: "Scrim", fade: { dir: x.dir, stops: x.stops } } as Node;
    } else if (x.type === "logo") {
      n = makeNode(kit, { type: "logo", w: x.rect.w }, x.rect.x, x.rect.y, frame.id);
    } else if (x.type === "qr" && !x.hidden) {
      n = makeNode(kit, { type: "qr", data: x.data, w: x.rect.w }, x.rect.x, x.rect.y, frame.id);
    } else if (x.type === "image") {
      n = { ...makeNode(kit, { type: "image", src: x.src, w: x.rect.w, h: x.rect.h }, x.rect.x, x.rect.y, frame.id), radius: x.radius, opacity: x.opacity } as Node;
    } else if (x.type === "path" && !x.hidden && !x.decor) {
      // Card graphics (charts, rules, badges) arrive as placed pictures in their kit colors: move, resize or delete them.
      n = { ...makeNode(kit, { type: "image", src: pathSvgUrl(x), w: x.rect.w, h: x.rect.h }, x.rect.x, x.rect.y, frame.id), radius: 0, opacity: 1, name: x.name } as Node;
    } else if (x.type === "text" && !x.hidden) {
      const b = x.block;
      const text = joinLines(b.lines.map((ln) => ln.text));
      const lineHeight = b.lines.length > 1 ? (b.lines[1].y - b.lines[0].y) / b.size : b.role === "headline" ? 1.0 : 1.3;
      const source: ChainSource | undefined = opts.source ? (b.role === "proof" ? { ...opts.source, kind: "proof" } : b.role === "headline" && text.includes(opts.source.figure) ? { ...opts.source, kind: "figure" } : undefined) : undefined;
      const t: TextNode = {
        ...(makeNode(kit, { type: "text", text, size: b.size, role: b.role === "headline" ? "headline" : "body", font: b.font === kit.type.display ? "display" : "body", source }, b.box.x, (b.lines[0]?.y ?? b.box.y + b.size) - b.size * ASCENT, frame.id) as TextNode),
        weight: nearestWeight(b.weight), letterSpacing: b.letterSpacing, color: roleOf(kit, b.color, "text"), align: b.anchor, lineHeight,
        // A little slack over the widest line (so the same words wrap into the same lines), never past the safe area.
        // A template's label is one short line that never wraps, so it keeps its own width.
        w: b.role === "label" ? b.box.w : b.anchor === "middle" ? Math.max(b.box.w, Math.min(b.box.w + b.size * 0.3, 2 * Math.min(b.lines[0].x - l.safe.x, l.safe.x + l.safe.w - b.lines[0].x))) : Math.max(b.box.w, Math.min(b.box.w + b.size * 0.3, l.safe.x + l.safe.w - b.box.x)),
        name: b.role === "headline" ? (source ? "Chain figure" : "Headline") : b.role === "proof" ? "Proof line" : b.role === "label" ? "Label" : "Supporting line",
        ...(b.signal ? { signal: b.signal } : {}),
      };
      // A badge's word starts inside its pill, not at the pill's edge.
      const inset = b.role === "label" && b.anchor === "start" ? b.lines[0].x - b.box.x : 0;
      if (inset > 0) { t.x += inset; t.w -= inset; }
      if (b.anchor === "middle") t.x = b.lines[0].x - t.w / 2;
      n = t;
    }
    if (n) out = addNode(out, kit, n);
  }
  return { doc: normalize(out, kit), id: frame.id };
}

/** Scales a node's contents (not its own position) by k: child boxes, type sizes, auto-layout spacing. */
function scaleInside(d: Doc, kit: Kit, id: string, k: number): Doc {
  const nodes = { ...d.nodes };
  for (const c of descendants(d, id)) {
    const n = nodes[c];
    const s = { ...n, x: n.x * k, y: n.y * k, w: n.w * k, h: n.h * k } as Node;
    if (s.type === "text") s.size = (n as TextNode).size * k;
    if (s.type === "frame" && s.layout) s.layout = { ...s.layout, gap: s.layout.gap * k, pad: s.layout.pad * k };
    if ((s.type === "rect" || s.type === "image" || s.type === "frame") && "radius" in s) s.radius = (n as { radius: number }).radius * k;
    nodes[c] = s;
  }
  return normalize({ ...d, nodes }, kit);
}

/**
 * The same design in another format, as a new frame at `at`. Full-bleed layers (panels, scenes, pictures that fill
 * the frame) stretch to the new size; the rest keeps its arrangement, scaled as one group into the new safe area and
 * placed at the same relative spot (left stays left, centred stays centred). Then the checks run and Auto-fix repairs
 * what the new shape breaks.
 */
export function adaptFrame(d: Doc, kit: Kit, frameId: string, format: FormatId, at?: { x: number; y: number }): { doc: Doc; id: string } {
  const fm = formatById(format)!;
  const src = d.nodes[frameId] as FrameNode;
  const dup = duplicateNodes(d, kit, [frameId], { x: 0, y: 0 });
  let out = dup.doc;
  const id = dup.ids[0];
  const pos = at ?? nextSpot(d);
  const W = fm.width, H = fm.height, sx = W / src.w, sy = H / src.h;
  const f0 = out.nodes[id] as FrameNode;
  out = { ...out, nodes: { ...out.nodes, [id]: { ...f0, x: pos.x, y: pos.y, w: W, h: H, format: fm.id, name: fm.name, layout: f0.layout ? { ...f0.layout, hug: false } : null } } };
  const frame = out.nodes[id] as FrameNode;
  const sSafe = safeOf(src), tSafe = safeOf(frame);

  const bleeds = (n: Node) => (n.type === "rect" || n.type === "ellipse" || n.type === "image" || n.type === "frame") && n.w * n.h >= src.w * src.h * 0.6;
  const kids = frame.children.map((c) => out.nodes[c]);
  const content = kids.filter((n) => !bleeds(n));
  const box = unionRect(content.map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h })));
  const nodes = { ...out.nodes };
  for (const n of kids.filter(bleeds)) nodes[n.id] = { ...n, x: n.x * sx, y: n.y * sy, w: n.w * sx, h: n.h * sy } as Node;
  out = { ...out, nodes };
  for (const n of kids.filter((x) => bleeds(x) && x.type === "frame")) out = scaleInsideXY(out, kit, n.id, sx, sy);
  if (box && !frame.layout) {
    let k = Math.min(tSafe.w / sSafe.w, tSafe.h / sSafe.h);
    k = Math.min(k, tSafe.w / box.w, tSafe.h / box.h);
    const bw = box.w * k, bh = box.h * k;
    const place = (b0: number, bs: number, s0: number, ss: number, t0: number, ts: number, size: number) => {
      const slack = ss - bs, rel = slack > 1 ? Math.max(0, Math.min(1, (b0 - s0) / slack)) : 0.5;
      return t0 + rel * Math.max(0, ts - size);
    };
    const nx = place(box.x, box.w, sSafe.x, sSafe.w, tSafe.x, tSafe.w, bw), ny = place(box.y, box.h, sSafe.y, sSafe.h, tSafe.y, tSafe.h, bh);
    for (const n of content) {
      const cur = out.nodes[n.id];
      const moved = { ...cur, x: nx + (n.x - box.x) * k, y: ny + (n.y - box.y) * k, w: n.w * k, h: n.h * k } as Node;
      if (moved.type === "text") moved.size = (n as TextNode).size * k;
      out = { ...out, nodes: { ...out.nodes, [n.id]: moved } };
      if (moved.type === "frame") out = scaleInside(out, kit, n.id, k);
    }
  }
  out = normalize(out, kit);
  return { doc: autoFixFrame(out, kit, id), id };
}

function scaleInsideXY(d: Doc, kit: Kit, id: string, sx: number, sy: number): Doc {
  const nodes = { ...d.nodes };
  for (const c of descendants(d, id)) {
    const n = nodes[c];
    nodes[c] = { ...n, x: n.x * sx, y: n.y * sy, w: n.w * sx, h: n.h * sy } as Node;
  }
  return normalize({ ...d, nodes }, kit);
}

/** The design in every X format (Post image, Square, Story, X banner, Link preview), in a row beside the source. */
export const X_FORMATS: FormatId[] = ["post-16x9", "square", "story", "x-banner", "link-preview"];

export function adaptToAll(d: Doc, kit: Kit, frameId: string, formats: FormatId[] = X_FORMATS): { doc: Doc; ids: string[] } {
  const src = d.nodes[frameId] as FrameNode;
  let out = d;
  const ids: string[] = [];
  let x = nextSpot(d).x;
  const y = absRect(d, frameId).y;
  for (const f of formats) {
    if (f === src.format) continue;
    const r = adaptFrame(out, kit, frameId, f, { x, y });
    out = r.doc;
    ids.push(r.id);
    x += formatById(f)!.width + 120;
  }
  return { doc: out, ids };
}

export type { Rect };

/**
 * A new frame laid out by the layout engine from one sentence (what the AI art director's directions and the
 * "Lay it out" button use): the given variant when it passes, else the first layout that does.
 */
export function planFrame(d: Doc, kit: Kit, sentence: string, format: FormatId, opts: { variant?: string | null; strict?: boolean; seed?: number; scene?: BgStyle; at?: { x: number; y: number }; name?: string; tx?: Omit<ChainSource, "kind"> | null } = {}): { doc: Doc; id: string } | null {
  const f = formatById(format);
  if (!f) return null;
  let parsed;
  try { parsed = parseAnnouncement(sentence); } catch { return null; }
  const seed = opts.seed ?? 1 + Math.floor(Math.random() * 9999);
  const plans = planLayouts(kit, f, parsed, seed, opts.tx ? { proof: proofLine(opts.tx.tx), qr: proofUrl(opts.tx.tx) } : {});
  // strict: that layout or nothing (a sentence without a number has no big-number layout).
  const l = plans.find((x) => x.variant === opts.variant && x.pass) ?? (opts.strict ? undefined : plans.find((x) => x.pass) ?? plans[0]);
  if (!l) return null;
  const r = layoutToFrame(d, kit, l, opts.at ?? nextSpot(d), { name: opts.name ?? f.name, scene: opts.scene ?? "glow", seed, source: opts.tx ?? undefined });
  // Words from the chain are not the person's to rewrite, so only their own sentence is kept.
  return opts.tx ? r : { id: r.id, doc: { ...r.doc, nodes: { ...r.doc.nodes, [r.id]: { ...(r.doc.nodes[r.id] as FrameNode), sentence } } } };
}
