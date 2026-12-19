import { formatById, type FormatId } from "../formats.ts";
import type { Kit } from "../kit.ts";
import { planLayouts, type Layout, type Variant } from "../layout.ts";
import { MAX_TEXT, parseAnnouncement } from "../parse.ts";
import { rank } from "../ranker.ts";
import { layoutToFrame, planFrame } from "./adapt.ts";
import { frameCopy, frameWordsOf } from "./languages.ts";
import { descendants, emptyDoc, type Doc, type FrameNode, type Node, type TextNode } from "./model.ts";
import { deleteNodes, normalize } from "./ops.ts";

/**
 * The Write panel of /design: the sentence a frame says, the layouts that sentence fits, and laying a frame out again
 * in place. A frame someone moved things in is never relaid out while they type; only a frame that still is one of the
 * engine's own layouts is.
 */

const inside = (d: Doc, id: string) => descendants(d, id).map((x) => d.nodes[x]);
const plain = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** The sentence a frame says, or null when its words are not one sentence of the person's own (a card, a chain figure). */
export function frameSentence(d: Doc, frameId: string): string | null {
  const f = d.nodes[frameId];
  if (f?.type !== "frame") return null;
  const nodes = inside(d, frameId), texts = nodes.filter((n): n is TextNode => n.type === "text" && !n.hidden);
  if (nodes.some((n) => n.type === "qr" || (n.type === "text" && n.source))) return null;
  if (f.sentence) {
    // Still true while its words are on the frame; a layout without room for the supporting line leaves that out.
    try {
      const p = parseAnnouncement(f.sentence), has = (s: string | null) => !s || texts.some((t) => plain(t.text) === plain(s));
      if (has(p.headline) && (has(p.support) || texts.length === 1)) return f.sentence;
    } catch { /* read the words instead */ }
  }
  const w = texts.length && texts.length <= 3 ? frameWordsOf(d, frameId) : null;
  return w ? [w.headline, w.support].filter(Boolean).join(/[.!?]$/.test(w.headline) ? " " : ": ").slice(0, MAX_TEXT) : null;
}

/** May Write replace this frame's layers? Not when that would throw away a picture, a chain figure or a proof QR. */
export const canRelay = (d: Doc, frameId: string) => {
  const f = d.nodes[frameId];
  return f?.type === "frame" && f.parent === null && !!f.format && !!formatById(f.format)?.text && !inside(d, frameId).some((n) => n.type === "qr" || n.type === "image" || n.type === "device" || (n.type === "text" && !!n.source));
};

/** The passing layouts for a sentence; empty when it is blank, too long or fits none. */
export function layoutsFor(kit: Kit, format: FormatId, sentence: string, seed: number): Layout[] {
  const f = formatById(format);
  if (!f?.text) return [];
  try { return planLayouts(kit, f, parseAnnouncement(sentence), seed).filter((l) => l.pass); } catch { return []; }
}

const KEYS = ["type", "name", "x", "y", "w", "h", "opacity", "hidden", "rotate", "shadow", "text", "size", "weight", "font", "align", "lineHeight", "letterSpacing", "color", "fill", "radius", "sweep", "signal", "stroke", "fade"] as const;
/** A frame's layers written down, so two frames can be compared whatever their ids. */
const look = (d: Doc, frameId: string) => JSON.stringify(inside(d, frameId).map((n: Node) => KEYS.map((k) => { const v = (n as unknown as Record<string, unknown>)[k]; return typeof v === "number" ? Math.round(v * 100) / 100 : v || null; })));
const lookOfLayout = (kit: Kit, l: Layout) => { const r = layoutToFrame(emptyDoc(), kit, l, { x: 0, y: 0 }); return look(r.doc, r.id); };

/** Which of these layouts a frame still is, untouched; null once someone moved, restyled or added a layer. */
export function layoutOf(d: Doc, kit: Kit, frameId: string, layouts: Layout[]): Variant | null {
  if (!layouts.length || d.nodes[frameId]?.type !== "frame") return null;
  const now = look(d, frameId);
  return layouts.find((l) => lookOfLayout(kit, l) === now)?.variant ?? null;
}

const isMaterial = (d: Doc, id: string) => d.nodes[id]?.type === "material";

/** Which engine layout a frame still is, its materials aside (a 3D logo block or a material background); null once someone moved, restyled or added another layer. */
export function engineVariant(d: Doc, kit: Kit, frameId: string): Variant | null {
  const f = d.nodes[frameId];
  if (f?.type !== "frame" || !f.format) return null;
  const sentence = frameSentence(d, frameId);
  if (!sentence) return null;
  const mats = f.children.filter((c) => isMaterial(d, c));
  return layoutOf(mats.length ? deleteNodes(d, kit, mats) : d, kit, frameId, layoutsFor(kit, f.format, sentence, f.seed));
}

