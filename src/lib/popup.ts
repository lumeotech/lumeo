import { blur } from "./cast.ts";
import { blend, contrast, hexToRgb, hsl, luminance, rgbToHex } from "./color.ts";
import type { Img } from "./embroider.ts";
import { trace, type Pt } from "./morph.ts";
import { makeStencil } from "./stencil.ts";

/**
 * /popup: a logo as a pop-up card that is cut from one sheet. The sheet is folded across the middle into a floor and a
 * back. The logo and a few larger outlines of it are cut into it as layers, each parallel to the back at its own depth:
 * a layer folds up from the floor at its foot and hangs on the next layer (the last one on the back) by straps at its
 * top. Floor, layer, strap and back make a parallelogram at every opening, so all of it folds flat. Because paper is
 * only used once, a point of the sheet has one place: v runs up the sheet from the middle fold, and a layer at depth d
 * is the strip v = s - d, s being the height on it. A second plain card goes behind and shows through the openings.
 * Lengths in mm. Pure, no browser.
 */

/** One page of the folded card, 7 x 5 inches: the open sheet is 7 x 10 and fits US Letter and A4. */
export const PAGE = { w: 178, h: 127 } as const;
/** Paper left free round the art when the card is shut. */
export const MARGIN = 6;
export const LAYERS = [3, 4, 5] as const;
/** The frontmost layer's depth, the room the logo gets, how much the last outline stands out from it, and how far the logo may sink into the floor for a better foot. */
const DEPTH = 45, ROOM = { w: 104, h: 74 }, GROW = 25, SINK = 1.5;
/** The narrowest strip of paper and the narrowest opening a craft knife can follow in heavy paper: thinner lines are drawn this wide, narrower gaps closed. */
export const STRIP = 3, GAP = 2;
/** With more loose parts or holes than this the logo is printed on a plate of its own outline instead of cut out. */
const MOST_PARTS = 4, MOST_HOLES = 8;

/** The logo's outline as distances: n x n, below zero inside, the logo in the middle; all in lengths of its longer side. */
export type Shape = { n: number; field: Float32Array; long: number; w: number; h: number };
export function shapeOf(img: Img): Shape {
  const long = Math.max(img.w, img.h), n = Math.ceil(long * 1.9), mask = new Uint8Array(n * n), ox = (n - img.w) >> 1, oy = (n - img.h) >> 1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.rgba[(y * img.w + x) * 4 + 3] >= 128) mask[(y + oy) * n + x + ox] = 1;
  // A hair of blur melts the pixel steps; the outline moves by less than a tenth of a millimeter. It may not melt a hairline away.
  const raw = outlined(mask, n).map((d) => d / long), field = blur(raw, n, n, 1);
  for (let i = 0; i < n * n; i++) field[i] = Math.min(field[i], raw[i] + 0.4 / long);
  return { n, field, long, w: img.w / long, h: img.h / long };
}

/** The card at a quarter of the detail, in a fraction of the time: to look at while the real one is worked out, never to cut. */
export function draftOf(img: Img, count: number): PopUp | null {
  const k = Math.max(1, Math.max(img.w, img.h) / 160), w = Math.max(1, Math.round(img.w / k)), h = Math.max(1, Math.round(img.h / k)), rgba = new Uint8ClampedArray(w * h * 4), at = (v: number, n: number) => Math.min(n - 1, Math.floor((v + 0.5) * k));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgba[(y * w + x) * 4 + 3] = img.rgba[(at(y, img.h) * img.w + at(x, img.w)) * 4 + 3];
  const shape = shapeOf({ w, h, rgba });
  return popUp(frontOf(shape, 1), count) ?? popUp(frontOf(shape, 1, true), count);
}

export type Strap = { layer: number; x0: number; x1: number; /** The height it folds at. */ at: number; from: number; to: number };
export type Fold = { x0: number; x1: number; v: number; kind: "valley" | "mountain" };
export type PopUp = {
  /** Cells per mm. A page is w x h cells, row 0 at the middle fold. */
  p: number; w: number; h: number;
  /** Front to back: each layer's depth, and its paper as distances on its own page (below zero inside). */
  layers: { depth: number; paper: Float32Array }[];
  floor: Float32Array; back: Float32Array;
  straps: Strap[]; folds: Fold[];
  /** Where the logo lies on layer 1: its middle, its lower edge and its size. */
  logo: { x: number; y: number; w: number; h: number; plate: boolean };
  bridges: number; bolder: boolean;
  /** Paper that comes off, in square mm: closed counters whose paper nothing holds. */
  loose: number;
};

