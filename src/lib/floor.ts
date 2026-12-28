import { outlineField, blur } from "./cast.ts";
import { hexToRgb } from "./color.ts";
import type { Mark } from "./logo-mark.ts";
import { trace } from "./morph.ts";
import { simplify } from "./neon.ts";
import { ascii, pdfFile, pdfText } from "./pdf.ts";
import { OVERLAP, PAGE_MARGIN } from "./stencil.ts";

/**
 * /floor: a logo as an anamorphic floor print. A thick logo stands on the floor in front of the viewer; every point of it
 * the eye can see is carried along the line of sight down to the floor, and that flat picture is the print. It stays a list
 * of flat shapes in mm (no pixels), so the PDF is sharp at any size. Millimetres: x to the right, y away from the viewer
 * with 0 at the front edge of the paper, z up.
 */
export type P2 = [number, number];
export type P3 = [number, number, number];
/** Outlines filled together (a hole is an outline inside another), in one flat color, parts 0 to 1. `seam`: also stroke it, so neighbors leave no hairline. */
export type Shape = { loops: P2[][]; rgb: P3; seam: boolean };

const FT = 304.8;
export const SIZES = { small: { name: "Small", across: 2, away: 7 * FT, tall: 0.24 }, medium: { name: "Medium", across: 3, away: 8 * FT, tall: 0.31 }, large: { name: "Large", across: 4, away: 10 * FT, tall: 0.37 } } as const;
export const HEIGHTS = { phone: { name: "Phone in hand", mm: 55 * 25.4 }, eye: { name: "Eye level", mm: 63 * 25.4 } } as const;
export const PAPERS = { letter: { name: "US Letter", w: 215.9, h: 279.4 }, a4: { name: "A4", w: 210, h: 297 } } as const;
export type SizeId = keyof typeof SIZES;
export type HeightId = keyof typeof HEIGHTS;
export type PaperId = keyof typeof PAPERS;
export type Setup = { size: SizeId; height: HeightId; paper: PaperId };
export const SETUP: Setup = { size: "medium", height: "phone", paper: "letter" };

/** Room between the art and the edge of the printed area. */
const PAD = 8;
/** How deep the logo is and how wide its cut edge, in lengths of its longer side. */
const DEEP = 0.24, BEVEL = 0.016;
/** Where the shadow of a point one unit up falls. The light comes from the left, a little from the front. */
export const SUN: P2 = [0.42, 0.4];

/** Where the line from the eye through `q` meets the floor. */
export const toFloor = ([ex, ey, ez]: P3, [x, y, z]: P3): P2 => { const k = ez / (ez - z); return [ex + (x - ex) * k, ey + (y - ey) * k]; };

// ---- the solid

type Edge = { a: P2; b: P2; out: P2; ina: P2; inb: P2; color: number };
/** The logo standing up, its longer side 1: x from its middle, z from its foot. */
export type Solid = { w: number; h: number; outline: P2[][]; edges: Edge[]; faces: { loops: P2[][]; color: number }[]; colors: string[] };

/**
 * A traced outline without the steps of its pixels: they show on a print this large, most where a curve runs almost level.
 * Each point goes to the middle of its neighbors, fewer of them near a corner, so corners stay where they are.
 */
function even(l: P2[], reach = 11): P2[] {
  const n = l.length, near = new Int32Array(n).fill(reach), at = (p: P2[], i: number) => p[((i % n) + n) % n];
  if (n < reach * 4) return l;
  for (let i = 0; i < n; i++) {
    const a = at(l, i - 7), b = l[i], c = at(l, i + 7), turn = Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]));
    if (Math.abs(turn) > 0.6) for (let d = 1 - reach; d < reach; d++) { const j = (((i + d) % n) + n) % n; near[j] = Math.min(near[j], Math.abs(d)); }
  }
  const mean = (p: P2[]) => p.map((_, i): P2 => { let x = 0, y = 0; for (let d = -near[i]; d <= near[i]; d++) { const q = at(p, i + d); x += q[0]; y += q[1]; } return [x / (near[i] * 2 + 1), y / (near[i] * 2 + 1)]; });
  // The mean pulls a curve inward; what a second mean pulls is put back.
  const once = mean(l), twice = mean(once);
  return once.map(([x, y], i) => [x * 2 - twice[i][0], y * 2 - twice[i][1]]);
}

