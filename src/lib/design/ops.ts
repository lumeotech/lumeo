import { formatById, type FormatId } from "../formats.ts";
import type { Kit } from "../kit.ts";
import type { Rect } from "../layout.ts";
import { deviceAspect } from "./devices.ts";
import {
  absRect, ancestors, childrenOf, DEFAULT_SIZE, descendants, LABEL, newNodeId, parentOrigin, textHeight, textLines, textNaturalWidth,
  type AutoLayout, type Doc, type FrameNode, type Node, type NodeType, type TextNode,
} from "./model.ts";

/**
 * Commands on a design document. Each takes a document and returns a new one (the old one is untouched, so undo is a
 * pointer move). After every command `normalize` re-derives what the model owns: text heights from their wrapped
 * lines, the logo's ratio from the kit, and the positions inside auto-layout frames.
 */

/** A change to one node: any field of some node type (ids, type and tree links are not patchable). */
export type Patch = Node extends infer N ? (N extends Node ? Partial<Omit<N, "id" | "type" | "parent" | "children">> : never) : never;

const withNodes = (d: Doc, nodes: Record<string, Node>): Doc => ({ ...d, nodes });

function setChildren(d: Doc, parent: string | null, children: string[]): Doc {
  if (parent === null) return { ...d, roots: children };
  const p = d.nodes[parent] as FrameNode;
  return withNodes(d, { ...d.nodes, [parent]: { ...p, children } });
}

// ---- normalize -------------------------------------------------------------------------------------------------

/** Positions the children of an auto-layout frame in a row or a column; with `hug`, the frame fits its content. */
export function applyAutoLayout(d: Doc, id: string): Doc {
  const f = d.nodes[id];
  if (f?.type !== "frame" || !f.layout) return d;
  const L: AutoLayout = f.layout;
  const kids = f.children.map((c) => d.nodes[c]).filter((n) => n && !n.hidden);
  const main = L.dir === "row" ? "w" : "h", cross = L.dir === "row" ? "h" : "w";
  const total = kids.reduce((s, n) => s + n[main], 0) + L.gap * Math.max(0, kids.length - 1);
  const crossMax = Math.max(0, ...kids.map((n) => n[cross]));
  const frame = L.hug ? { ...f, [main]: total + 2 * L.pad, [cross]: Math.max(crossMax + 2 * L.pad, 1) } as FrameNode : f;
  const room = frame[cross] - 2 * L.pad;
  const nodes = { ...d.nodes, [id]: frame };
  let at = L.pad;
  for (const n of kids) {
    const off = L.align === "start" ? 0 : L.align === "center" ? (room - n[cross]) / 2 : room - n[cross];
    nodes[n.id] = L.dir === "row" ? { ...n, x: at, y: L.pad + off } : { ...n, x: L.pad + off, y: at };
    at += n[main] + L.gap;
  }
  return withNodes(d, nodes);
}

/** Re-derives text heights, the logo's ratio and auto layout, deepest frames first. */
export function normalize(d: Doc, kit: Kit): Doc {
  const nodes = { ...d.nodes };
  for (const n of Object.values(nodes)) {
    if (n.type === "text") {
      const w = n.autoWidth ? Math.ceil(textNaturalWidth(kit, n) + 2) : n.w;
      const t = { ...n, w };
      const h = textHeight(t, textLines(kit, t).length);
      if (Math.abs(h - n.h) > 0.01 || w !== n.w) nodes[n.id] = { ...t, h };
    }
    if (n.type === "logo") {
      const h = n.w / kit.logo.aspect;
      if (Math.abs(h - n.h) > 0.01) nodes[n.id] = { ...n, h };
    }
    if (n.type === "device") {
      const h = n.w / deviceAspect(n);
      if (Math.abs(h - n.h) > 0.01) nodes[n.id] = { ...n, h };
    }
    if (n.type === "qr" && n.h !== n.w) nodes[n.id] = { ...n, h: n.w };
  }
  let out = withNodes(d, nodes);
  const frames = Object.values(out.nodes).filter((n): n is FrameNode => n.type === "frame" && !!n.layout);
  frames.sort((a, b) => ancestors(out, b.id).length - ancestors(out, a.id).length);
  for (const f of frames) out = applyAutoLayout(out, f.id);
  return out;
}