const box = (x: number, y: number, x0: number, x1: number, y0: number, y1: number) => Math.max(x0 - x, x - x1, y0 - y, y - y1);

/** The logo as a piece of paper that stands on the floor in one piece: distances on a page, the same whatever the number of layers. */
export type Front = { p: number; w: number; h: number; mark: Float32Array; logo: PopUp["logo"]; bridges: number; /** Thin lines were drawn bolder. */ bolder: boolean };
/** Null when there is no logo to stand. `solid`: on a plate whatever its parts, for a logo that has nothing to hang on a strap. */
export function frontOf(logo: Shape, p = 4, solid = false): Front | null {
  const loud = regions((i) => logo.field[i] <= 0, logo.n, logo.n).area.filter((a) => a > 1e-4 * logo.long ** 2).length;
  if (!loud) return null;
  const holes = regions((i) => logo.field[i] > 0, logo.n, logo.n), plate = solid || loud > MOST_PARTS || holes.area.filter((a, i) => !holes.edge[i] && a > 1e-4 * logo.long ** 2).length > MOST_HOLES, shape = plate ? plateOf(logo) : logo;
  const w = PAGE.w * p, h = PAGE.h * p, size = Math.min(ROOM.w / shape.w, ROOM.h / shape.h);
  const X = (i: number) => (i + 0.5) / p - PAGE.w / 2, S = (j: number) => (j + 0.5) / p, spare = Math.round(SINK * p), deep = new Float32Array(w * (h + spare));
  for (let j = 0; j < h + spare; j++) for (let i = 0; i < w; i++) {
    const u0 = (X(i) / size) * shape.long + shape.n / 2 - 0.5, v0 = (shape.h / 2 - (S(j) - spare / p) / size) * shape.long + shape.n / 2 - 0.5, u = Math.min(shape.n - 1.001, Math.max(0, u0)), v = Math.min(shape.n - 1.001, Math.max(0, v0)), a = u | 0, b = v | 0, fx = u - a, fy = v - b, k = b * shape.n + a, f = shape.field;
    deep[j * w + i] = ((f[k] * (1 - fx) + f[k + 1] * fx) * (1 - fy) + (f[k + shape.n] * (1 - fx) + f[k + shape.n + 1] * fx) * fy + Math.hypot(u0 - u, v0 - v) / shape.long) * size;
  }
  const bolder = bolden(close(deep, w, h + spare, p), w, h + spare, p);
  // It has to stand on a fold wide enough to hold it: sink it a little, or give it a foot.
  let sunk = 0;
  const foot = () => { let n = 0; for (let i = 0; i < w; i++) if (deep[(spare + sunk) * w + i] < 0) n++; return n / p; }, wide = Math.max(14, shape.w * size * 0.2);
  while (sunk < spare && foot() < wide) sunk++;
  const low = sunk / p, mark = new Float32Array(w * h).fill(99); mark.set(deep.subarray((spare + sunk) * w).subarray(0, w * h));
  if (foot() < wide) {
    let at = 0, least = Infinity;
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (mark[j * w + i] < 0) { if (j < least - 0.5 || (j === least && Math.abs(X(i)) < Math.abs(X(at)))) { least = j; at = i; } break; }
    const top = least / p + 4, x = X(at);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) mark[j * w + i] = Math.min(mark[j * w + i], box(X(i), S(j), x - wide / 2, x + wide / 2, -9, top));
    // The foot may leave a sliver of a gap beside it; the logo's own gaps have been seen to.
    const shut = close(mark.slice(), w, h, p);
    for (let j = 0; S(j) < top + GAP; j++) for (let i = 0; i < w; i++) if (Math.abs(X(i) - x) < wide / 2 + GAP) mark[j * w + i] = shut[j * w + i];
  }
  // Loose parts get bridges, with the floor as the paper that holds.
  const rows = h + 2, cut = new Uint8Array(w * rows);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) cut[(j + 2) * w + i] = mark[j * w + i] > 0 ? 1 : 0;
  const held = makeStencil(cut, w, rows, STRIP * p, 3 * p * p);
  const by: number[] = [];
  for (const { a, b } of held.bridges) {
    const ax = X(a.x), ay = S(a.y - 2), dx = X(b.x) - ax, dy = S(b.y - 2) - ay, l = dx * dx + dy * dy || 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const ex = X(i) - ax, ey = S(j) - ay, u = Math.min(1, Math.max(0, (ex * dx + ey * dy) / l)), d = Math.hypot(ex - dx * u, ey - dy * u) - STRIP / 2; if (d < GAP) by.push(j * w + i); if (d < mark[j * w + i]) mark[j * w + i] = d; }
  }
  // A bridge close to another edge leaves a slit too thin to cut out: fill it.
  if (by.length) { const shut = close(mark.slice(), w, h, p); for (const i of by) mark[i] = Math.min(mark[i], shut[i]); }
  // It stands on its broad feet: a tip that only just touches the floor would be a fold too short to make.
  const feet: [number, number][] = [];
  for (let i = 0, from = -1; i <= w; i++) { const on = i < w && mark[i] < 0; if (on && from < 0) from = i; if (!on && from >= 0) { feet.push([from, i]); from = -1; } }
  if (feet.some(([a, b]) => b - a >= 6 * p)) for (const [a, b] of feet) if (b - a < 4 * p) for (let i = Math.max(0, a - p); i < Math.min(w, b + p); i++) for (let j = 0; S(j) < 1.5; j++) mark[j * w + i] = Math.max(mark[j * w + i], 1.5 - S(j));
  return { p, w, h, mark, bridges: held.bridges.length, bolder, logo: { x: 0, y: -low + ((shape.h - logo.h) / 2) * size, w: logo.w * size, h: logo.h * size, plate } };
}