export function solidOf(m: Mark): Solid | null {
  const n = m.n, cell = 1 / (n * 0.8), dist = blur(m.field, n, n, 2), counts = m.colors.map((_, c) => m.label.reduce((s, v) => s + +(v === c), 0));
  const loopsAt = (f: ArrayLike<number>, level = 0): P2[][] =>
    trace(Float32Array.from(f, (d) => 0.5 - (d + level)), n, n)
      .map((l) => simplify(even(l).map(([x, y]) => ({ x, y })), 0.06).map(({ x, y }): P2 => [x + 0.5, y + 0.5]))
      .filter((l) => l.length > 2 && Math.abs(l.reduce((s, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return s + x * v - u * y; }, 0)) > 24);
  const raw = loopsAt(dist);
  if (!raw.length) return null;
  const ys = raw.flat().map((p) => p[1]), xs = raw.flat().map((p) => p[0]), foot = Math.max(...ys), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  const up = ([x, y]: P2): P2 => [(x - mid) * cell, (foot - y) * cell], cut = Math.min(BEVEL, m.stroke * 0.22);
  const labelNear = (x: number, y: number) => {
    for (let r = 0; r < 9; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const l = m.label[(Math.floor(y) + b) * n + Math.floor(x) + a]; if (l >= 0) return l; }
    return 0;
  };
  const edges = raw.flatMap((loop) => {
    // Long straight sides in short pieces: they are painted far to near, and a long one can be both.
    const l = loop.flatMap((p, i) => { const q = loop[(i + 1) % loop.length], k = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 14); return Array.from({ length: k }, (_, j): P2 => [p[0] + ((q[0] - p[0]) * j) / k, p[1] + ((q[1] - p[1]) * j) / k]); });
    // The traced line keeps the logo on its right, so left of it is out.
    const outs = l.map((p, i): P2 => { const q = l[(i + 1) % l.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / d, -(q[0] - p[0]) / d]; });
    const inner = l.map(([x, y], i): P2 => { const a = outs[(i + l.length - 1) % l.length], b = outs[i], s = [a[0] + b[0], a[1] + b[1]], k = (cut * 1.12 / cell) * 2 / Math.max(1, s[0] ** 2 + s[1] ** 2); return [x - s[0] * k, y - s[1] * k]; });
    return l.map((p, i): Edge => { const j = (i + 1) % l.length, o = outs[i]; return { a: up(p), b: up(l[j]), out: [o[0], -o[1]], ina: up(inner[i]), inb: up(inner[j]), color: labelNear((p[0] + l[j][0]) / 2 - o[0] * 5, (p[1] + l[j][1]) / 2 - o[1] * 5) }; });
  });
  // The whole face in its commonest color, the other colors on top, each cut by the same outline.
  const main = counts.indexOf(Math.max(...counts)), faces = [{ loops: loopsAt(dist, cut).map((l) => l.map(up)), color: main }];
  m.colors.forEach((_, c) => {
    if (c === main || !counts[c]) return;
    const own = blur(outlineField(Uint8Array.from(m.label, (l) => +(l === c || l < 0)), n).map((d) => d / 0.8), n, n, 1);
    faces.push({ loops: loopsAt(own.map((d, i) => Math.max(d, dist[i] + cut))).map((l) => l.map(up)), color: c });
  });
  return { w: (Math.max(...xs) - Math.min(...xs)) * cell, h: (foot - Math.min(...ys)) * cell, outline: raw.map((l) => l.map(up)), edges, faces, colors: m.colors };
}

// ---- light

