import { ancestors, type Doc, type FrameNode, type Node } from "./model.ts";

/**
 * The layers panel as a flat list of rows, top of the paint order first (as design tools list them), with search and
 * Shift-click ranges. Pure, so the order and the ranges are tested.
 */

export type LayerRow = { id: string; depth: number; hasKids: boolean; open: boolean; match: boolean };

/**
 * The rows to show. `closed` holds collapsed frames. With a `query`, only layers whose name matches and the frames
 * that hold them are listed, and those frames are open.
 */
export function layerRows(d: Doc, closed: Record<string, boolean>, query = ""): LayerRow[] {
  const q = query.trim().toLowerCase();
  const hit = (id: string) => !!q && (d.nodes[id]?.name ?? "").toLowerCase().includes(q);
  const keep = new Set<string>();
  if (q) for (const id in d.nodes) if (hit(id)) { keep.add(id); ancestors(d, id).forEach((a) => keep.add(a)); }
  const out: LayerRow[] = [];
  const walk = (ids: string[], depth: number) => {
    for (const id of [...ids].reverse()) {
      const n = d.nodes[id];
      if (!n || (q && !keep.has(id))) continue;
      const kids = n.type === "frame" ? (n as FrameNode).children : [];
      const open = q ? true : !closed[id];
      out.push({ id, depth, hasKids: kids.length > 0, open, match: hit(id) });
      if (kids.length && open) walk(kids, depth + 1);
    }
  };
  walk(d.roots, 0);
  return out;
}

/** The rows from `anchor` to `id` (inclusive) in list order: a Shift-click range. */
export function rowRange(rows: LayerRow[], anchor: string | null, id: string): string[] {
  const a = anchor ? rows.findIndex((r) => r.id === anchor) : -1;
  const b = rows.findIndex((r) => r.id === id);
  if (b < 0) return [];
  if (a < 0) return [id];
  const [lo, hi] = a < b ? [a, b] : [b, a];
  return rows.slice(lo, hi + 1).map((r) => r.id);
}

/** `closed` with every frame above the selection opened, so a layer picked on the canvas shows in the panel. */
export function openTo(d: Doc, closed: Record<string, boolean>, ids: string[]): Record<string, boolean> {
  const need = ids.flatMap((id) => (d.nodes[id] ? ancestors(d, id) : [])).filter((a) => closed[a]);
  if (!need.length) return closed;
  const next = { ...closed };
  for (const a of need) delete next[a];
  return next;
}

/** A node and every node under it, in a fixed order: two documents whose lists match hold the same frame. */
export function subtree(d: Doc, id: string): Node[] {
  const out: Node[] = [];
  const walk = (x: string) => { const n = d.nodes[x]; if (!n) return; out.push(n); if (n.type === "frame") n.children.forEach(walk); };
  walk(id);
  return out;
}

/** True when two subtrees are the very same node objects (documents are immutable, so nothing in them changed). */
export const sameNodes = (a: Node[], b: Node[]) => a.length === b.length && a.every((n, i) => n === b[i]);