/** The card in `count` layers. Null when nothing of the logo can hang on a strap. */
export function popUp(front: Front | null, count: number): PopUp | null {
  if (!front) return null;
  const { p, w, h, mark } = front, step = Math.round((DEPTH / count) * p) / p, grow = GROW / (count - 1), X = (i: number) => (i + 0.5) / p - PAGE.w / 2, S = (j: number) => (j + 0.5) / p;
  // The sheet, 2h rows: row r is v = (r + 0.5) / p - PAGE.h.
  const H = 2 * h, taken = new Float32Array(w * H).fill(9), off = new Float32Array(w * H).fill(9), straps: Strap[] = [], folds: Fold[] = [], layers: PopUp["layers"] = [], kept: Float32Array[] = [];
  let loose = 0, shapeK = mark;
  for (let k = 0; k < count; k++) {
    const depth = step * (count - k), shift = h - Math.round(depth * p), behind = depth - step;
    if (k) {
      // The next outline: larger, and filled down to the floor so that it stands as an arch round the one in front.
      const out = grow * k; shapeK = mark.map((d) => d - out);
      for (let j = h - 2; j >= 0; j--) for (let i = 0; i < w; i++) shapeK[j * w + i] = Math.min(shapeK[j * w + i], shapeK[(j + 1) * w + i]);
    }
    const own = strapsFor(shapeK, w, h, p, k).map(([x0, x1, at]) => ({ layer: k, x0, x1, at, from: depth, to: behind }));
    if (!own.length) return null;
    const paper = new Float32Array(w * H).fill(9);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const r = j + shift; if (r >= H) continue;
      let d = Math.max(shapeK[j * w + i], -S(j), -taken[r * w + i]);
      for (const s of own) if (X(i) > s.x0 && X(i) < s.x1) d = Math.max(d, S(j) - s.at);
      paper[r * w + i] = d;
    }
    // Only paper that hangs on both folds stays: on the floor by its foot and on a strap by its top.
    const { label, area } = regions((i) => paper[i] < 0, w, H), feet = new Int32Array(area.length), tops = new Int32Array(area.length), rowFoot = shift;
    for (let i = 0; i < w; i++) { const l = label[rowFoot * w + i]; if (l >= 0) feet[l]++; }
    for (const s of own) { const r = Math.floor((s.at - depth + PAGE.h) * p - 0.75); for (let i = 0; i < w; i++) if (X(i) > s.x0 && X(i) < s.x1) { const l = label[r * w + i]; if (l >= 0) tops[l]++; } }
    if (!area.some((_, l) => feet[l] >= 6 * p && tops[l] >= 4 * p)) return null;
    for (let i = 0; i < w * H; i++) {
      const l = label[i];
      if (l < 0) continue;
      if (feet[l] >= 3 * p && tops[l]) continue;
      off[i] = paper[i]; if (i >= w * h) loose++;
      paper[i] = -paper[i];
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const r = j + shift; if (r < H) taken[r * w + i] = Math.min(taken[r * w + i], Math.max(shapeK[j * w + i], -S(j))); }
    for (const s of own) for (let r = 0; r < H; r++) { const v = (r + 0.5) / p - PAGE.h; if (v < s.at - s.from - 9 || v > s.at - s.to + 9) continue; for (let i = 0; i < w; i++) taken[r * w + i] = Math.min(taken[r * w + i], box(X(i), v, s.x0, s.x1, s.at - s.from, s.at - s.to)); }
    // The folds: the foot wherever this paper meets the floor, then the straps' two ends.
    for (let i = 0, from = -1; i <= w; i++) { const on = i < w && paper[rowFoot * w + i] < 0; if (on && from < 0) from = i; if (!on && from >= 0) { folds.push({ x0: from / p - PAGE.w / 2, x1: i / p - PAGE.w / 2, v: -depth, kind: "valley" }); from = -1; } }
    for (const s of own) folds.push({ x0: s.x0, x1: s.x1, v: s.at - s.from, kind: "mountain" }, { x0: s.x0, x1: s.x1, v: s.at - s.to, kind: "valley" });
    straps.push(...own); kept.push(paper);
    const page = new Float32Array(w * h).fill(9); for (let j = 0; j < h && j + shift < H; j++) page.set(paper.subarray((j + shift) * w, (j + shift + 1) * w), j * w);
    settle(page, w, h, p); layers.push({ depth, paper: page });
  }
  // What no layer took is the floor below the middle fold and the back above it.
  const used = new Float32Array(w * H).fill(9);
  for (const l of kept) for (let i = 0; i < w * H; i++) if (l[i] < used[i]) used[i] = l[i];
  for (const s of straps) for (let r = 0; r < H; r++) { const v = (r + 0.5) / p - PAGE.h; for (let i = 0; i < w; i++) { const d = box(X(i), v, s.x0, s.x1, s.at - s.from, s.at - s.to); if (d < used[r * w + i]) used[r * w + i] = d; } }
  const floor = new Float32Array(w * h), back = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { floor[j * w + i] = -used[(h - 1 - j) * w + i]; back[j * w + i] = Math.max(-used[(h + j) * w + i], -off[(h + j) * w + i]); }
  loose += drop(floor, w, h) + drop(back, w, h); settle(floor, w, h, p); settle(back, w, h, p);
  for (let i = 0, from = -1; i <= w; i++) { const on = i < w && floor[i] < 0 && back[i] < 0; if (on && from < 0) from = i; if (!on && from >= 0) { folds.push({ x0: from / p - PAGE.w / 2, x1: i / p - PAGE.w / 2, v: 0, kind: "valley" }); from = -1; } }
  return { p, w, h, layers, floor, back, straps, folds, logo: front.logo, bridges: front.bridges, bolder: front.bolder, loose: loose / (p * p) };
}