// ---- create ----------------------------------------------------------------------------------------------------

export type NewNode =
  | { type: "frame"; format?: FormatId | null; w?: number; h?: number; name?: string; fill?: FrameNode["fill"]; scene?: FrameNode["scene"] }
  | { type: "text"; text?: string; size?: number; font?: TextNode["font"]; weight?: TextNode["weight"]; role?: TextNode["role"]; color?: TextNode["color"]; w?: number; source?: TextNode["source"] }
  | { type: "rect" | "ellipse"; w?: number; h?: number; fill?: "ground" | "accent" | "text" | "extra" }
  | { type: "image"; src: string; w?: number; h?: number; name?: string }
  | { type: "logo"; w?: number }
  | { type: "qr"; data: string; w?: number };

/** A new node with sensible defaults, its x/y relative to `parent` (canvas coordinates for a root). */
export function makeNode(kit: Kit, spec: NewNode, x: number, y: number, parent: string | null): Node {
  const base = { id: newNodeId(), parent, x, y, opacity: 1 };
  switch (spec.type) {
    case "frame": {
      const fm = spec.format ? formatById(spec.format) : null;
      return {
        ...base, type: "frame", name: spec.name ?? fm?.name ?? "Frame", w: spec.w ?? fm?.width ?? 800, h: spec.h ?? fm?.height ?? 600,
        format: fm?.id ?? null, fill: spec.fill === undefined ? "ground" : spec.fill, scene: spec.scene ?? null, seed: 1 + Math.floor(Math.random() * 9999),
        radius: 0, layout: null, children: [],
      };
    }
    case "text": {
      const t: TextNode = {
        ...base, type: "text", name: spec.source ? "Chain figure" : "Text", text: spec.text ?? "Your headline", font: spec.font ?? "display", size: spec.size ?? 72,
        weight: spec.weight ?? 800, color: spec.color ?? "text", align: "start", lineHeight: 1.05, letterSpacing: (spec.font ?? "display") === "display" ? -0.02 : 0,
        role: spec.role ?? "headline", w: 0, h: 0, ...(spec.source ? { source: spec.source } : {}),
      };
      if (t.font === "body") t.lineHeight = 1.3;
      t.w = spec.w ?? Math.ceil(textNaturalWidth(kit, t) + 2);
      t.h = textHeight(t, textLines(kit, t).length);
      return t;
    }
    case "rect":
    case "ellipse":
      return { ...base, type: spec.type, name: LABEL[spec.type], w: spec.w ?? DEFAULT_SIZE[spec.type].w, h: spec.h ?? DEFAULT_SIZE[spec.type].h, fill: spec.fill ?? "accent", radius: 0 };
    case "image":
      return { ...base, type: "image", name: spec.name ?? "Image", src: spec.src, w: spec.w ?? DEFAULT_SIZE.image.w, h: spec.h ?? DEFAULT_SIZE.image.h, radius: 0 };
    case "logo": {
      const w = spec.w ?? DEFAULT_SIZE.logo.w;
      return { ...base, type: "logo", name: "Logo", w, h: w / kit.logo.aspect };
    }
    case "qr": {
      const w = spec.w ?? DEFAULT_SIZE.qr.w;
      return { ...base, type: "qr", name: "Proof QR", data: spec.data, w, h: w };
    }
  }
}

