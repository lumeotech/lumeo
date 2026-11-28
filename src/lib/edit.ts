import type { Format } from "./formats.ts";
import type { Kit } from "./kit.ts";
import type { Check, Layer, Layout, Rect, TextBlock } from "./layout.ts";
import type { Parsed } from "./parse.ts";

/**
 * Editing a planned layout by hand (the studio's canvas editor). Only the logo and the text blocks move or scale;
 * colors, typefaces and the logo file stay locked to the kit. After every edit the brand checks run again on the
 * edited layout, so an edit can never be exported if it breaks the kit's rules.
 */

export type EditableKind = "logo" | "headline" | "support";
export type Editable = { index: number; kind: EditableKind; rect: Rect };

const inside = (a: Rect, b: Rect) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const union = (rs: Rect[]): Rect => {
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
};
const grow = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });

/** The layers a person may move or scale, in drawing order. */
export function editables(l: Layout): Editable[] {
  const out: Editable[] = [];
  l.layers.forEach((x, index) => {
    if (x.type === "logo") out.push({ index, kind: "logo", rect: x.rect });
    if (x.type === "text") out.push({ index, kind: x.block.role, rect: x.block.box });
  });
  return out;
}

function moveBlock(b: TextBlock, dx: number, dy: number): TextBlock {
  return { ...b, box: { ...b.box, x: b.box.x + dx, y: b.box.y + dy }, lines: b.lines.map((ln) => ({ ...ln, x: ln.x + dx, y: ln.y + dy })) };
}

function scaleBlock(b: TextBlock, k: number): TextBlock {
  const o = { x: b.box.x, y: b.box.y };
  return {
    ...b,
    size: b.size * k,
    box: { x: o.x, y: o.y, w: b.box.w * k, h: b.box.h * k },
    lines: b.lines.map((ln) => ({ ...ln, x: o.x + (ln.x - o.x) * k, y: o.y + (ln.y - o.y) * k })),
  };
}

/** Moves one editable layer by (dx, dy) in format pixels. The logo's clear space moves with it. */
export function moveLayer(l: Layout, index: number, dx: number, dy: number): Layout {
  const layers = l.layers.map((x, i): Layer => {
    if (i !== index) return x;
    if (x.type === "logo") return { ...x, rect: { ...x.rect, x: x.rect.x + dx, y: x.rect.y + dy } };
    if (x.type === "text") return { ...x, block: moveBlock(x.block, dx, dy) };
    return x;
  });
  const isLogo = l.layers[index]?.type === "logo";
  return { ...l, layers, logoClear: isLogo ? { ...l.logoClear, x: l.logoClear.x + dx, y: l.logoClear.y + dy } : l.logoClear };
}

/** Scales one editable layer from its top-left corner. The logo keeps its own ratio; text scales its type size. */
export function scaleLayer(l: Layout, index: number, k: number): Layout {
  const x = l.layers[index];
  if (!x || (x.type !== "logo" && x.type !== "text") || !(k > 0)) return l;
  if (x.type === "logo") {
    const r = { ...x.rect, w: x.rect.w * k, h: x.rect.h * k };
    const pad = (l.logoClear.x === x.rect.x ? 0 : x.rect.x - l.logoClear.x) * k;
    const layers = l.layers.map((y, i) => (i === index ? { ...y, rect: r } as Layer : y));
    return { ...l, layers, logoClear: grow(r, pad) };
  }
  const layers = l.layers.map((y, i) => (i === index && y.type === "text" ? { ...y, block: scaleBlock(y.block, k) } : y));
  return { ...l, layers };
}

/** Snap targets for a moving rect: safe-area edges and centre lines. Returns the snapped offset and the guides hit. */
export function snap(l: Layout, r: Rect, threshold: number) {
  const s = l.safe;
  const xs = [s.x, s.x + s.w / 2, s.x + s.w, l.width / 2];
  const ys = [s.y, s.y + s.h / 2, s.y + s.h, l.height / 2];
  const edgesX = [r.x, r.x + r.w / 2, r.x + r.w];
  const edgesY = [r.y, r.y + r.h / 2, r.y + r.h];
  let dx = 0, dy = 0, gx: number | null = null, gy: number | null = null, bx = threshold, by = threshold;
  for (const t of xs) for (const e of edgesX) { const d = t - e; if (Math.abs(d) < bx) { bx = Math.abs(d); dx = d; gx = t; } }
  for (const t of ys) for (const e of edgesY) { const d = t - e; if (Math.abs(d) < by) { by = Math.abs(d); dy = d; gy = t; } }
  return { dx, dy, guideX: gx, guideY: gy };
}