/** The frame's visible words, largest first: how a new layout's texts find the ids of the old ones. */
const textsBySize = (d: Doc, frameId: string) => inside(d, frameId).filter((n): n is TextNode => n.type === "text" && !n.hidden).sort((a, b) => b.size - a.size);

/**
 * Lays a frame out again from a sentence, in place: it keeps its id, name, spot, background, day and materials. The new
 * words and logo take the ids of the old ones, so sized copies (Update sizes) and the video still follow them. Null when
 * that layout has no room for the words.
 */
export function relayFrame(d: Doc, kit: Kit, frameId: string, sentence: string, variant: string): Doc | null {
  if (!canRelay(d, frameId)) return null;
  const f = d.nodes[frameId] as FrameNode;
  const l = layoutsFor(kit, f.format!, sentence, f.seed).find((x) => x.variant === variant);
  if (!l) return null;
  const first = f.children.findIndex((c) => !isMaterial(d, c));
  const below = f.children.filter((c, i) => isMaterial(d, c) && (first < 0 || i < first)), above = f.children.filter((c) => isMaterial(d, c) && !below.includes(c));
  const made = layoutToFrame(emptyDoc(), kit, l, { x: 0, y: 0 });
  const ids = new Map<string, string>();
  const old = textsBySize(d, frameId);
  textsBySize(made.doc, made.id).forEach((t, i) => { if (old[i]) ids.set(t.id, old[i].id); });
  const logoOf = (doc: Doc, id: string) => descendants(doc, id).find((x) => doc.nodes[x].type === "logo");
  const ml = logoOf(made.doc, made.id), ol = logoOf(d, frameId);
  if (ml && ol) ids.set(ml, ol);
  const to = (id: string) => ids.get(id) ?? id;
  const cleared = deleteNodes(d, kit, f.children.filter((c) => !isMaterial(d, c)));
  const root = made.doc.nodes[made.id] as FrameNode, nodes = { ...cleared.nodes };
  for (const n of Object.values(made.doc.nodes)) {
    if (n.id === made.id) continue;
    const m = { ...n, id: to(n.id), parent: n.parent === made.id ? frameId : to(n.parent!) } as Node;
    if (m.type === "frame") m.children = m.children.map(to);
    nodes[m.id] = m;
  }
  nodes[frameId] = { ...f, fill: root.fill, layout: null, children: [...below, ...root.children.map(to), ...above], sentence };
  return normalize({ ...cleared, nodes }, kit);
}

/**
 * A frame edited by hand gets new words in place: the headline and supporting line change, nothing moves. A sentence
 * without a supporting line hides it; one with a supporting line and nowhere to put it goes whole into the headline.
 */
export function rewordFrame(d: Doc, kit: Kit, frameId: string, sentence: string): Doc | null {
  const f = d.nodes[frameId];
  if (f?.type !== "frame" || inside(d, frameId).some((n) => n.type === "qr" || (n.type === "text" && !!n.source))) return null;
  const { headline, support } = frameCopy(d, frameId);
  if (!headline) return null;
  let p: ReturnType<typeof parseAnnouncement>;
  try { p = parseAnnouncement(sentence); } catch { return null; }
  const nodes = { ...d.nodes };
  if (support) {
    nodes[headline.id] = { ...headline, text: p.headline };
    nodes[support.id] = p.support ? { ...support, text: p.support } : { ...support, hidden: true };
  } else nodes[headline.id] = { ...headline, text: p.support ? sentence.replace(/\s+/g, " ").trim() : p.headline };
  nodes[frameId] = { ...f, sentence };
  return normalize({ ...d, nodes }, kit);
}

export const MAX_LINES = 12;
/** One frame per line (at most 12), each in its best passing layout, in a row after what is there. */
export function planLines(d: Doc, kit: Kit, text: string, format: FormatId): { doc: Doc; ids: string[]; failed: string[] } {
  const lines = text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, MAX_LINES);
  let doc = d;
  const ids: string[] = [], failed: string[] = [];
  for (const line of lines) {
    const seed = d.roots.length + ids.length + 1, best = rank(layoutsFor(kit, format, line, seed))[0];
    const r = best && planFrame(doc, kit, line, format, { variant: best.variant, strict: true, seed });
    if (r) { doc = r.doc; ids.push(r.id); } else failed.push(line);
  }
  return { doc, ids, failed };
}