/** Adds a node at the top of `parent` (or at `index`). */
export function addNode(d: Doc, kit: Kit, node: Node, index?: number): Doc {
  const kids = childrenOf(d, node.parent);
  const at = index === undefined ? kids.length : Math.max(0, Math.min(kids.length, index));
  let out = withNodes(d, { ...d.nodes, [node.id]: node });
  out = setChildren(out, node.parent, [...kids.slice(0, at), node.id, ...kids.slice(at)]);
  return normalize(out, kit);
}

// ---- change ----------------------------------------------------------------------------------------------------

/** Applies a property patch. A text read from the chain keeps its words; the kit logo keeps its ratio. */
export function updateNode(d: Doc, kit: Kit, id: string, patch: Patch): Doc {
  const n = d.nodes[id];
  if (!n) return d;
  const p = { ...patch } as Record<string, unknown>;
  if (n.type === "text" && n.source) delete p.text;
  for (const k of ["x", "y", "w", "h", "opacity", "size", "radius", "gap", "pad"]) if (k in p && !Number.isFinite(p[k] as number)) delete p[k];
  if ("w" in p) p.w = Math.max(1, p.w as number);
  if (n.type === "text" && "w" in p && !("autoWidth" in p)) p.autoWidth = false;
  if ("h" in p) p.h = Math.max(1, p.h as number);
  if ("opacity" in p) p.opacity = Math.max(0, Math.min(1, p.opacity as number));
  if (n.type === "text" && "size" in p) p.size = Math.max(4, Math.min(1000, p.size as number));
  return normalize(withNodes(d, { ...d.nodes, [id]: { ...n, ...p } as Node }), kit);
}

export const updateNodes = (d: Doc, kit: Kit, ids: string[], patch: Patch) => ids.reduce((acc, id) => updateNode(acc, kit, id, patch), d);

/** Moves nodes by (dx, dy). Children of an auto-layout frame are placed by the layout and do not move by hand. */
export function moveNodes(d: Doc, kit: Kit, ids: string[], dx: number, dy: number): Doc {
  const nodes = { ...d.nodes };
  for (const id of topLevel(d, ids)) {
    const n = nodes[id];
    if (!n || n.locked || inAutoLayout(d, id)) continue;
    nodes[id] = { ...n, x: n.x + dx, y: n.y + dy };
  }
  return normalize(withNodes(d, nodes), kit);
}

export const inAutoLayout = (d: Doc, id: string) => {
  const p = d.nodes[id]?.parent;
  return !!p && d.nodes[p]?.type === "frame" && !!(d.nodes[p] as FrameNode).layout;
};

/** Drops ids whose ancestor is also in the list (moving a frame moves its contents already). */
export function topLevel(d: Doc, ids: string[]): string[] {
  const set = new Set(ids);
  return ids.filter((id) => d.nodes[id] && !ancestors(d, id).some((a) => set.has(a)));
}

/**
 * Sets a node's box (in its parent's coordinates). The logo keeps the kit's ratio; a text box changes its width and
 * wraps again, or with `scaleText` scales its type with the box (corner handles, like a design tool's scale tool).
 * A frame with a format becomes a free size when its size changes.
 */
export function resizeNode(d: Doc, kit: Kit, id: string, r: Rect, opts: { scaleText?: boolean } = {}): Doc {
  const n = d.nodes[id];
  if (!n || n.locked) return d;
  const w = Math.max(1, r.w), h = Math.max(1, r.h);
  if (n.type === "text") {
    const k = w / n.w;
    const size = opts.scaleText ? Math.max(4, n.size * k) : n.size;
    return normalize(withNodes(d, { ...d.nodes, [id]: { ...n, x: r.x, y: r.y, w, size, autoWidth: opts.scaleText ? n.autoWidth : false } }), kit);
  }
  if (n.type === "logo") return normalize(withNodes(d, { ...d.nodes, [id]: { ...n, x: r.x, y: r.y, w, h: w / kit.logo.aspect } }), kit);
  if (n.type === "qr") {
    const s = Math.max(48, Math.min(w, h));
    return normalize(withNodes(d, { ...d.nodes, [id]: { ...n, x: r.x, y: r.y, w: s, h: s } }), kit);
  }
  if (n.type === "frame") {
    const sameSize = Math.abs(w - n.w) < 0.5 && Math.abs(h - n.h) < 0.5;
    const layout = n.layout && !sameSize ? { ...n.layout, hug: false } : n.layout;
    return normalize(withNodes(d, { ...d.nodes, [id]: { ...n, x: r.x, y: r.y, w, h, format: sameSize ? n.format : null, layout } }), kit);
  }
  return normalize(withNodes(d, { ...d.nodes, [id]: { ...n, x: r.x, y: r.y, w, h } as Node }), kit);
}