const unit = (v: P3): P3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const LIGHT = unit([-SUN[0], -SUN[1] - 0.35, 1]);
/** A flat side's color: what turns to the light goes toward white, what turns away gets deeper but keeps its hue. */
function lit(hex: string, normal: P3, gloss = 0): P3 {
  const d = normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2], deep = 0.36 + 0.64 * Math.min(1, Math.max(0, d + 0.42)), white = Math.max(0, d - 0.52) * 0.62 + gloss;
  // A near-white logo would vanish on white paper: it is printed as light grey porcelain.
  const rgb = hexToRgb(hex), light = Math.min(1, 200 / (0.21 * rgb[0] + 0.72 * rgb[1] + 0.07 * rgb[2] || 1));
  return rgb.map((v) => { const c = (v / 255) * light * deep; return Math.min(1, c + (1 - c) * white + 0.035 * (1 - white)); }) as P3;
}
const SHADE: P3 = [0.67, 0.69, 0.73];

/** What is left of an outline on the side of the line where a·x + b·y ≥ c. */
export function clip(l: P2[], a: number, b: number, c: number): P2[] {
  const at = (p: P2) => a * p[0] + b * p[1] - c;
  return l.flatMap((p, i) => { const q = l[(i + 1) % l.length], u = at(p), v = at(q), cross: P2[] = u >= 0 !== v >= 0 ? [[p[0] + ((q[0] - p[0]) * u) / (u - v), p[1] + ((q[1] - p[1]) * u) / (u - v)]] : []; return u >= 0 ? [p, ...cross] : cross; });
}
const areaOf = (l: P2[]) => Math.abs(l.reduce((s, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return s + x * v - u * y; }, 0)) / 2;

/** The print of the solid `long` mm on its longer side, its face standing on the line y = `front`: the shadow first, then far to near. */
export function flatten(s: Solid, long: number, front: number, eye: P3): Shape[] {
  const deep = DEEP * long, cut = Math.min(...s.edges.map((e) => Math.hypot(e.ina[0] - e.a[0], e.ina[1] - e.a[1]))) * long, out: Shape[] = [];
  const at = ([x, z]: P2, y: number): P3 => [x * long, front + y, z * long], see = (p: P2, y: number) => toFloor(eye, at(p, y)), fall = (p: P2, y: number): P2 => [p[0] * long + SUN[0] * p[1] * long, front + y + SUN[1] * p[1] * long];
  for (const y of [cut, deep]) out.push({ loops: s.outline.map((l) => l.map((p) => fall(p, y))), rgb: SHADE, seam: true });
  for (const e of s.edges) out.push({ loops: [[fall(e.a, cut), fall(e.b, cut), fall(e.b, deep), fall(e.a, deep)]], rgb: SHADE, seam: true });
  // Seen along the depth, every line of sight runs straight away from the eye's own spot in the logo's plane: nearer to that spot is in front.
  const spot: P2 = [eye[0] / long, eye[2] / long], far = (e: Edge) => Math.hypot((e.a[0] + e.b[0]) / 2 - spot[0], (e.a[1] + e.b[1]) / 2 - spot[1]);
  for (const e of s.edges.filter((e) => e.out[0] * (spot[0] - (e.a[0] + e.b[0]) / 2) + e.out[1] * (spot[1] - (e.a[1] + e.b[1]) / 2) > 0).sort((a, b) => far(b) - far(a))) {
    out.push({ loops: [[see(e.a, cut), see(e.b, cut), see(e.b, deep), see(e.a, deep)]], rgb: lit(s.colors[e.color], [e.out[0], 0, e.out[1]]), seam: true });
  }
  // Behind the cut edge, so a tight corner of it never lets the paper through.
  out.push({ loops: s.outline.map((l) => l.map((p) => see(p, cut))), rgb: lit(s.colors[s.faces[0].color], [0, -0.4, -1]), seam: false });
  for (const e of s.edges) { const n = unit([e.out[0], -1, e.out[1]]); out.push({ loops: [[see(e.a, cut), see(e.b, cut), see(e.inb, 0), see(e.ina, 0)]], rgb: lit(s.colors[e.color], n, n[2] > 0.3 ? 0.18 : 0), seam: true }); }
  for (const f of s.faces) {
    out.push({ loops: f.loops.map((l) => l.map((p) => see(p, 0))), rgb: lit(s.colors[f.color], [0, -1, 0]), seam: false });
    // Two hard-edged bars of a window mirrored in the polished face.
    for (const [from, to] of [[0.02, 0.2], [0.25, 0.31]]) {
      const bar = f.loops.map((l) => clip(clip(l, 1, -0.55, from - 0.3), -1, 0.55, 0.3 - to)).filter((l) => l.length > 2);
      if (bar.length) out.push({ loops: bar.map((l) => l.map((p) => see(p, 0))), rgb: lit(s.colors[f.color], [0, -1, 0], 0.17), seam: false });
    }
  }
  return out;
}

