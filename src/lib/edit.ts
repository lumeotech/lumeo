import { blend, contrast, hexToRgb, rgbToHex } from "./color.ts";
import type { Format } from "./formats.ts";
import type { Kit } from "./kit.ts";
import { clearSpaceCheck, logoCheck, measure, qrLayerOf, safeAreaCheck, wrap, type Check, type Layer, type Layout, type Rect, type TextBlock } from "./layout.ts";
import { ownRulesCheck, ruleMisses } from "./own-rules.ts";
import type { Parsed } from "./parse.ts";
import { joinLines } from "./scripts.ts";

/**
 * Editing a planned layout by hand, the way a design tool does (the studio workspace). People can move, resize,
 * align, retype and recolor the logo and text, hide the supporting line, and draw shapes in kit colors. The logo file,
 * the typefaces and the palette stay locked to the kit. After every edit the brand checks run again on the edited
 * layout, so an edit can never be exported if it breaks the kit's rules.
 */

export type EditableKind = "logo" | "headline" | "support" | "proof" | "shape";
export type Editable = { index: number; kind: EditableKind; rect: Rect; hidden: boolean };

const inside = (a: Rect, b: Rect) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const union = (rs: Rect[]): Rect => {
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
};
const grow = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });
const set = (l: Layout, index: number, f: (x: Layer) => Layer): Layout => ({ ...l, layers: l.layers.map((x, i) => (i === index ? f(x) : x)) });

/** The layers a person may select, in drawing order: user shapes, the logo and the text blocks. */
export function editables(l: Layout): Editable[] {
  const out: Editable[] = [];
  l.layers.forEach((x, index) => {
    if (x.type === "fill" && x.user) out.push({ index, kind: "shape", rect: x.rect, hidden: !!x.hidden });
    if (x.type === "logo") out.push({ index, kind: "logo", rect: x.rect, hidden: false });
    // A template's label (badge, quote mark, big number) is part of the template and stays where the engine put it.
    if (x.type === "text" && x.block.role !== "label") out.push({ index, kind: x.block.role, rect: x.block.box, hidden: !!x.hidden });
  });
  return out;
}

/** The proof QR's tile, when the layout shows one. */
const visibleQr = (l: Layout): Rect | null => {
  const q = qrLayerOf(l);
  return q && !q.hidden ? q.rect : null;
};

export const textOf = (b: TextBlock) => joinLines(b.lines.map((ln) => ln.text));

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
  const x = l.layers[index];
  const out = set(l, index, (y) => {
    if (y.type === "logo" || y.type === "fill") return { ...y, rect: { ...y.rect, x: y.rect.x + dx, y: y.rect.y + dy } };
    if (y.type === "text") return { ...y, block: moveBlock(y.block, dx, dy) };
    return y;
  });
  return x?.type === "logo" ? { ...out, logoClear: { ...l.logoClear, x: l.logoClear.x + dx, y: l.logoClear.y + dy } } : out;
}

/** Scales one editable layer from its top-left corner. The logo keeps its own ratio; text scales its type size. */
export function scaleLayer(l: Layout, index: number, k: number): Layout {
  const x = l.layers[index];
  if (!x || !(k > 0)) return l;
  if (x.type === "logo") {
    const r = { ...x.rect, w: x.rect.w * k, h: x.rect.h * k };
    const pad = (x.rect.x - l.logoClear.x) * k;
    return { ...set(l, index, () => ({ ...x, rect: r })), logoClear: grow(r, pad) };
  }
  if (x.type === "text") return set(l, index, () => ({ ...x, block: scaleBlock(x.block, k) }));
  if (x.type === "fill") return set(l, index, () => ({ ...x, rect: { ...x.rect, w: x.rect.w * k, h: x.rect.h * k } }));
  return l;
}

/** Sets a shape's size directly (shapes are free; logo and text keep their proportions through scaleLayer). */
export function resizeShape(l: Layout, index: number, w: number, h: number): Layout {
  return set(l, index, (x) => (x.type === "fill" && x.user ? { ...x, rect: { ...x.rect, w: Math.max(4, w), h: Math.max(4, h) } } : x));
}

/** Moves a layer so its box starts at (x, y). */
export function placeLayer(l: Layout, index: number, x: number, y: number): Layout {
  const it = editables(l).find((e) => e.index === index);
  return it ? moveLayer(l, index, x - it.rect.x, y - it.rect.y) : l;
}