/** Puts a frame into a Lumeo format: its size and safe area. */
export function setFrameFormat(d: Doc, kit: Kit, id: string, format: FormatId | null): Doc {
  const f = d.nodes[id];
  if (f?.type !== "frame") return d;
  const fm = format ? formatById(format) : null;
  return normalize(withNodes(d, { ...d.nodes, [id]: { ...f, format: fm?.id ?? null, w: fm?.width ?? f.w, h: fm?.height ?? f.h } }), kit);
}

export function deleteNodes(d: Doc, kit: Kit, ids: string[]): Doc {
  const gone = new Set<string>();
  for (const id of topLevel(d, ids)) { gone.add(id); descendants(d, id).forEach((x) => gone.add(x)); }
  if (!gone.size) return d;
  const nodes: Record<string, Node> = {};
  for (const [k, n] of Object.entries(d.nodes)) {
    if (gone.has(k)) continue;
    nodes[k] = n.type === "frame" ? { ...n, children: n.children.filter((c) => !gone.has(c)) } : n;
  }
  return normalize({ ...d, nodes, roots: d.roots.filter((r) => !gone.has(r)) }, kit);
}

/** Deep copy of nodes (with their contents) under new ids, placed right above each original. Returns the copies' ids. */
export function duplicateNodes(d: Doc, kit: Kit, ids: string[], offset = { x: 24, y: 24 }): { doc: Doc; ids: string[] } {
  let out = d;
  const created: string[] = [];
  for (const id of topLevel(d, ids)) {
    const map = new Map<string, string>();
    const all = [id, ...descendants(d, id)];
    for (const x of all) map.set(x, newNodeId());
    const nodes = { ...out.nodes };
    for (const x of all) {
      const n = d.nodes[x];
      const copy = { ...n, id: map.get(x)!, parent: x === id ? n.parent : map.get(n.parent!)! } as Node;
      if (copy.type === "frame") copy.children = (n as FrameNode).children.map((c) => map.get(c)!);
      if (x === id) { copy.x += inAutoLayout(d, id) ? 0 : offset.x; copy.y += inAutoLayout(d, id) ? 0 : offset.y; copy.name = n.name; }
      nodes[copy.id] = copy;
    }
    out = withNodes(out, nodes);
    const kids = childrenOf(out, d.nodes[id].parent);
    const at = kids.indexOf(id);
    out = setChildren(out, d.nodes[id].parent, [...kids.slice(0, at + 1), map.get(id)!, ...kids.slice(at + 1)]);
    created.push(map.get(id)!);
  }
  return { doc: normalize(out, kit), ids: created };
}

/** Paint order inside the parent: forward / backward one step, or to the front / back. */
export function reorder(d: Doc, kit: Kit, ids: string[], how: "forward" | "backward" | "front" | "back"): Doc {
  let out = d;
  const list = topLevel(d, ids);
  const ordered = how === "forward" || how === "front" ? [...list].reverse() : list;
  for (const id of ordered) {
    const parent = out.nodes[id].parent;
    const kids = [...childrenOf(out, parent)];
    const i = kids.indexOf(id);
    kids.splice(i, 1);
    const to = how === "front" ? kids.length : how === "back" ? 0 : how === "forward" ? Math.min(kids.length, i + 1) : Math.max(0, i - 1);
    kids.splice(to, 0, id);
    out = setChildren(out, parent, kids);
  }
  return normalize(out, kit);
}