// ---- the sheets

/** One sheet: where its printed area lies on the floor (left, near, right, far) and what of the paper shows once the sheets are glued. */
export type Sheet = { n: number; col: number; row: number; area: Box; laid: Box; right: number; below: number; left: boolean; above: boolean };
export type Box = [number, number, number, number];
export type Plan = {
  setup: Setup; shapes: Shape[]; sheets: Sheet[]; cols: number; rows: number;
  /** The whole glued picture, paper edges included. */
  floor: Box;
  /** The object the viewer believes in: its width, height and where its face stands. */
  object: { w: number; h: number; front: number };
  eye: P3;
};

const grow = (b: Box, l: P2[]) => { for (const [x, y] of l) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };
export const boxOf = (shapes: Shape[]): Box => shapes.reduce((b, s) => s.loops.reduce(grow, b), [Infinity, Infinity, -Infinity, -Infinity] as Box);
/** Does the shape put any ink in the box? */
const inks = (s: Shape, [x0, y0, x1, y1]: Box) => s.loops.reduce((sum, l) => sum + areaOf(clip(clip(clip(clip(l, 1, 0, x0), -1, 0, -x1), 0, 1, y0), 0, -1, -y1)), 0) > 1;
const touches = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

export function planOf(solid: Solid, setup: Setup): Plan {
  const size = SIZES[setup.size], paper = PAPERS[setup.paper], H = HEIGHTS[setup.height].mm, eye: P3 = [0, -size.away, H], front = PAGE_MARGIN + PAD;
  const aw = paper.w - PAGE_MARGIN * 2, ah = paper.h - PAGE_MARGIN * 2, sx = aw - OVERLAP, sy = ah - OVERLAP, room = size.across * sx + OVERLAP - PAD * 2;
  // The largest logo whose print is no wider than the sheets and whose top stays well under the eye.
  let lo = 20, hi = (size.tall * H) / solid.h;
  const wide = (long: number) => { const b = boxOf([{ loops: solid.outline.flatMap((l) => [0, DEEP * long].flatMap((y) => [l.map((p) => toFloor(eye, [p[0] * long, front + y, p[1] * long])), l.map(([x, z]): P2 => [(x + SUN[0] * z) * long, 0])])), rgb: SHADE, seam: false }]); return b[2] - b[0]; };
  if (wide(hi) > room) for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (wide(mid) > room) hi = mid; else lo = mid; } else lo = hi;
  const shapes = flatten(solid, lo, front, eye), box = boxOf(shapes), count = (len: number, step: number) => Math.max(1, Math.ceil((len - OVERLAP - 1e-6) / step));
  const cols = count(box[2] - box[0] + PAD * 2, sx), rows = count(box[3] - front + PAD * 2, sy), left = (box[0] + box[2] - (cols * sx + OVERLAP)) / 2;
  const areaAt = (c: number, r: number): Box => { const x = left + c * sx, y = PAGE_MARGIN + (rows - 1 - r) * sy; return [x, y, x + aw, y + ah]; };
  const bounds = shapes.map((s) => boxOf([s])), ids = new Map<string, number>();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = areaAt(c, r), middle = r === rows - 1 && a[0] <= 0 && a[2] - OVERLAP > 0;
    // What the sheet before already shows in the shared strip is no reason for another sheet.
    const own: Box = [a[0] + (c ? OVERLAP : 0), a[1], a[2], a[3] - (r ? OVERLAP : 0)];
    if (middle || shapes.some((s, i) => touches(bounds[i], own) && inks(s, own))) ids.set(`${c},${r}`, ids.size + 1);
  }
  const at = (c: number, r: number) => ids.get(`${c},${r}`) ?? 0;
  const sheets = [...ids].map(([k, n]): Sheet => {
    const [col, row] = k.split(",").map(Number), area = areaAt(col, row), [x0, y0, x1, y1] = area, lft = at(col - 1, row) > 0, above = at(col, row - 1) > 0, right = at(col + 1, row), below = at(col, row + 1), m = PAGE_MARGIN;
    return { n, col, row, area, left: lft, above, right, below, laid: [lft ? x0 : x0 - m, below ? y0 + OVERLAP : y0 - m, right ? x1 - OVERLAP : x1 + m, above ? y1 : y1 + m] };
  });
  const floor = sheets.reduce((b, s) => grow(b, [[s.laid[0], s.laid[1]], [s.laid[2], s.laid[3]]]), [Infinity, Infinity, -Infinity, -Infinity] as Box);
  return { setup, shapes, sheets, cols, rows, floor, object: { w: solid.w * lo, h: solid.h * lo, front }, eye };
}