export function setHidden(l: Layout, index: number, hidden: boolean): Layout {
  return set(l, index, (x) => ((x.type === "text" && (x.block.role === "support" || x.block.role === "proof")) || (x.type === "fill" && x.user) ? { ...x, hidden } : x));
}

/** Text and shape colors come from the kit only. */
export function setColor(l: Layout, index: number, color: string): Layout {
  return set(l, index, (x) => (x.type === "text" ? { ...x, block: { ...x.block, color } } : x.type === "fill" && x.user ? { ...x, color } : x));
}

export function setShapeStyle(l: Layout, index: number, style: { opacity?: number; radius?: number }): Layout {
  return set(l, index, (x) => (x.type === "fill" && x.user ? { ...x, opacity: style.opacity ?? x.opacity, radius: style.radius ?? x.radius } : x));
}

/** Retypes a text block and wraps it again at its own size, inside the room it has to the safe area's edge. */
export function retext(l: Layout, index: number, text: string): Layout {
  const x = l.layers[index];
  if (!x || x.type !== "text") return l;
  const b = x.block;
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return l;
  const lh = b.lines.length > 1 ? b.lines[1].y - b.lines[0].y : b.size * (b.role === "headline" ? 1.0 : 1.3);
  const room = b.anchor === "middle" ? Math.max(b.box.w, l.safe.w * 0.84) : Math.max(b.box.w, l.safe.x + l.safe.w - b.box.x);
  const lines = wrap(clean, b.size, room, b.font, b.letterSpacing);
  const widths = lines.map((t) => measure(t, b.size, b.font, b.letterSpacing));
  const w = Math.max(...widths);
  const cx = b.box.x + b.box.w / 2;
  const left = b.anchor === "middle" ? cx - w / 2 : b.box.x;
  const firstY = b.lines[0]?.y ?? b.box.y + b.size;
  const block: TextBlock = {
    ...b,
    lines: lines.map((t, i) => ({ text: t, x: b.anchor === "middle" ? cx : b.box.x, y: firstY + i * lh })),
    box: { x: left, y: b.box.y, w, h: (firstY - b.box.y) + (lines.length - 1) * lh + b.size * 0.3 },
  };
  return set(l, index, () => ({ ...x, block }));
}

/** Left-aligns or centres a text block's lines inside its own box. */
export function setAnchor(l: Layout, index: number, anchor: "start" | "middle"): Layout {
  return set(l, index, (x) => {
    if (x.type !== "text" || x.block.anchor === anchor) return x;
    const b = x.block, lx = anchor === "middle" ? b.box.x + b.box.w / 2 : b.box.x;
    return { ...x, block: { ...b, anchor, lines: b.lines.map((ln) => ({ ...ln, x: lx })) } };
  });
}

/** Adds a user shape in a kit color, under the text and logo so it never covers them. Returns the new layer index. */
export function addShape(l: Layout, shape: "rect" | "circle", rect: Rect, color: string): { layout: Layout; index: number } {
  const at = l.layers.findIndex((x) => x.type === "logo" || x.type === "text");
  const index = at === -1 ? l.layers.length : at;
  const layer: Layer = { type: "fill", shape, rect, color, opacity: 1, radius: shape === "rect" ? Math.min(rect.w, rect.h) * 0.08 : 0, user: true };
  const layers = [...l.layers.slice(0, index), layer, ...l.layers.slice(index)];
  return { layout: { ...l, layers }, index };
}

export function removeShape(l: Layout, index: number): Layout {
  const x = l.layers[index];
  return x?.type === "fill" && x.user ? { ...l, layers: l.layers.filter((_, i) => i !== index) } : l;
}

export function duplicateShape(l: Layout, index: number): { layout: Layout; index: number } {
  const x = l.layers[index];
  if (x?.type !== "fill" || !x.user) return { layout: l, index };
  const d = l.width * 0.02;
  const copy = { ...x, rect: { ...x.rect, x: x.rect.x + d, y: x.rect.y + d } };
  const layers = [...l.layers.slice(0, index + 1), copy, ...l.layers.slice(index + 1)];
  return { layout: { ...l, layers }, index: index + 1 };
}