/** The pieces the cells `on` says yes to make, joined side by side: each cell's piece (-1 for none), and each piece's size and whether it touches the rim. */
function regions(on: (i: number) => boolean, w: number, h: number): { label: Int32Array; area: number[]; edge: boolean[] } {
  const label = new Int32Array(w * h).fill(-1), stack = new Int32Array(w * h), area: number[] = [], edge: boolean[] = [];
  for (let i = 0; i < w * h; i++) if (on(i)) label[i] = -2;
  for (let s = 0; s < w * h; s++) {
    if (label[s] !== -2) continue;
    const id = area.length; let top = 0, n = 0, rim = false;
    label[s] = id; stack[top++] = s;
    while (top) {
      const i = stack[--top], x = i % w; n++;
      if (x === 0 || x === w - 1 || i < w || i >= w * (h - 1)) rim = true;
      if (x > 0 && label[i - 1] === -2) { label[i - 1] = id; stack[top++] = i - 1; }
      if (x < w - 1 && label[i + 1] === -2) { label[i + 1] = id; stack[top++] = i + 1; }
      if (i >= w && label[i - w] === -2) { label[i - w] = id; stack[top++] = i - w; }
      if (i < w * (h - 1) && label[i + w] === -2) { label[i + w] = id; stack[top++] = i + w; }
    }
    area.push(n); edge.push(rim);
  }
  return { label, area, edge };
}
/** How far every cell is from the nearest one `on` says yes to, in cells. The balloon's distances do the same; this is quicker, and a card needs nine of them. */
function reach(on: (i: number) => boolean, w: number, h: number): Float32Array {
  const d = new Float32Array(w * h), f = new Float64Array(w), v = new Int32Array(w), z = new Float64Array(w + 1);
  // Up and down each column, then the lowest of the parabolas along each row (Felzenszwalb and Huttenlocher).
  for (let i = 0; i < w * h; i++) d[i] = on(i) ? 0 : i < w ? 1e5 : d[i - w] + 1;
  for (let i = w * (h - 1) - 1; i >= 0; i--) if (d[i + w] + 1 < d[i]) d[i] = d[i + w] + 1;
  for (let y = 0; y < h; y++) {
    const at = y * w; let k = 0;
    for (let i = 0; i < w; i++) f[i] = d[at + i] * d[at + i];
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < w; q++) {
      let s = 0;
      do { const o = v[k]; s = (f[q] + q * q - f[o] - o * o) / (2 * q - 2 * o); } while (s <= z[k] && --k >= 0);
      v[++k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < w; q++) { while (z[k + 1] < q) k++; const o = q - v[k]; d[at + q] = Math.sqrt(o * o + f[v[k]]); }
  }
  return d;
}
/** Distances to the outline of `mask` (n x n, 1 inside), in cells: below zero inside. */
function outlined(mask: Uint8Array, n: number): Float32Array {
  const out = reach((i) => mask[i] > 0, n, n), into = reach((i) => !mask[i], n, n);
  for (let i = 0; i < n * n; i++) out[i] = mask[i] ? 0.5 - into[i] : out[i] - 0.5;
  return out;
}
/** How far every cell of a page is from the nearest cell `on` says yes to, in mm. */
function farFrom(on: (i: number) => boolean, w: number, h: number, p: number): (i: number) => number {
  const d = reach(on, w, h); return (i) => d[i] / p;
}
/** Closes gaps narrower than GAP, only where they are too narrow. */
function close(d: Float32Array, w: number, h: number, p: number): Float32Array {
  const g = GAP / 2, open = farFrom((i) => d[i] >= g, w, h, p);
  for (let i = 0; i < w * h; i++) if (Math.abs(d[i]) < g) d[i] = Math.min(d[i], g - open(i) + 0.2);
  return d;
}
/** Draws lines thinner than STRIP that wide, only where they are too thin. Says whether any was. */
function bolden(d: Float32Array, w: number, h: number, p: number): boolean {
  const r = STRIP / 2;
  // The middle of every line too thin to hold a round of STRIP; a corner's own tip is close to one and stays sharp.
  const thick = farFrom((i) => d[i] <= 0.1 - r, w, h, p), spine = (i: number) => d[i] < -0.01 && thick(i) > 2 * r && [1, w, w + 1, w - 1].some((s) => d[i] <= d[i + s] && d[i] <= d[i - s]);
  let grew = 0;
  const on = new Uint8Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (spine(y * w + x)) { on[y * w + x] = 1; grew++; }
  if (!grew) return false;
  const near = farFrom((i) => on[i] > 0, w, h, p);
  for (let i = 0; i < w * h; i++) d[i] = Math.min(d[i], near(i) - r);
  return grew > 6 * p;
}
/** One solid piece round a logo of many parts: grown until they join, holes filled, then taken back in to an even border. */
function plateOf(s: Shape): Shape {
  const far = 0.2, border = 0.07, { label, edge } = regions((i) => s.field[i] >= far, s.n, s.n), mask = Uint8Array.from(label, (l) => (l < 0 || !edge[l] ? 1 : 0));
  return { ...s, field: blur(outlined(mask, s.n).map((d) => d / s.long + far - border), s.n, s.n, 1), w: s.w + 2 * border, h: s.h + 2 * border };
}
/** Where paper was taken away the distances still dip to nothing along its old outline: a cell with no paper near it says so. */
function settle(d: Float32Array, w: number, h: number, p: number): void {
  const from = d.slice();
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i; if (from[k] < 0 || from[k] >= 2 / p) continue;
    let near = false;
    for (let b = Math.max(0, j - 2); b <= Math.min(h - 1, j + 2) && !near; b++) for (let a = Math.max(0, i - 2); a <= Math.min(w - 1, i + 2); a++) if (from[b * w + a] < 0) { near = true; break; }
    if (!near) d[k] = 2 / p;
  }
}
/** Takes away paper that does not reach the page's far edge; says how many cells that was. */
function drop(d: Float32Array, w: number, h: number): number {
  const { label } = regions((i) => d[i] < 0, w, h), holds = new Set(label.subarray((h - 1) * w));
  let n = 0;
  for (let i = 0; i < d.length; i++) if (label[i] >= 0 && !holds.has(label[i])) { d[i] = -d[i]; n++; }
  return n;
}