// ---- words

export const feet = (mm: number) => { const inches = Math.round(mm / 25.4), ft = Math.floor(inches / 12); return `${ft ? `${ft} ft ` : ""}${inches % 12 || !ft ? `${inches % 12} in` : ""}`.trim(); };
export const both = (mm: number) => `${feet(mm)} (${Math.round(mm / 10)} cm)`;
/** Pages in the PDF: the map, the sheets, the mark to stand on. */
export const pageCount = (p: Plan) => p.sheets.length + 2;

// ---- the PDF

const n2 = (v: number) => String(Math.round(v * 100) / 100), n3 = (v: number) => String(Math.round(v * 1000) / 1000);
const ink = (s: Shape) => `${s.rgb.map(n3).join(" ")} rg${s.seam ? ` ${s.rgb.map(n3).join(" ")} RG` : ""}\n${s.loops.map((l) => `${l.map((p, i) => `${n2(p[0])} ${n2(p[1])} ${i ? "l" : "m"}`).join(" ")} h`).join("\n")} ${s.seam ? "B*" : "f*"}`;
const DARK = "0.08 0.09 0.11", SOFT = "0.35 0.37 0.41";
/** Helvetica's letter widths in thousandths, from the space on; it is only needed to center a line. */
const LETTERS = "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584".split(" ").map(Number);
const widthOf = (t: string) => [...t].reduce((s, c) => s + (LETTERS[c.charCodeAt(0) - 32] ?? 556), 0) / 1000;
const line = (...p: number[]) => `${n2(p[0])} ${n2(p[1])} m ${n2(p[2])} ${n2(p[3])} l S`;