/**
 * Moves a node into another frame (or onto the canvas with null), keeping where it is on screen. A frame cannot go
 * into itself or into one of its own frames.
 */
export function reparent(d: Doc, kit: Kit, id: string, parent: string | null, index?: number): Doc {
  const n = d.nodes[id];
  if (!n || n.parent === parent) return index === undefined || !n ? d : moveInParent(d, kit, id, index);
  if (parent && (parent === id || ancestors(d, parent).includes(id) || d.nodes[parent]?.type !== "frame")) return d;
  const abs = absRect(d, id);
  let out = setChildren(d, n.parent, childrenOf(d, n.parent).filter((c) => c !== id));
  const origin = parent ? absRect(out, parent) : { x: 0, y: 0 };
  out = withNodes(out, { ...out.nodes, [id]: { ...n, parent, x: abs.x - origin.x, y: abs.y - origin.y } });
  const kids = childrenOf(out, parent);
  const at = index === undefined ? kids.length : Math.max(0, Math.min(kids.length, index));
  out = setChildren(out, parent, [...kids.slice(0, at), id, ...kids.slice(at)]);
  return normalize(out, kit);
}

function moveInParent(d: Doc, kit: Kit, id: string, index: number): Doc {
  const parent = d.nodes[id].parent;
  const kids = childrenOf(d, parent).filter((c) => c !== id);
  const at = Math.max(0, Math.min(kids.length, index));
  return normalize(setChildren(d, parent, [...kids.slice(0, at), id, ...kids.slice(at)]), kit);
}

/** The deepest frame under a canvas point that may take `moving` as a child (not itself or its own contents). */
export function frameAt(d: Doc, x: number, y: number, moving: string[] = []): string | null {
  const banned = new Set(moving.flatMap((m) => [m, ...descendants(d, m)]));
  let found: string | null = null;
  const visit = (ids: string[]) => {
    for (const id of ids) {
      const n = d.nodes[id];
      if (n.type !== "frame" || n.hidden || banned.has(id)) continue;
      const r = absRect(d, id);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) { found = id; visit(n.children); }
    }
  };
  visit(d.roots);
  return found;
}

/** Wraps nodes of one parent in a new frame with no fill (Ctrl+G), keeping them where they are. */
export function groupNodes(d: Doc, kit: Kit, ids: string[]): { doc: Doc; id: string | null } {
  const list = topLevel(d, ids);
  if (!list.length) return { doc: d, id: null };
  const parent = d.nodes[list[0]].parent;
  if (list.some((id) => d.nodes[id].parent !== parent)) return { doc: d, id: null };
  const kids = childrenOf(d, parent);
  const sorted = [...list].sort((a, b) => kids.indexOf(a) - kids.indexOf(b));
  const rs = sorted.map((id) => d.nodes[id]);
  const x = Math.min(...rs.map((n) => n.x)), y = Math.min(...rs.map((n) => n.y));
  const w = Math.max(...rs.map((n) => n.x + n.w)) - x, h = Math.max(...rs.map((n) => n.y + n.h)) - y;
  const g: FrameNode = { ...(makeNode(kit, { type: "frame", w, h, fill: null, name: "Group" }, x, y, parent) as FrameNode), children: sorted };
  const nodes = { ...d.nodes, [g.id]: g };
  for (const id of sorted) nodes[id] = { ...d.nodes[id], parent: g.id, x: d.nodes[id].x - x, y: d.nodes[id].y - y };
  const at = kids.indexOf(sorted[sorted.length - 1]);
  const rest = kids.filter((k) => !sorted.includes(k));
  const insertAt = rest.filter((k) => kids.indexOf(k) < at).length;
  let out = withNodes(d, nodes);
  out = setChildren(out, parent, [...rest.slice(0, insertAt), g.id, ...rest.slice(insertAt)]);
  return { doc: normalize(out, kit), id: g.id };
}