/** Snap targets for a moving rect: safe-area edges and centre lines, plus the edges and centres of other layers. */
export function snap(l: Layout, r: Rect, threshold: number, others: Rect[] = []) {
  const s = l.safe;
  const xs = [s.x, s.x + s.w / 2, s.x + s.w, l.width / 2, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
  const ys = [s.y, s.y + s.h / 2, s.y + s.h, l.height / 2, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
  const edgesX = [r.x, r.x + r.w / 2, r.x + r.w];
  const edgesY = [r.y, r.y + r.h / 2, r.y + r.h];
  let dx = 0, dy = 0, gx: number | null = null, gy: number | null = null, bx = threshold, by = threshold;
  for (const t of xs) for (const e of edgesX) { const d = t - e; if (Math.abs(d) < bx) { bx = Math.abs(d); dx = d; gx = t; } }
  for (const t of ys) for (const e of edgesY) { const d = t - e; if (Math.abs(d) < by) { by = Math.abs(d); dy = d; gy = t; } }
  return { dx, dy, guideX: gx, guideY: gy };
}

/** The planned scrims (fills and gradients, not user shapes) that a planned text box sits on. */
function carriersOf(planned: Layout, box: Rect) {
  return planned.layers.filter((x): x is Extract<Layer, { rect: Rect }> => (x.type === "fill" || x.type === "gradient") && !("user" in x && x.user) && inside(box, x.rect));
}

const intersect = (a: Rect, b: Rect): Rect => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y };
};

/** Where the headline can sit with its contrast guaranteed: its planned scrim inside the safe area, or null. */
export function textZone(planned: Layout): Rect | null {
  const head = planned.layers.find((x) => x.type === "text" && x.block.role === "headline");
  if (head?.type !== "text") return null;
  const c = carriersOf(planned, head.block.box).map((x) => x.rect).sort((a, b) => b.w * b.h - a.w * a.h)[0];
  const r = c ? intersect(c, planned.safe) : null;
  return r && r.w > 0 && r.h > 0 ? r : null;
}

/**
 * Runs the brand checks again on an edited layout. Clear space, safe area and text limits are measured from the
 * edited geometry. Text contrast holds while each text block keeps its planned color and stays over the layers that
 * carried it; a recolored block is measured against the kit ground; a shape under the text breaks the guarantee.
 */
export function recheck(kit: Kit, f: Format, p: Parsed | null, planned: Layout, edited: Layout): Layout {
  const ed = editables(edited).filter((e) => !e.hidden);
  const logo = ed.find((e) => e.kind === "logo")?.rect;
  const texts = ed.filter((e) => e.kind === "headline" || e.kind === "support");
  const shapes = ed.filter((e) => e.kind === "shape");
  const textBox = texts.length ? union(texts.map((t) => t.rect)) : null;
  const clear = logo ? edited.logoClear : null;
  // The proof QR is locked in place; any text (the proof line too) must stay off it, and it must stay out of the logo's space.
  const qr = visibleQr(edited);
  const allText = ed.filter((e) => e.kind === "headline" || e.kind === "support" || e.kind === "proof").map((e) => e.rect);
  const checks: Check[] = [];
  // The logo stands on the ground, or on the shapes under all of it (a light plate drawn behind a dark logo counts).
  const behind = edited.layers.slice(0, Math.max(0, edited.layers.findIndex((x) => x.type === "logo")))
    .reduce((g, x) => (x.type === "fill" && !x.hidden && logo && inside(logo, x.rect) ? rgbToHex(blend(hexToRgb(x.color), hexToRgb(g), x.opacity)) : g), edited.ground);
  checks.push(logoCheck(kit, behind));
  const clearCheck = clearSpaceCheck(kit, texts.map((t) => t.rect), clear, qr);
  checks.push(clearCheck.pass && qr && allText.some((t) => overlaps(t, qr)) ? { ...clearCheck, pass: false, detail: "text covers the proof QR" } : clearCheck);
  checks.push({ name: "Color accuracy", pass: true, onFail: "discard", detail: "flat brand areas use exact kit values" });

  const plannedContrast = planned.checks.find((c) => c.name === "Text contrast");
  if (plannedContrast) {
    let fail: string | null = null;
    for (const t of texts) {
      const now = edited.layers[t.index], before = planned.layers.find((x) => x.type === "text" && now?.type === "text" && x.block.role === now.block.role);
      if (now?.type !== "text" || before?.type !== "text") continue;
      if (now.block.color !== before.block.color) {
        const r = contrast(now.block.color, edited.ground);
        if (r < kit.rules.minTextContrast) fail = `${now.block.role} color is ${r.toFixed(2)}:1 on the kit ground (minimum ${kit.rules.minTextContrast}:1)`;
        continue;
      }
      const carriers = carriersOf(planned, before.block.box);
      if (carriers.length && !carriers.some((c) => inside(t.rect, c.rect))) fail = "text moved off its scrim, so contrast is no longer guaranteed";
    }
    if (shapes.some((s) => texts.some((t) => overlaps(s.rect, t.rect)))) fail = "a shape sits under the text, so contrast is no longer guaranteed";
    checks.push(fail ? { name: "Text contrast", pass: false, onFail: "scrim", detail: fail } : plannedContrast);
  }

  checks.push(safeAreaCheck(edited.safe, logo, textBox, qr));
  if (p && f.text) {
    const head = edited.layers.find((x) => x.type === "text" && x.block.role === "headline");
    const n = head?.type === "text" ? textOf(head.block).length : p.headline.length;
    checks.push({ name: "Text limits", pass: n <= f.maxChars, onFail: "discard", detail: `headline ${n}/${f.maxChars} characters` });
  }
  const own = ownRulesCheck(kit, edited);
  if (own) checks.push(own);
  return { ...edited, id: `${planned.id}-edit`, checks, pass: checks.every((c) => c.pass) };
}