export function floorPdf(p: Plan, title: string): Uint8Array {
  const paper = PAPERS[p.setup.paper], m = PAGE_MARGIN, name = ascii(title).trim().slice(0, 28) || "Logo", bounds = p.shapes.map((s) => boxOf([s])), total = p.sheets.length;
  const page = (s: Sheet) => {
    const [x0, , , y1] = s.area, aw = paper.w - m * 2, ah = paper.h - m * 2, out: string[] = [], X = m + aw - OVERLAP, Y = m + ah - OVERLAP;
    // Floor to page: x runs the same way, the far edge is the top.
    out.push(`q ${m} ${m} ${n2(aw)} ${n2(ah)} re W n 1 0 0 -1 ${n2(m - x0)} ${n2(m + y1)} cm 0.3 w 1 j`, ...p.shapes.filter((_, i) => touches(bounds[i], s.area)).map(ink), "Q");
    const tab = (x: number, y: number, w: number, h: number, words: string[]) => {
      out.push(`q ${n2(x)} ${n2(y)} ${n2(w)} ${n2(h)} re W n 1 G 0.9 w`);
      for (let d = -h; d < w; d += 4) out.push(line(x + d, y + h, x + d + h, y));
      out.push("Q", `1 g ${n2(x + 0.8)} ${n2(y + h / 2 - 5)} ${Math.min(w - 1.6, 58)} 10 re f`, ...words.map((t, i) => pdfText(x + 1.6, y + h / 2 + (words.length > 1 ? -0.8 + i * 4 : 1.2), 3, t, DARK)));
    };
    out.push("0.2 w 0.45 G [2 1.5] 0 d");
    if (s.right) out.push(line(X, m, X, m + ah));
    if (s.below) out.push(line(m, Y, m + aw, Y));
    out.push("[] 0 d 0 G 0.25 w");
    if (s.right) tab(X, m, OVERLAP, ah - (s.below ? OVERLAP : 0), ["Glue", `for ${s.right}`]);
    if (s.below) tab(m, Y, aw, OVERLAP, [`Glue. Sheet ${s.below} goes on top.`]);
    if (s.left) out.push(line(m, m - 6, m, m + ah + 6));
    if (s.above) out.push(line(m - 6, m, m + aw + 6, m));
    if (s.left || s.above) out.push(pdfText(m + 1.5, m - 1.6, 2.8, `Cut along the ${s.left && s.above ? "top and left lines" : s.left ? "left line" : "top line"} first.`, SOFT));
    if (s.row === p.rows - 1 && x0 <= 0 && x0 + aw - OVERLAP > 0) {
      const x = m - x0, y = m + ah;
      out.push(`${DARK} rg ${n2(x)} ${n2(y - 6.2)} m ${n2(x + 2.8)} ${n2(y - 1.8)} l ${n2(x - 2.8)} ${n2(y - 1.8)} l h f`, pdfText(m + 16, y + 4.4, 3, `Middle: the arrow at ${n2(x / 25.4)} in. Stand ${both(-p.eye[1])} from this edge.`, DARK));
      out.push(pdfText(paper.w - m - 46, y + 4.4, 2.8, `${name}, sheet ${s.n} of ${total}`, SOFT));
    } else out.push(pdfText(m + 16, m + ah + 4.4, 3, `of ${total}. ${name}, floor illusion. Print at 100%, not "fit to page".`, SOFT));
    out.push(pdfText(m + 1.4, m + ah + 4.8, 5.4, String(s.n), DARK, true));
    return out.join("\n");
  };

  const map = () => {
    const out: string[] = [], [fx0, fy0, fx1, fy1] = p.floor, y0 = 88, room = { w: 88, h: paper.h - y0 - 34 }, k = Math.min(room.w / (fx1 - fx0), room.h / (fy1 - fy0)), ox = m + (room.w - (fx1 - fx0) * k) / 2;
    const X = (x: number) => ox + (x - fx0) * k, Y = (y: number) => y0 + (fy1 - y) * k;
    out.push(pdfText(m, 24, 11, "Floor illusion", DARK, true), pdfText(m, 32, 5, `${name}, ${total} sheets`, SOFT));
    const steps = ["Print every page at 100%, on plain paper. Check the ruler below.", "Cut the marked edges, then glue the sheets in the order of the map.", `Stand on the mark and look through your phone at ${both(p.eye[2])}.`];
    steps.forEach((t, i) => out.push(pdfText(m, 45 + i * 8, 6, String(i + 1), DARK, true), pdfText(m + 8, 45 + i * 8, 4.4, t, DARK)));
    out.push(pdfText(m, 82, 4.4, "Map, seen from above", DARK, true));
    out.push(`q 1 0 0 -1 0 0 cm ${n3(k)} 0 0 ${n3(k)} ${n2(ox - fx0 * k)} ${n2(-(y0 + fy1 * k))} cm 0.6 w`, ...p.shapes.map(ink), "Q", "0.3 w 0.2 G");
    for (const s of p.sheets) { const [a, b, c, d] = s.laid; out.push(`${n2(X(a))} ${n2(Y(d))} ${n2((c - a) * k)} ${n2((d - b) * k)} re S`); }
    for (const s of p.sheets) { const [a, b, c, d] = s.laid, cx = X((a + c) / 2), cy = Y((b + d) / 2), w = 2.8 * String(s.n).length + 3; out.push(`1 g ${n2(cx - w / 2)} ${n2(cy - 3.4)} ${n2(w)} 6.8 re f`, pdfText(cx - 1.4 * String(s.n).length, cy + 1.75, 5, String(s.n), DARK, true)); }
    out.push(`${DARK} rg ${n2(X(0))} ${n2(Y(fy0) + 2)} m ${n2(X(0) + 3)} ${n2(Y(fy0) + 7)} l ${n2(X(0) - 3)} ${n2(Y(fy0) + 7)} l h f`, pdfText(X(0) + 5, Y(fy0) + 7, 3.6, "You stand on this side", DARK));
    // The side view: the floor, the paper, the eye and what it thinks it sees.
    const sx = 116, sw = paper.w - m - sx, D = -p.eye[1], len = D + fy1, q = sw / len, by = y0 + 62, U = (y: number) => sx + (y + D) * q, V = (z: number) => by - z * q;
    out.push(pdfText(sx, 82, 4.4, "Where to stand, from the side", DARK, true), "0.4 w 0.2 G", line(sx, by, sx + sw, by), `0.2 0.34 1 RG 1.4 w ${line(U(fy0), by - 0.5, U(fy1), by - 0.5)}`);
    out.push("0.2 w 0.45 G [1.5 1.2] 0 d", line(U(-D), V(p.eye[2]), U(fy1 - m - PAD), by), line(U(-D), V(p.eye[2]), U(p.object.front), by), "[] 0 d", `0.2 G 0.4 w ${line(U(p.object.front), by, U(p.object.front), V(p.object.h))}`);
    out.push(line(U(-D), by, U(-D), V(p.eye[2])), `${DARK} rg ${n2(U(-D) - 1.2)} ${n2(V(p.eye[2]) - 2.2)} 2.4 4.4 re f`);
    [["Phone above the floor", p.eye[2]], ["From you to the edge of the paper", D], ["Paper on the floor, across", fx1 - fx0], ["Paper on the floor, away from you", fy1 - fy0], ["The logo seems this tall", p.object.h]].forEach(([t, v], i) => out.push(pdfText(sx, by + 14 + i * 13, 3.6, t as string, SOFT), pdfText(sx, by + 19.5 + i * 13, 5, both(v as number), DARK, true)));
    // The ruler shows a printer that shrank the page.
    const ry = paper.h - 14;
    out.push("0.4 w 0 G", line(m, ry, m + 101.6, ry), ...[0, 1, 2, 3, 4].map((i) => line(m + i * 25.4, ry - 3, m + i * 25.4, ry)), pdfText(m + 105, ry, 3.6, "This line is 4 in (101.6 mm). If not, set 100%.", DARK));
    return out.join("\n");
  };

  const mark = () => {
    const cx = paper.w / 2, out: string[] = [], c = 0.5523, ring = (r: number, y: number) => `${n2(cx + r)} ${y} m ${[[1, c, c, 1, 0, 1], [-c, 1, -1, c, -1, 0], [-1, -c, -c, -1, 0, -1], [c, -1, 1, -c, 1, 0]].map((b) => `${b.map((v, i) => n2((i % 2 ? y : cx) + v * r)).join(" ")} c`).join(" ")} h`;
    const center = (y: number, size: number, t: string, bold = false, color = DARK) => pdfText(cx - (bold ? t.length * 0.272 : widthOf(t) / 2) * size, y, size, t, color, bold);
    out.push(center(28, 5, "This side to the paper", false, SOFT), `${DARK} rg ${n2(cx)} 32 m ${n2(cx + 7)} 43 l ${n2(cx - 7)} 43 l h f`);
    out.push(`${DARK} rg ${ring(62, 112)} f 1 g ${ring(56, 112)} f ${DARK} rg ${ring(4, 112)} f`, "0.6 w 0.08 G", line(cx - 40, 112, cx + 40, 112), line(cx, 72, cx, 152));
    out.push(center(194, 17, "Stand here", true), center(208, 6.4, `Phone ${both(p.eye[2])} above the dot`), center(218, 6.4, `Dot ${both(-p.eye[1])} from the front edge of the paper`), center(228, 6.4, "In line with the arrow on the front sheet"));
    out.push(center(242, 4.4, "Close one eye, or look through the camera. Zoom in instead of walking closer.", false, SOFT));
    return out.join("\n");
  };
  return pdfFile([map(), ...p.sheets.map(page), mark()].map((body) => ({ w: paper.w, h: paper.h, body })));
}