/** Where a layer hangs: high, wide and on a level stretch of its top edge, because a strap can only fold straight. One strap, or two far apart. */
function strapsFor(d: Float32Array, w: number, h: number, p: number, k: number): [number, number, number][] {
  const top = new Float32Array(w).fill(-1);
  for (let i = 0; i < w; i++) for (let j = h - 2; j >= 0; j--) if (d[j * w + i] < 0) { const a = d[j * w + i], b = d[(j + 1) * w + i]; top[i] = (j + 0.5 + (b > a ? Math.min(1, -a / (b - a)) : 0)) / p; break; }
  const found: { x: number; w: number; at: number; score: number }[] = [];
  for (const mm of k ? [22, 18, 14, 10] : [22, 18, 14, 10, 7]) {
    const n = Math.round(mm * p);
    for (let i = p; i + n < w - p; i++) {
      let lo = Infinity, hi = 0;
      for (let q = i; q < i + n; q += 2) { lo = Math.min(lo, top[q]); hi = Math.max(hi, top[q]); }
      if (lo < 12) continue;
      const x = (i + n / 2) / p - PAGE.w / 2;
      found.push({ x, w: mm, at: Math.round((lo - 0.25) * p) / p, score: lo - 2 * (hi - lo) + 0.35 * mm - 0.02 * Math.abs(x) });
    }
  }
  if (!found.length) return [];
  const best = found.reduce((a, b) => (b.score > a.score ? b : a)), out = [best];
  const far = found.filter((f) => Math.abs(f.x - best.x) > 34 + k * 4 && f.score > best.score - 9);
  if (far.length) out.push(far.reduce((a, b) => (b.score > a.score ? b : a)));
  return out.map((f) => [f.x - f.w / 2, f.x + f.w / 2, f.at]);
}

