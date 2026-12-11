import type { Rect } from "../layout.ts";

/**
 * The /design canvas view: where the canvas sits on screen and how far it is zoomed, the rulers along its edges, and the
 * red lines that measure the gap between the selection and another layer (Alt). Pure, so the tests can check the maths.
 */

export type View = { x: number; y: number; zoom: number };

export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 8;
export const clampZoom = (z: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));

/** The view after zooming by `k` about the screen point (cx, cy), which stays put. */
export function zoomAt(v: View, k: number, cx: number, cy: number): View {
  const zoom = clampZoom(v.zoom * k);
  return { zoom, x: cx - ((cx - v.x) / v.zoom) * zoom, y: cy - ((cy - v.y) / v.zoom) * zoom };
}

/** The view that shows `r` centred in a W x H screen with `pad` pixels around it, never closer than `max`. */
export function viewToFit(r: Rect, W: number, H: number, pad = 64, max = 4): View {
  const zoom = clampZoom(Math.min(max, Math.min((W - 2 * pad) / Math.max(r.w, 1), (H - 2 * pad) / Math.max(r.h, 1))));
  return { zoom, x: (W - r.w * zoom) / 2 - r.x * zoom, y: (H - r.h * zoom) / 2 - r.y * zoom };
}

/**
 * A view part way from `a` to `b` (t from 0 to 1) on a W x H screen: the zoom moves on a log scale so it feels even,
 * and the canvas point at the screen's centre moves in a straight line.
 */
export function lerpView(a: View, b: View, t: number, W: number, H: number): View {
  const zoom = Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * t);
  const ca = { x: (W / 2 - a.x) / a.zoom, y: (H / 2 - a.y) / a.zoom }, cb = { x: (W / 2 - b.x) / b.zoom, y: (H / 2 - b.y) / b.zoom };
  const c = { x: ca.x + (cb.x - ca.x) * t, y: ca.y + (cb.y - ca.y) * t };
  return { zoom, x: W / 2 - c.x * zoom, y: H / 2 - c.y * zoom };
}

export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

// ---- rulers ------------------------------------------------------------------------------------------------------

/** The gap between labelled ruler ticks, in canvas units: 1, 2 or 5 times a power of ten, at least `minPx` apart. */
export function rulerStep(zoom: number, minPx = 72): number {
  const raw = minPx / zoom;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 5, 10]) if (p * m >= raw) return p * m;
  return p * 10;
}

/**
 * Labelled ticks along one ruler: `offset` is the view's x (or y), `length` the ruler's length in screen pixels and
 * `origin` the canvas position that reads 0 (the focused frame's corner, as in other design tools).
 */
export function rulerTicks(offset: number, zoom: number, length: number, origin = 0): { at: number; label: number }[] {
  const step = rulerStep(zoom);
  const start = Math.floor(((0 - offset) / zoom - origin) / step) * step;
  const out: { at: number; label: number }[] = [];
  for (let v = start; ; v += step) {
    const at = (v + origin) * zoom + offset;
    if (at > length) break;
    if (at >= -1) out.push({ at, label: Math.round(v * 1000) / 1000 });
    if (out.length > 400) break;
  }
  return out;
}

// ---- measuring ---------------------------------------------------------------------------------------------------

/** One red measuring line in canvas units: along x or y, from `a` to `b`, at `at` on the other axis. */
export type Redline = { axis: "x" | "y"; a: number; b: number; at: number; value: number };

/**
 * The gaps between the selection `s` and a target `t`, as red lines: inside the target, the distance to each of its
 * four edges; beside it, the gap between the facing edges. Zero gaps are left out.
 */
export function redlines(s: Rect, t: Rect): Redline[] {
  const out: Redline[] = [];
  const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
  const inside = s.x >= t.x - 0.01 && s.y >= t.y - 0.01 && s.x + s.w <= t.x + t.w + 0.01 && s.y + s.h <= t.y + t.h + 0.01;
  const push = (axis: "x" | "y", a: number, b: number, at: number) => { const v = Math.abs(b - a); if (v > 0.01) out.push({ axis, a: Math.min(a, b), b: Math.max(a, b), at, value: Math.round(v * 100) / 100 }); };
  if (inside) {
    push("x", t.x, s.x, cy);
    push("x", s.x + s.w, t.x + t.w, cy);
    push("y", t.y, s.y, cx);
    push("y", s.y + s.h, t.y + t.h, cx);
    return out;
  }
  // Beside: the facing edges on each axis where the boxes do not overlap.
  const midY = (Math.max(s.y, t.y) + Math.min(s.y + s.h, t.y + t.h)) / 2;
  const midX = (Math.max(s.x, t.x) + Math.min(s.x + s.w, t.x + t.w)) / 2;
  const overlapY = s.y < t.y + t.h && t.y < s.y + s.h;
  const overlapX = s.x < t.x + t.w && t.x < s.x + s.w;
  if (s.x + s.w <= t.x) push("x", s.x + s.w, t.x, overlapY ? midY : cy);
  else if (t.x + t.w <= s.x) push("x", t.x + t.w, s.x, overlapY ? midY : cy);
  if (s.y + s.h <= t.y) push("y", s.y + s.h, t.y, overlapX ? midX : cx);
  else if (t.y + t.h <= s.y) push("y", t.y + t.h, s.y, overlapX ? midX : cx);
  // Overlapping without one inside the other: the gaps between matching edges.
  if (!out.length) {
    push("x", Math.min(s.x, t.x), Math.max(s.x, t.x), cy);
    push("y", Math.min(s.y, t.y), Math.max(s.y, t.y), cx);
  }
  return out;
}