/** Moves a frame's contents up to its parent and removes it (Shift+Ctrl+G). */
export function ungroup(d: Doc, kit: Kit, id: string): { doc: Doc; ids: string[] } {
  const g = d.nodes[id];
  if (g?.type !== "frame") return { doc: d, ids: [] };
  const kids = childrenOf(d, g.parent);
  const at = kids.indexOf(id);
  const nodes = { ...d.nodes };
  for (const c of g.children) nodes[c] = { ...nodes[c], parent: g.parent, x: nodes[c].x + g.x, y: nodes[c].y + g.y };
  delete nodes[id];
  let out = withNodes(d, nodes);
  out = setChildren(out, g.parent, [...kids.slice(0, at), ...g.children, ...kids.slice(at + 1)]);
  return { doc: normalize(out, kit), ids: g.children };
}

export function setAutoLayout(d: Doc, kit: Kit, id: string, layout: AutoLayout | null): Doc {
  const f = d.nodes[id];
  if (f?.type !== "frame") return d;
  // Turning it on keeps the children's current order along the axis.
  let children = f.children;
  if (layout && !f.layout) {
    const key = layout.dir === "row" ? "x" : "y";
    children = [...f.children].sort((a, b) => d.nodes[a][key] - d.nodes[b][key]);
  }
  return normalize(withNodes(d, { ...d.nodes, [id]: { ...f, layout, children } }), kit);
}

export const DEFAULT_AUTO: AutoLayout = { dir: "column", gap: 24, pad: 32, align: "start", hug: true };

/** Every node of a type (for the layers panel filter and tests). */
export const nodesOfType = (d: Doc, t: NodeType) => Object.values(d.nodes).filter((n) => n.type === t);

/** A canvas point in a node's parent coordinates. */
export function toParent(d: Doc, id: string, x: number, y: number) {
  const o = parentOrigin(d, id);
  return { x: x - o.x, y: y - o.y };
}

/**
 * Pastes copies of `ids` from another document state (the clipboard snapshot) into `d`, under `parent` (or each
 * layer's own parent when it still exists, else the canvas), shifted by `offset`. Returns the new ids.
 */
export function pasteNodes(d: Doc, kit: Kit, src: Doc, ids: string[], parent: string | null | undefined, offset = { x: 24, y: 24 }): { doc: Doc; ids: string[] } {
  let out = d;
  const created: string[] = [];
  for (const id of topLevel(src, ids)) {
    const all = [id, ...descendants(src, id)];
    const map = new Map(all.map((x) => [x, newNodeId()]));
    const top = src.nodes[id];
    const target = parent !== undefined ? parent : top.parent && out.nodes[top.parent]?.type === "frame" ? top.parent : null;
    if (top.type === "frame" && target && (target === id)) continue;
    // Keep the layer where it was on screen when it lands in a different parent.
    const was = absRect(src, id);
    const origin = target ? absRect(out, target) : { x: 0, y: 0 };
    const nodes = { ...out.nodes };
    for (const x of all) {
      const n = src.nodes[x];
      const copy = { ...n, id: map.get(x)!, parent: x === id ? target : map.get(n.parent!)! } as Node;
      if (copy.type === "frame") copy.children = (n as FrameNode).children.map((c) => map.get(c)!);
      if (x === id) { copy.x = was.x - origin.x + offset.x; copy.y = was.y - origin.y + offset.y; }
      nodes[copy.id] = copy;
    }
    out = withNodes(out, nodes);
    out = setChildren(out, target, [...childrenOf(out, target), map.get(id)!]);
    created.push(map.get(id)!);
  }
  return { doc: normalize(out, kit), ids: created };
}