/** Where a point of a page is in the card opened by `deg` (0 shut, 90 open, 180 the flat sheet): height s on the page `depth` in front of the back. */
export function place(depth: number, s: number, deg: number): [y: number, z: number] {
  const a = (deg * Math.PI) / 180;
  return [s * Math.sin(a), depth + s * Math.cos(a)];
}
/** The parts of the sheet: v up from the middle fold, for a height s on the page `depth` in front of the back. */
export const onSheet = (depth: number, s: number) => s - depth;

/** Every line to cut, as open or closed runs of [x, v]; shared edges once, folds left out. */
export function cutLines(c: PopUp): Pt[][] {
  const lines: Pt[][] = [], { p, w, h } = c;
  const near = (list: Float32Array, depth: number, x: number, v: number) => { const i = Math.min(w - 1, Math.max(0, Math.round((x + PAGE.w / 2) * p - 0.5))), j = Math.round((v + depth) * p - 0.5); return j >= -1 && j < h && list[Math.max(0, j) * w + i] < 0.3; };
  const onFold = (x: number, v: number) => c.folds.some((f) => Math.abs(v - f.v) < 0.3 && x > f.x0 - 0.05 && x < f.x1 + 0.05);
  const run = (loop: Pt[], keep: (x: number, v: number) => boolean) => {
    const on = loop.map(([x, v]) => keep(x, v)), start = on.indexOf(false);
    if (start < 0) { lines.push(thin([...loop, loop[0]])); return; }
    let cur: Pt[] = [];
    for (let k = 1; k <= loop.length; k++) { const i = (start + k) % loop.length; if (on[i]) cur.push(loop[i]); else { if (cur.length > 2) lines.push(thin(cur)); cur = []; } }
  };
  const loops = (d: Float32Array, depth: number) => trace(d.map((v) => -v), w, h, 1e-4).map((l) => l.map(([x, y]): Pt => [(x + 0.5) / p - PAGE.w / 2, (y + 0.5) / p - depth]));
  c.layers.forEach((l, k) => {
    for (const loop of loops(l.paper, l.depth)) run(loop, (x, v) => !onFold(x, v) && v > -l.depth + 0.3 && !c.layers.slice(0, k).some((m) => near(m.paper, m.depth, x, v)) && !c.straps.some((s) => box(x, v, s.x0, s.x1, s.at - s.from, s.at - s.to) < 0.3));
    for (const s of c.straps) if (s.layer === k) for (const x of [s.x0, s.x1]) lines.push([[x, s.at - s.from], [x, s.at - s.to]]);
  });
  return lines;
}
/** Douglas and Peucker: the points a line can do without go. */
export function thin(l: Pt[], tol = 0.05): Pt[] {
  if (l.length < 3) return l;
  const [a, b] = [l[0], l[l.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  let far = 0, at = 0;
  for (let i = 1; i < l.length - 1; i++) { const ex = l[i][0] - a[0], ey = l[i][1] - a[1], d = len < 1e-6 ? Math.hypot(ex, ey) : Math.abs(ex * dy - ey * dx) / len; if (d > far) { far = d; at = i; } }
  return far <= tol ? [a, b] : [...thin(l.slice(0, at + 1), tol).slice(0, -1), ...thin(l.slice(at), tol)];
}

/** What a finished card must hold to: pieces that hang on one fold only or on none, and how far past the shut card's edge paper reaches (below zero: inside). */
export function checkCard(c: PopUp): { hanging: number; past: number } {
  let hanging = 0, past = -Infinity;
  c.layers.forEach((l, k) => {
    const { label, area } = regions((i) => l.paper[i] < 0, c.w, c.h), feet = new Set<number>(), tops = new Set<number>();
    for (let i = 0; i < c.w; i++) feet.add(label[i]);
    for (const s of c.straps) if (s.layer === k) for (let i = Math.ceil((s.x0 + PAGE.w / 2) * c.p); i < (s.x1 + PAGE.w / 2) * c.p - 1; i++) tops.add(label[Math.floor(s.at * c.p - 0.75) * c.w + i]);
    hanging += area.filter((_, id) => !feet.has(id) || !tops.has(id)).length;
    l.paper.forEach((d, i) => { if (d < 0) past = Math.max(past, Math.floor(i / c.w) / c.p + l.depth - PAGE.h, Math.abs(((i % c.w) + 0.5) / c.p - PAGE.w / 2) - PAGE.w / 2); });
  });
  for (const page of [c.floor, c.back]) { const { label, area } = regions((i) => page[i] < 0, c.w, c.h), far = new Set(label.subarray((c.h - 1) * c.w)); hanging += area.filter((_, id) => !far.has(id)).length; }
  return { hanging, past };
}

/** Dashes in mm, told apart in black and white on the shortest strap: two long dashes for a valley, three short ones with dots between for a mountain. */
const DASH: Record<Fold["kind"], readonly number[]> = { valley: [3, 1.6], mountain: [1.5, 0.7, 0.5, 0.7] };
/** The dashes stretched a little so that the line starts and ends in a full one. */
export function dashOf(kind: Fold["kind"], length: number): number[] {
  const d = DASH[kind], turn = d.reduce((a, b) => a + b, 0), n = Math.max(1, Math.round((length - d[0]) / turn)), k = length / (n * turn + d[0]);
  return d.map((v) => v * k);
}

export const PAPERS_LOOK = ["cream", "white", "tint"] as const;
export type PaperLook = (typeof PAPERS_LOOK)[number];
export type Setup = { layers: (typeof LAYERS)[number]; paper: PaperLook };
export const START: Setup = { layers: 4, paper: "cream" };
/** The share link: a ready-made kit by its id, or the whole kit packed after the #. */
export function popupLink(origin: string, s: Setup, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams({ layers: String(s.layers), paper: s.paper });
  if ("packed" in kit) return `${origin}/popup?${q}#${kit.packed}`;
  q.set("kit", kit.id);
  return `${origin}/popup?${q}`;
}
export function readPopupLink(search: string, hash: string): Setup & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), layers = Number(q.get("layers")) as Setup["layers"], paper = q.get("paper") as PaperLook, packed = hash.replace(/^#/, "");
  return { layers: LAYERS.includes(layers) ? layers : START.layers, paper: PAPERS_LOOK.includes(paper) ? paper : START.paper, kit: q.get("kit") || null, packed: packed.length > 1 ? packed : null };
}

/** The colors of a card: one per layer from the front, the sheet, the card behind and what it stands on. */
export type Dress = { inks: string[]; sheet: string; behind: string; world: string };
const apart = (a: string, b: string) => { const p = hexToRgb(a), q = hexToRgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const vivid = (c: string) => { const p = hexToRgb(c); return Math.max(...p) - Math.min(...p); }, light = (c: string) => luminance(hexToRgb(c)), mix = (a: string, b: string, k: number) => rgbToHex(blend(hexToRgb(b), hexToRgb(a), k));
/** `logo`: the colors of the logo, the one it has most of first. */
export function dressOf(kit: string[], logo: string[], plate: boolean, layers: number, paper: PaperLook): Dress {
  const main = logo[0] ?? "#17111C", rest = (on: string[]) => kit.filter((c, i) => vivid(c) > 45 && kit.indexOf(c) === i && on.every((o) => apart(c, o) > 70));
  // A plate has to let every color of the logo stand out.
  const stand = (c: string) => Math.min(...logo.map((l) => contrast(c, l))), front = plate ? ["#17111C", "#FFFFFF", ...kit].reduce((a, b) => (stand(b) > stand(a) * 1.15 ? b : a)) : main;
  const more = plate ? [...logo, ...kit].filter((c, i, all) => vivid(c) > 60 && all.findIndex((o) => apart(o, c) < 40) === i && apart(c, front) > 70) : rest([front]);
  const up = light(front) < 0.42, inks = [front];
  // Two or more colors of the brand: they stand behind each other from dark to light, or light to dark. Else shades of the front.
  if (more.length > 1 || (plate && more.length)) inks.push(...more.sort((a, b) => (up ? 1 : -1) * (light(a) - light(b))).slice(0, layers - 1));
  const last = inks[inks.length - 1], left = layers - inks.length;
  // A light front goes toward the brand's nearest deeper color, so its shades stay clean.
  const hue = (c: string) => hsl(hexToRgb(c))[0], turn = (a: string, b: string) => { const d = Math.abs(hue(a) - hue(b)) % 360; return Math.min(d, 360 - d); }, deep = light(last) < 0.5 ? null : kit.filter((c) => vivid(c) > 45 && light(c) < light(last) - 0.12 && turn(c, last) < 110)[0], [to, far] = deep ? [deep, 1] : light(last) < 0.62 ? ["#FFFFFF", 0.8] : [mix(last, "#1B1420", 0.5), 1] as const;
  for (let k = 1; k <= left; k++) inks.push(mix(last, to as string, (far as number) * (k / left)));
  const sheet = paper === "white" ? "#FFFFFF" : paper === "cream" ? "#FFF3E0" : mix(more[0] ?? main, "#FFFFFF", 0.82);
  const dark = [...kit].sort((a, b) => light(a) - light(b))[0], world = [...more, ...kit.filter((c) => vivid(c) > 60)].filter((c) => contrast(c, sheet) > 1.35 && apart(c, inks[inks.length - 1]) > 60).sort((a, b) => apart(b, inks[0]) - apart(a, inks[0]))[0] ?? (dark && light(dark) < 0.1 ? mix(dark, main, 0.2) : mix(main, light(main) > 0.4 ? "#1B1420" : "#FFFFFF", 0.45));
  const behind = dark && light(dark) < 0.12 && inks.every((c) => apart(c, dark) > 60) ? dark : mix([...more, ...kit.filter((c) => vivid(c) > 60)].sort((a, b) => apart(b, world) - apart(a, world))[0] ?? main, "#160B22", 0.5);
  return { inks, sheet, behind, world };
}