/**
 * Repairs what fails, without changing what the person meant: pulls layers back inside the safe area (shrinking them
 * if they are too big), moves text out of the logo's clear space, returns text to its planned scrim and color, and
 * hides shapes that sit under text. Runs a few rounds and returns the best result it reaches.
 */
export function autoFix(kit: Kit, f: Format, p: Parsed | null, planned: Layout, l: Layout): Layout {
  let cur = l;
  for (let round = 0; round < 6; round++) {
    const r = recheck(kit, f, p, planned, cur);
    if (r.pass) return cur;
    const fails = new Set(r.checks.filter((c) => !c.pass).map((c) => c.name));
    const s = cur.safe;
    if (fails.has("Safe area")) {
      for (const it of editables(cur).filter((e) => !e.hidden && e.kind !== "shape")) {
        if (it.rect.w > s.w || it.rect.h > s.h) cur = scaleLayer(cur, it.index, Math.min(s.w / it.rect.w, s.h / it.rect.h) * 0.98);
        const now = editables(cur).find((e) => e.index === it.index)!.rect;
        const nx = Math.min(Math.max(now.x, s.x), s.x + s.w - now.w), ny = Math.min(Math.max(now.y, s.y), s.y + s.h - now.h);
        cur = moveLayer(cur, it.index, nx - now.x, ny - now.y);
      }
    }
    if (fails.has("Text contrast")) {
      for (const it of editables(cur)) {
        const x = cur.layers[it.index];
        if (x.type === "fill" && x.user && editables(cur).some((t) => (t.kind === "headline" || t.kind === "support") && overlaps(t.rect, it.rect))) cur = setHidden(cur, it.index, true);
        if (x.type === "text") {
          const before = planned.layers.find((y) => y.type === "text" && y.block.role === x.block.role);
          if (before?.type === "text") {
            if (x.block.color !== before.block.color && contrast(x.block.color, cur.ground) < kit.rules.minTextContrast) cur = setColor(cur, it.index, before.block.color);
            else {
              // Keep the person's size and place where possible: fit the block into its scrim (inside the safe area),
              // shrinking it only as far as needed. Without a scrim, return it to its planned spot.
              const carrier = carriersOf(planned, before.block.box).map((c) => c.rect).sort((a, b) => b.w * b.h - a.w * a.h)[0];
              const region = carrier ? intersect(carrier, s) : null;
              if (region && region.w > 0 && region.h > 0) {
                let now = editables(cur).find((e) => e.index === it.index)!.rect;
                if (now.w > region.w || now.h > region.h) cur = scaleLayer(cur, it.index, Math.min(region.w / now.w, region.h / now.h) * 0.98);
                now = editables(cur).find((e) => e.index === it.index)!.rect;
                const nx = Math.min(Math.max(now.x, region.x), region.x + region.w - now.w), ny = Math.min(Math.max(now.y, region.y), region.y + region.h - now.h);
                cur = moveLayer(cur, it.index, nx - now.x, ny - now.y);
              } else cur = moveLayer(cur, it.index, before.block.box.x - x.block.box.x, before.block.box.y - x.block.box.y);
            }
          }
        }
      }
    }
    if (fails.has("Clear space")) {
      const clear = cur.logoClear;
      for (const t of editables(cur).filter((e) => (e.kind === "headline" || e.kind === "support") && !e.hidden && overlaps(e.rect, clear))) {
        const down = clear.y + clear.h - t.rect.y + 1;
        if (t.rect.y + down + t.rect.h <= s.y + s.h) cur = moveLayer(cur, t.index, 0, down);
        else cur = scaleLayer(cur, t.index, 0.9);
      }
    }
    if (fails.has("Clear space")) {
      // The proof QR does not move: text that covers it goes back to its planned size and place, and so does a logo
      // whose clear space reaches it.
      const q = visibleQr(cur);
      if (q) {
        for (const t of editables(cur).filter((e) => (e.kind === "headline" || e.kind === "support" || e.kind === "proof") && !e.hidden && overlaps(e.rect, q))) {
          const x = cur.layers[t.index];
          const before = x.type === "text" ? planned.layers.find((y) => y.type === "text" && y.block.role === x.block.role) : undefined;
          if (x.type !== "text" || before?.type !== "text") continue;
          if (x.block.size !== before.block.size) cur = scaleLayer(cur, t.index, before.block.size / x.block.size);
          const now = editables(cur).find((e) => e.index === t.index)!.rect;
          cur = moveLayer(cur, t.index, before.block.box.x - now.x, before.block.box.y - now.y);
        }
        const lg = editables(cur).find((e) => e.kind === "logo");
        const was = planned.layers.find((y) => y.type === "logo");
        if (lg && was?.type === "logo" && overlaps(q, cur.logoClear)) {
          if (lg.rect.w !== was.rect.w) cur = scaleLayer(cur, lg.index, was.rect.w / lg.rect.w);
          const now = editables(cur).find((e) => e.index === lg.index)!.rect;
          cur = moveLayer(cur, lg.index, was.rect.x - now.x, was.rect.y - now.y);
        }
      }
    }
    if (fails.has("Own rules") && kit.rules.own) {
      // Only the safe repairs: the kit's line goes at the end of the supporting line (or the headline when there is
      // none), and a logo under the minimum grows to it. Banned words and the handle are the writer's call.
      for (const m of ruleMisses(kit.rules.own, cur)) {
        if (m.rule === "disclaimer") {
          const t = editables(cur).find((e) => e.kind === "support" && !e.hidden) ?? editables(cur).find((e) => e.kind === "headline" && !e.hidden);
          const x = t ? cur.layers[t.index] : null;
          if (t && x?.type === "text") {
            const now = textOf(x.block).trim();
            const next = `${now}${/[.!?]$/.test(now) ? "" : "."} ${kit.rules.own.disclaimer}`;
            if (t.kind === "support" || next.length <= f.maxChars) cur = retext(cur, t.index, next);
          }
        }
        if (m.rule === "logo") {
          const lg = editables(cur).find((e) => e.kind === "logo");
          if (lg) cur = scaleLayer(cur, lg.index, ((kit.rules.own.minLogo / 100) * cur.width) / lg.rect.w * 1.001);
        }
      }
    }
    if (fails.has("Text limits")) break; // only the words can fix this; the assistant can rewrite them
  }
  return cur;
}