// ---- walking round it

/** Where the camera is: `az` round the print and `el` up from the floor, in radians. */
export type Walk = { az: number; el: number };
export type View = { eye: P3; at: P3; tan: number };
const middle = (p: Plan) => p.floor[3] * 0.48, clamp01 = (v: number) => Math.min(1, Math.max(0, v)), soft = (v: number) => { const k = clamp01(v); return k * k * (3 - 2 * k); };
export const spotOf = (p: Plan): Walk => ({ az: 0, el: Math.atan2(p.eye[2], middle(p) - p.eye[1]) });
export const ABOVE: Walk = { az: -0.5, el: 1.36 };
/** How far off the spot, in radians. */
export const offSpot = (p: Plan, w: Walk) => Math.hypot(Math.atan2(Math.sin(w.az), Math.cos(w.az)), w.el - spotOf(p).el);

/** The camera for a walk position; on the spot it is exactly the eye the print was made for. `tan` is half the picture's height one unit away. */
export function viewOf(p: Plan, w: Walk, aspect: number): View {
  const { el } = spotOf(p), cy = middle(p), near = Math.hypot(p.eye[2], cy - p.eye[1]), tan = Math.max((p.object.h * 1.12) / near, (p.object.w * 0.86) / near / aspect);
  const len = p.floor[3], wide = p.floor[2] - p.floor[0], far = Math.max((len * 0.66) / tan, (wide * 0.72) / tan / aspect), off = soft(offSpot(p, w) / 0.5), r = near + (far - near) * soft((w.el - el) / (1.36 - el)), c = Math.cos(w.el) * r;
  const seen: P3 = [0, p.object.front, p.object.h * 0.42], at = seen.map((v, i) => v + ([0, cy, 0][i] - v) * off) as P3;
  return { eye: [Math.sin(w.az) * c, cy - Math.cos(w.az) * c, Math.sin(w.el) * r], at, tan };
}

/** The camera walk of the saved video, 0 to 1: high above, down to the spot, a rest there, then off to the side. */
export function walkAt(p: Plan, t: number): Walk {
  const spot = spotOf(p), a = soft((t - 0.08) / 0.44), b = soft((t - 0.74) / 0.26);
  return { az: ABOVE.az * (1 - a) + 0.95 * b, el: ABOVE.el + (spot.el - ABOVE.el) * a + 0.3 * b };
}

// ---- the share link

export function floorLink(origin: string, s: Setup, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams({ size: s.size, view: s.height, paper: s.paper, ...("id" in kit ? { kit: kit.id } : {}) });
  return `${origin}/floor?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readFloorLink(search: string, hash: string): Setup & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), pick = <T extends string>(of: Record<T, unknown>, v: string | null, or: T) => (v && Object.hasOwn(of, v) ? (v as T) : or), packed = hash.replace(/^#/, "");
  return { size: pick(SIZES, q.get("size"), SETUP.size), height: pick(HEIGHTS, q.get("view"), SETUP.height), paper: pick(PAPERS, q.get("paper"), SETUP.paper), kit: q.get("kit"), packed: packed.length > 1 ? packed : null };
}