/**
 * Runs the brand checks again on an edited layout. Clear space, safe area and text limits are measured from the
 * edited geometry. Text contrast stays valid only while each text block stays over the layers that carried it in the
 * planned layout (its scrim or panel); if it leaves them, contrast is no longer guaranteed and the check fails.
 */
export function recheck(kit: Kit, f: Format, p: Parsed | null, planned: Layout, edited: Layout): Layout {
  const ed = editables(edited);
  const logo = ed.find((e) => e.kind === "logo")?.rect;
  const texts = ed.filter((e) => e.kind !== "logo");
  const textBox = texts.length ? union(texts.map((t) => t.rect)) : null;
  const clear = logo ? edited.logoClear : null;
  const checks: Check[] = [];
  checks.push({ name: "Logo integrity", pass: true, onFail: "discard", detail: `kit file at its own ratio ${kit.logo.aspect.toFixed(2)}, not generated` });
  const intrudes = !!(textBox && clear && overlaps(textBox, clear));
  checks.push({ name: "Clear space", pass: !intrudes, onFail: "re-plan", detail: intrudes ? "text enters the logo's clear space" : `${kit.rules.logoClearSpace} × logo height kept clear` });
  checks.push({ name: "Color accuracy", pass: true, onFail: "discard", detail: "flat brand areas use exact kit values" });

  const plannedContrast = planned.checks.find((c) => c.name === "Text contrast");
  if (plannedContrast) {
    let carried = true;
    for (const t of texts) {
      const before = planned.layers[t.index];
      if (before?.type !== "text") continue;
      const carriers = planned.layers.slice(0, t.index).filter((x): x is Extract<Layer, { rect: Rect }> => (x.type === "fill" || x.type === "gradient") && inside(before.block.box, x.rect));
      if (carriers.length && !carriers.some((c) => inside(t.rect, c.rect))) carried = false;
    }
    checks.push(carried ? plannedContrast : { name: "Text contrast", pass: false, onFail: "scrim", detail: "text moved off its scrim, so contrast is no longer guaranteed" });
  }

  const outside = [logo, textBox].filter((r): r is Rect => !!r && !inside(r, edited.safe));
  checks.push({ name: "Safe area", pass: !outside.length, onFail: "re-plan", detail: outside.length ? "headline or logo outside the safe area" : "headline and logo inside the safe area" });
  if (p && f.text) {
    const ok = p.headline.length <= f.maxChars;
    checks.push({ name: "Text limits", pass: ok, onFail: "discard", detail: `headline ${p.headline.length}/${f.maxChars} characters` });
  }
  return { ...edited, id: `${planned.id}-edit`, checks, pass: checks.every((c) => c.pass) };
}

/** An AI edit operation (see ai-guard.ts EditSchema), already validated. */
export type Op = { target: EditableKind; action: "move" | "scale" | "align"; dx: number | null; dy: number | null; k: number | null; align: "left" | "center" | "right" | "top" | "middle" | "bottom" | null };

/** Applies edit operations to a layout. Moves are shares of the frame; align snaps to the safe area. */
export function applyOps(l: Layout, ops: Op[]): Layout {
  let out = l;
  for (const o of ops) {
    const it = editables(out).find((e) => e.kind === o.target);
    if (!it) continue;
    if (o.action === "move" && o.dx !== null && o.dy !== null) out = moveLayer(out, it.index, o.dx * out.width, o.dy * out.height);
    if (o.action === "scale" && o.k !== null) out = scaleLayer(out, it.index, o.k);
    if (o.action === "align" && o.align) {
      const s = out.safe, r = it.rect;
      const tx = o.align === "left" ? s.x : o.align === "right" ? s.x + s.w - r.w : o.align === "center" ? s.x + (s.w - r.w) / 2 : r.x;
      const ty = o.align === "top" ? s.y : o.align === "bottom" ? s.y + s.h - r.h : o.align === "middle" ? s.y + (s.h - r.h) / 2 : r.y;
      out = moveLayer(out, it.index, tx - r.x, ty - r.y);
    }
  }
  return out;
}