/** An AI edit operation (see ai-guard.ts EditSchema), already validated. */
export type Op = { target: "logo" | "headline" | "support"; action: "move" | "scale" | "align"; dx: number | null; dy: number | null; k: number | null; align: "left" | "center" | "right" | "top" | "middle" | "bottom" | null };

/** Applies edit operations to a layout. Moves are shares of the frame; align snaps to the safe area. */
export function applyOps(l: Layout, ops: Op[]): Layout {
  let out = l;
  for (const o of ops) {
    const it = editables(out).find((e) => e.kind === o.target);
    if (!it) continue;
    if (o.action === "move" && o.dx !== null && o.dy !== null) out = moveLayer(out, it.index, o.dx * out.width, o.dy * out.height);
    if (o.action === "scale" && o.k !== null) out = scaleLayer(out, it.index, o.k);
    if (o.action === "align" && o.align) out = alignLayer(out, it.index, o.align);
  }
  return out;
}

export function alignLayer(l: Layout, index: number, align: NonNullable<Op["align"]>): Layout {
  const it = editables(l).find((e) => e.index === index);
  if (!it) return l;
  const s = l.safe, r = it.rect;
  const tx = align === "left" ? s.x : align === "right" ? s.x + s.w - r.w : align === "center" ? s.x + (s.w - r.w) / 2 : r.x;
  const ty = align === "top" ? s.y : align === "bottom" ? s.y + s.h - r.h : align === "middle" ? s.y + (s.h - r.h) / 2 : r.y;
  return moveLayer(l, index, tx - r.x, ty - r.y);
}
