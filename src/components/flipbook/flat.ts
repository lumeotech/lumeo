import { hexToRgb } from "@/lib/color";
import { bend, CARD, coverInks, curlAt, FREE, LEAVES, LOOP, PAGE, SHEET, THICK, type Book } from "@/lib/flipbook";

export type View = { eye: [number, number, number]; at: [number, number, number]; fov: number };
type V3 = readonly [number, number, number];
/** Where the sun stands from what it lights. */
export const SUN: V3 = [-170, 190, 330];

/** From the front and a hair to the left: the fronts of the falling pages show, and the turned ones leave the drawing free. `aspect`: the picture's width over its height. */
export function deskView(aspect: number): View {
  const fov = 24, need = Math.max(78, 172 / aspect), d = need / 2 / Math.tan((fov * Math.PI) / 360), a = (52 * Math.PI) / 180, b = (-5 * Math.PI) / 180, at: View["at"] = [6, 2, 16];
  return { eye: [at[0] + d * Math.cos(a) * Math.sin(b), at[1] - d * Math.cos(a) * Math.cos(b), at[2] + d * Math.sin(a)], at, fov };
}

const H2 = PAGE.h / 2, B = PAGE.bind, N = 30;
const unit = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; }, dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A color under so much light, 1 being its own, with a little of the sky's gloss on top. */
const lit = (hex: string, by: number, gloss = 0) => `rgb(${hexToRgb(hex).map((v) => Math.round(255 * Math.min(1, by * (v / 255) ** 2.2 + gloss) ** (1 / 2.2))).join(" ")})`;
/** `k` of the way from one color to another, as the screen mixes them. */
const mixed = (a: string, b: string, k: number) => { const p = hexToRgb(a), q = hexToRgb(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * k)).join(" ")})`; };
function hull(pts: [number, number][]): [number, number][] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]) => { const o: [number, number][] = []; for (const p of list) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (p[1] - o[o.length - 2][1]) <= (o[o.length - 1][1] - o[o.length - 2][1]) * (p[0] - o[o.length - 2][0])) o.pop(); o.push(p); } return o.slice(0, -1); };
  return [...half(s), ...half(s.reverse())];
}

/**
 * The closed book as plain shapes on a 2D canvas, from the same place and under the same sun as on the stage. It is there
 * at once: the page shows it while the graphics driver builds the stage, and for good where there is no 3D.
 */
export function drawFlat(canvas: HTMLCanvasElement, book: Book, desk: string, curl: number): void {
  const x = canvas.getContext("2d")!, W = canvas.width, H = canvas.height, v = deskView(W / H);
  const f = unit([v.at[0] - v.eye[0], v.at[1] - v.eye[1], v.at[2] - v.eye[2]]), s = unit(cross(f, [0, 0, 1])), up = cross(s, f), far = H / 2 / Math.tan((v.fov * Math.PI) / 360);
  const put = (p: V3): [number, number] => { const d: V3 = [p[0] - v.eye[0], p[1] - v.eye[1], p[2] - v.eye[2]], k = far / dot(d, f); return [W / 2 + dot(d, s) * k, H / 2 - dot(d, up) * k]; };
  const trace = (loops: V3[][], open = false) => { const p = new Path2D(); for (const l of loops) { l.forEach((q, i) => p[i ? "lineTo" : "moveTo"](...put(q))); if (!open) p.closePath(); } return p; };
  const fill = (loops: V3[][], color: string | CanvasGradient) => { x.fillStyle = color; x.fill(trace(loops), "evenodd"); };

  // The upper side of the cover and the back as the stage bends them, from the bound edge to the free one.
  const side = (leaf: number) => { const o = new Float32Array((N + 1) * 3); bend(leaf, 0, curlAt(leaf, 0, curl), N, o); return [[-B, o[1]], ...Array.from({ length: N + 1 }, (_, i) => [o[i * 3], o[i * 3 + 1]])] as [number, number][]; };
  const top = side(0).map(([a, z]) => [a, z + CARD / 2] as [number, number]), last = side(LEAVES - 2), back = side(LEAVES - 1);
  const ends = (line: [number, number][], lift = 0, h = H2) => [...line.map(([a, z]): V3 => [a, -h, z + lift]), ...line.map(([a, z]): V3 => [a, h, z + lift]).reverse()];
  const front = (a: [number, number][], b: [number, number][], la = 0, lb = 0) => [...a.map(([q, z]): V3 => [q, -H2, z + la]), ...b.map(([q, z]): V3 => [q, -H2, z + lb]).reverse()];

  x.setTransform(1, 0, 0, 1, 0, 0); x.lineCap = x.lineJoin = "round"; x.fillStyle = desk; x.fillRect(0, 0, W, H);
  // What the sun throws on the desk.
  const fall = (p: V3): [number, number] => { const k = (p[2] + 0.35) / SUN[2]; return [p[0] - SUN[0] * k, p[1] - SUN[1] * k]; }, dark = mixed(desk, lit(desk, 0.1).replace(/rgb\((\d+) (\d+) (\d+)\)/, (_, r, g, b) => `#${[r, g, b].map((q) => Number(q).toString(16).padStart(2, "0")).join("")}`), 0.34);
  const wire: V3[] = LOOP.map(([a, b, z]) => [a, b, THICK + z]), size = far / Math.hypot(v.at[0] - v.eye[0], v.at[1] - v.eye[1], v.at[2] - v.eye[2]);
  const smooth = (pts: [number, number][]) => { const p = new Path2D(); pts.forEach((q, i) => { const n = pts[i + 1]; if (!i) p.moveTo(...q); if (n) p.quadraticCurveTo(...q, (q[0] + n[0]) / 2, (q[1] + n[1]) / 2); else p.lineTo(...q); }); return p; };
  x.strokeStyle = dark; x.lineWidth = 1.44 * size; x.stroke(smooth(wire.map((p) => put([...fall(p), -0.35]))));
  const high: V3[] = [...ends(top), ...ends(back, -CARD / 2), [-18.6, -17, THICK + 6], [-18.6, 17, THICK + 6]];
  fill([hull(high.map(fall)).map(([a, b]): V3 => [a, b, -0.35])], dark);

  // The clip's far half shows under the book; then the block of pages, its two cards, and the cover.
  const clip = (y: number): V3[] => [[-7, y, THICK + 0.3], [-18.4, y, THICK + 6.6], [-19.8, y, THICK + 5.4], [-19.8, y, -0.4], [-7, y, -0.4]];
  fill([clip(-17.3)], lit(book.edge, 0.3)); fill([[[-18.4, -17.3, 0.3], [-18.4, -17.3, THICK + 5], [-B, -17.3, THICK + 3.6], [-B, -17.3, 0.3]]], lit(book.edge, 0.75));
  fill([front(top, back, -CARD, CARD / 2)], lit(book.paper, 0.41)); fill([front(back, back, CARD / 2, -CARD / 2)], lit(book.cover, 0.35, 0.004));
  x.lineWidth = Math.max(0.5, SHEET * 0.3 * size); x.strokeStyle = lit(book.paper, 0.33);
  for (let i = 0; i < 12; i++) { const k = (i + 0.5) / 12; x.stroke(trace([top.map(([a, z], j): V3 => { const [c, d] = last[j]; return [a + (c - a) * k, -H2, z - CARD + (d - z + CARD) * k]; })], true)); }
  fill([ends(top, 0, H2 + 0.15)], lit(book.cover, 0.94, 0.07)); fill([front(top, top, 0, -CARD)], lit(book.cover, 0.35, 0.004));

  // The logo lies on the cover, bent with it.
  const on = ([a, b]: readonly [number, number]): V3 => { const k = Math.max(0, ((a - B) / FREE) * N), i = Math.min(N - 1, Math.floor(k)), [p, q] = [top[i + 1], top[i + 2]], t = k - i; return a < B ? [a - B, H2 - b, top[0][1]] : [p[0] + (q[0] - p[0]) * t, H2 - b, p[1] + (q[1] - p[1]) * t]; };
  for (const k of coverInks(book, false)) fill(k.loops.map((l) => l.map(on)), lit(k.color, 0.94, 0.07));

  // The clip's upper plate over the bound edge, and its wire loop.
  fill([[[-18.4, -17.3, THICK + 6.6], [-18.4, 17.3, THICK + 6.6], [-7, 17.3, THICK + 0.3], [-7, -17.3, THICK + 0.3]]], lit(book.edge, 0.9));
  x.strokeStyle = lit(book.edge, 0.98, 0.04); x.lineWidth = 1.7 * size; x.stroke(trace([[[-7, 17.2, THICK + 0.75], [-7, -17.2, THICK + 0.75]]], true));
  const loop = smooth(wire.map(put));
  for (const [w, c] of [[1.44, "#77797c"], [1, "#b4b6b9"], [0.4, "#e9ebee"]] as const) { x.strokeStyle = c; x.lineWidth = w * size; x.stroke(loop); }
}
