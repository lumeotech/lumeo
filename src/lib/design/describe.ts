import type { Doc, Node } from "./model.ts";

/**
 * A short name for the change from one document to the next, for the undo history ("Move Headline", "Delete 3
 * layers"). It compares the two documents, so no edit has to name itself; Auto-fix and other big actions pass their own.
 */
export function describeChange(a: Doc, b: Doc): string {
  if (a.name !== b.name && a.nodes === b.nodes) return "Rename design";
  const added: Node[] = [], removed: Node[] = [], changed: [Node, Node][] = [];
  for (const id in b.nodes) {
    const was = a.nodes[id], now = b.nodes[id];
    if (!was) added.push(now);
    else if (was !== now) changed.push([was, now]);
  }
  for (const id in a.nodes) if (!b.nodes[id]) removed.push(a.nodes[id]);

  const top = (list: Node[], all: Record<string, Node>) => list.filter((n) => !n.parent || !list.some((m) => m.id === n.parent && all[m.id]));
  const many = (verb: string, list: Node[]) => (list.length === 1 ? `${verb} ${list[0].name}` : `${verb} ${list.length} layers`);
  if (added.length && removed.length) return "Edit layers";
  if (added.length) { const t = top(added, b.nodes); return t.length && added.every((n) => n.type === "image") ? many("Place", t) : many("Add", t); }
  if (removed.length) return many("Delete", top(removed, a.nodes));
  if (!changed.length) return a.roots !== b.roots ? "Reorder" : "Edit";

  // What changed, ignoring layers that only moved because their frame did (auto layout, hug).
  const keys = new Set<string>();
  const touched: Node[] = [];
  for (const [was, now] of changed) {
    const diff = Object.keys({ ...was, ...now }).filter((k) => (was as Record<string, unknown>)[k] !== (now as Record<string, unknown>)[k]);
    if (!diff.length) continue;
    diff.forEach((k) => keys.add(k));
    touched.push(now);
  }
  // New objects with the same values: nothing a person would call a change.
  if (!touched.length) return "Edit";
  const only = (...ks: string[]) => [...keys].every((k) => ks.includes(k));
  const subject = (list: Node[]) => {
    // The layer the person acted on: a frame's own change wins over its children it only re-laid out.
    const lead = list.filter((n) => !list.some((m) => m.id === n.parent));
    return lead.length === 1 ? lead[0].name : list.length === 1 ? list[0].name : `${lead.length || list.length} layers`;
  };
  const who = subject(touched);
  if (only("name")) return `Rename ${who}`;
  if (only("hidden")) return touched.every((n) => n.hidden) ? `Hide ${who}` : `Show ${who}`;
  if (only("locked")) return touched.every((n) => n.locked) ? `Lock ${who}` : `Unlock ${who}`;
  if (only("x", "y")) return `Move ${who}`;
  // A new format sets the size too; a drag on the edge makes the frame free size.
  if (keys.has("format") && touched.some((n) => n.type === "frame" && n.format)) return `Format of ${who}`;
  if (only("x", "y", "w", "h", "format")) return `Resize ${who}`;
  if (keys.has("text")) return `Edit text of ${who}`;
  if (keys.has("parent") || keys.has("children")) return keys.has("parent") ? `Move ${who} into a frame` : "Reorder layers";
  if (keys.has("rotate")) return `Turn ${who}`;
  if (keys.has("layout")) return `Auto layout on ${who}`;
  if (keys.has("color") || keys.has("fill") || keys.has("stroke") || keys.has("sweep")) return `Recolor ${who}`;
  if (keys.has("size") || keys.has("weight") || keys.has("font") || keys.has("lineHeight") || keys.has("letterSpacing")) return `Type of ${who}`;
  if (keys.has("opacity")) return `Opacity of ${who}`;
  return `Edit ${who}`;
}
