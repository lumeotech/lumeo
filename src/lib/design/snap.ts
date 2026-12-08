import type { Kit } from "../kit.ts";
import type { Rect } from "../layout.ts";
import { absRect, childrenOf, isHiddenDeep, safeOf, unionRect, type Doc, type FrameNode } from "./model.ts";
import { inAutoLayout, moveNodes, topLevel } from "./ops.ts";

/**
 * Smart guides, align and distribute. Snapping looks at the moving box's edges and centre against the parent frame
 * (its edges, centre and safe area) and the other layers beside it, as a design tool does, so a layer lands exactly on
 * the safe area that the brand checks measure.
 */

export type Guide = { axis: "x" | "y"; at: number; from: number; to: number };
export type SnapResult = { dx: number; dy: number; guides: Guide[] };

/** Canvas-space snap targets for nodes moving inside `parent`: lines along x and y, each with the rect it came from. */
export function snapTargets(d: Doc, parent: string | null, moving: string[]): { xs: { at: number; r: Rect }[]; ys: { at: number; r: Rect }[] } {
  const skip = new Set(moving);
  const xs: { at: number; r: Rect }[] = [], ys: { at: number; r: Rect }[] = [];
  const add = (r: Rect) => {
    xs.push({ at: r.x, r }, { at: r.x + r.w / 2, r }, { at: r.x + r.w, r });
    ys.push({ at: r.y, r }, { at: r.y + r.h / 2, r }, { at: r.y + r.h, r });
  };
  if (parent) {
    const pr = absRect(d, parent);
    add(pr);
    const s = safeOf(d.nodes[parent] as FrameNode);
    add({ x: pr.x + s.x, y: pr.y + s.y, w: s.w, h: s.h });
  }
  for (const id of childrenOf(d, parent)) if (!skip.has(id) && !isHiddenDeep(d, id)) add(absRect(d, id));
  return { xs, ys };
}

/** The smallest shift (within `threshold`) that puts an edge or the centre of `r` on a target, and its guides. */
export function snapRect(r: Rect, t: ReturnType<typeof snapTargets>, threshold: number, edges: { x?: number[]; y?: number[] } = {}): SnapResult {
  const ex = edges.x ?? [r.x, r.x + r.w / 2, r.x + r.w];
  const ey = edges.y ?? [r.y, r.y + r.h / 2, r.y + r.h];
  let dx = 0, dy = 0, bx = threshold, by = threshold, gx: number | null = null, gy: number | null = null;
  for (const { at } of t.xs) for (const e of ex) { const v = at - e; if (Math.abs(v) < bx) { bx = Math.abs(v); dx = v; gx = at; } }
  for (const { at } of t.ys) for (const e of ey) { const v = at - e; if (Math.abs(v) < by) { by = Math.abs(v); dy = v; gy = at; } }
  const moved = { ...r, x: r.x + dx, y: r.y + dy };
  const guides: Guide[] = [];
  if (gx !== null) {
    const hits = t.xs.filter((s) => Math.abs(s.at - gx!) < 0.01).map((s) => s.r);
    const ys = [moved.y, moved.y + moved.h, ...hits.flatMap((h) => [h.y, h.y + h.h])];
    guides.push({ axis: "x", at: gx, from: Math.min(...ys), to: Math.max(...ys) });
  }
  if (gy !== null) {
    const hits = t.ys.filter((s) => Math.abs(s.at - gy!) < 0.01).map((s) => s.r);
    const xs = [moved.x, moved.x + moved.w, ...hits.flatMap((h) => [h.x, h.x + h.w])];
    guides.push({ axis: "y", at: gy, from: Math.min(...xs), to: Math.max(...xs) });
  }
  return { dx: gx === null ? 0 : dx, dy: gy === null ? 0 : dy, guides };
}

export type Align = "left" | "center" | "right" | "top" | "middle" | "bottom";

/**
 * Aligns layers. Several layers align to the box around them; a single layer aligns to its frame's safe area (the
 * area the brand checks hold text and logo to), or to the frame itself with `toFrame`.
 */
export function alignNodes(d: Doc, kit: Kit, ids: string[], a: Align, opts: { toFrame?: boolean } = {}): Doc {
  const list = topLevel(d, ids).filter((id) => !inAutoLayout(d, id) && !d.nodes[id].locked);
  if (!list.length) return d;
  let box: Rect | null;
  if (list.length === 1) {
    const p = d.nodes[list[0]].parent;
    if (!p) return d;
    const pr = absRect(d, p), s = safeOf(d.nodes[p] as FrameNode);
    box = opts.toFrame ? pr : { x: pr.x + s.x, y: pr.y + s.y, w: s.w, h: s.h };
  } else box = unionRect(list.map((id) => absRect(d, id)));
  if (!box) return d;
  let out = d;
  for (const id of list) {
    const r = absRect(out, id);
    const tx = a === "left" ? box.x : a === "right" ? box.x + box.w - r.w : a === "center" ? box.x + (box.w - r.w) / 2 : r.x;
    const ty = a === "top" ? box.y : a === "bottom" ? box.y + box.h - r.h : a === "middle" ? box.y + (box.h - r.h) / 2 : r.y;
    out = moveNodes(out, kit, [id], tx - r.x, ty - r.y);
  }
  return out;
}

/** Equal gaps between three or more layers, from the first to the last along the axis. */
export function distributeNodes(d: Doc, kit: Kit, ids: string[], axis: "x" | "y"): Doc {
  const list = topLevel(d, ids).filter((id) => !inAutoLayout(d, id) && !d.nodes[id].locked);
  if (list.length < 3) return d;
  const rs = list.map((id) => ({ id, r: absRect(d, id) })).sort((a, b) => (axis === "x" ? a.r.x - b.r.x : a.r.y - b.r.y));
  const size = (r: Rect) => (axis === "x" ? r.w : r.h), pos = (r: Rect) => (axis === "x" ? r.x : r.y);
  const first = rs[0].r, last = rs[rs.length - 1].r;
  const span = pos(last) + size(last) - pos(first);
  const gap = (span - rs.reduce((s, x) => s + size(x.r), 0)) / (rs.length - 1);
  let at = pos(first) + size(first) + gap;
  let out = d;
  for (const { id, r } of rs.slice(1, -1)) {
    out = moveNodes(out, kit, [id], axis === "x" ? at - r.x : 0, axis === "y" ? at - r.y : 0);
    at += size(r) + gap;
  }
  return out;
}
