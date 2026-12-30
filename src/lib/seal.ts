import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { blend, hexToRgb, hsl, isHex, rgbToHex, type RGB } from "./color.ts";
import { cleanWords, decodeGame, from64, to64, type Shared } from "./game/link.ts";
import type { Mark } from "./logo-mark.ts";

/**
 * A wax seal as numbers: how high the wax stands over the paper at every point, before, while and after the stamp comes
 * down, and how the finished disc breaks. Lengths are in disc radii, x to the right and y up. Pure, no browser.
 */
/** The height field covers this far to every side of the middle. */
export const SPAN = 1.3;
/** The stamp's radius, and how long the logo's longer side may be on it. */
export const PLATE = 0.77;
const FLOOR = 0.15, GROOVE = 0.082, POUR = 0.262, SPREAD = 0.9;
export type Point = [number, number];
/** `h` is n × n, row 0 at the bottom. `size`: how much of its full width the wax has run to. */
export type Wax = { n: number; h: Float32Array; size: number };

const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const hash = (a: number, b: number) => { let v = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); v = Math.imul(v ^ (v >>> 15), 0x2c1b3c6d); v ^= v >>> 13; return (v >>> 0) / 4294967296; };
function noise(x: number, y: number, seed: number) {
  const a = Math.floor(x), b = Math.floor(y), u = smooth(x - a), v = smooth(y - b), at = (i: number, j: number) => hash(a + i + 991 * (b + j), seed);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}
export const seedOf = (words: string) => { let s = 2166136261; for (const c of words) s = Math.imul(s ^ c.codePointAt(0)!, 16777619); return s >>> 0; };

/** How far the wax ran in each direction: slow waves, and two places where it ran a little further. */
export function rimAt(angle: number, seed: number): number {
  // Asked for at every grid point, so one turn is worked out once and read off.
  if (rims.seed !== seed) { rims.seed = seed; rims.at = Float64Array.from({ length: RIM + 2 }, (_, i) => rimOf((i / RIM) * Math.PI * 2, seed)); }
  const u = angle / (Math.PI * 2), k = (u - Math.floor(u)) * RIM, i = Math.floor(k);
  return rims.at[i] + (rims.at[i + 1] - rims.at[i]) * (k - i);
}
const RIM = 4096, rims = { seed: NaN, at: new Float64Array(0) };
function rimOf(angle: number, seed: number): number {
  let r = 1;
  [[2, 0.034], [3, 0.014], [4, 0.009], [7, 0.005]].forEach(([k, a], i) => { r += a * Math.sin(k * angle + hash(i, seed) * Math.PI * 2); });
  for (let i = 0; i < 2; i++) { const d = angle - (hash(10 + i, seed) + i) * Math.PI, turn = Math.atan2(Math.sin(d), Math.cos(d)); r += (0.05 + 0.04 * hash(20 + i, seed)) * Math.exp(-((turn / 0.3) ** 2)); }
  return r;
}

/** Distance to the logo's outline on the stamp, below zero inside. Between two of the logo's colors runs an outline as well. */
export type Stamp = (x: number, y: number) => number;
/** How long the logo's longer side is: as large as fits on the round stamp. */
function sizeOn({ n, field }: Mark) {
  let far = 0;
  for (let i = 0; i < n * n; i++) if (field[i] < 0) far = Math.max(far, Math.hypot(((i % n) + 0.5) / n - 0.5, (Math.floor(i / n) + 0.5) / n - 0.5) / 0.8);
  return Math.min(1.3, (PLATE - 0.09) / far);
}
export function stampOf(m: Mark): Stamp {
  const { n } = m, size = sizeOn(m), many = m.colors.length > 1, line = 0.02 / size;
  let field = m.field.slice();
  if (many) {
    // A thin wall of wax is left standing where two colors meet, so a sign inside a plate can still be read.
    const { label } = m, far = new Float32Array(n * n).fill(99), last = n * n - n - 2;
    for (let i = 0; i < n * n - n; i++) for (const j of [i + 1, i + n]) if (label[i] >= 0 && label[j] >= 0 && label[i] !== label[j]) far[i] = far[j] = 0.5;
    // Out from those seams, there and back.
    for (let i = n + 1; i < last; i++) far[i] = Math.min(far[i], far[i - 1] + 1, far[i - n] + 1, far[i - n - 1] + 1.4142, far[i - n + 1] + 1.4142);
    for (let i = last; i > n; i--) { far[i] = Math.min(far[i], far[i + 1] + 1, far[i + n] + 1, far[i + n + 1] + 1.4142, far[i + n - 1] + 1.4142); field[i] = Math.max(field[i], line - far[i] / (n * 0.8)); }
  }
  // The field comes from whole pixels; wax does not show their steps.
  for (let pass = 0; pass < 3; pass++) for (const s of [1, n]) { const from = field; field = from.map((v, i) => (i < 3 * s || i >= n * n - 3 * s ? v : (from[i - 3 * s] + from[i - 2 * s] + from[i - s] + v + from[i + s] + from[i + 2 * s] + from[i + 3 * s]) / 7)); }
  return (x, y) => {
    const u = ((x / size) * 0.8 + 0.5) * n - 0.5, v = ((-y / size) * 0.8 + 0.5) * n - 0.5, a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b;
    if (a < 0 || b < 0 || a >= n - 1 || b >= n - 1) return 1;
    const i = b * n + a;
    return ((field[i] * (1 - p) + field[i + 1] * p) * (1 - q) + (field[i + n] * (1 - p) + field[i + n + 1] * p) * q) * size;
  };
}

/** How well the logo's lines stay apart in the wax, 0 to 1: the narrow gaps between them against the lines. Lettering finer than the wax can hold runs together. */
export function readable(m: Mark, stamp: Stamp): number {
  const { n, field } = m, size = sizeOn(m), sum = [0, 0], many = [0, 0], narrow = 0.03 / size;
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    // The middles of the lines, and of the gaps that are narrow.
    const i = y * n + x, f = field[i], side = f < 0 ? 0 : 1, d = Math.abs(f);
    if ((side && f > narrow) || ![1, -1, n, -n].every((s) => Math.abs(field[i + s]) <= d + 1e-9)) continue;
    many[side]++; sum[side] += smooth((0.02 - stamp((((x + 0.5) / n - 0.5) / 0.8) * size, ((0.5 - (y + 0.5) / n) / 0.8) * size)) / 0.054);
  }
  if (!many[0]) return 0;
  return clamp(1 - (Math.min(1, many[1] / many[0]) * (many[1] ? sum[1] / many[1] : 0)) / (sum[0] / many[0]));
}

// ---- colors -----------------------------------------------------------------------------------------------------

/** What a brand's colors dress: `inside` is the lining and the desk. */
export type Look = { wax: string; paper: string; ribbon: string; inside: string };
const apart = (a: string, b: string) => { const p = hexToRgb(a), q = hexToRgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const tint = (hex: string, to: number, k: number) => rgbToHex(blend([to, to, to], hexToRgb(hex), k) as RGB);
/** How strong a color is: 0 for black, white and gray, 1 for a pure one. */
const vivid = (hex: string) => { const [, s, l] = hsl(hexToRgb(hex)); return s * (1 - Math.abs(2 * l - 1)); };
/** The strongest color makes the wax, unless one was picked. The paper is the best of the others, in blocks that stay apart; what a brand does not have is mixed from the wax. */
export const waxOf = (colors: string[]) => [...colors].sort((a, b) => vivid(b) - vivid(a))[0] ?? "#C8102E";
export function lookOf(colors: string[], wax = waxOf(colors)): Look {
  const others = colors.filter((c) => apart(c, wax) > 100).sort((a, b) => vivid(b) + 0.4 * hsl(hexToRgb(b))[2] - vivid(a) - 0.4 * hsl(hexToRgb(a))[2]), light = hsl(hexToRgb(wax))[2], pale = vivid(wax) < 0.12 ? 0.94 : 0.72;
  const paper = others[0] ?? (light > 0.75 ? tint(wax, 0, 0.72) : tint(wax, 255, pale)), ribbon = others.slice(1).find((c) => apart(c, paper) > 100) ?? (light < 0.25 ? tint(wax, 255, 0.4) : tint(wax, 0, 0.45));
  return { wax, paper, ribbon, inside: apart(wax, paper) > 100 ? wax : ribbon };
}

const each = (n: number, at: (x: number, y: number, i: number) => void) => { for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) at(((k + 0.5) / n * 2 - 1) * SPAN, ((j + 0.5) / n * 2 - 1) * SPAN, i); };
export const volume = ({ n, h }: Wax) => { let v = 0; for (const z of h) v += z; return v * ((2 * SPAN) / n) ** 2; };
/** The round edge of a drop, from nothing at the rim to full height. */
const bead = (inside: number) => { const q = clamp(inside / 0.26); return Math.sqrt(1 - (1 - q) ** 2); };

/** Wax still running: `amount` from 0 to 1 of what the seal takes. */
export function pour(seed: number, n: number, amount = 1): Wax {
  const h = new Float32Array(n * n), a = Math.max(1e-4, amount), size = SPREAD * a ** 0.4, top = POUR * a ** 0.2;
  each(n, (x, y, i) => { const r = Math.hypot(x, y), inside = rimAt(Math.atan2(y, x), seed) * size - r; if (inside > 0) h[i] = top * bead(inside * (1.3 - 0.3 * a)) * (1.05 - 0.12 * r * r); });
  return { n, h, size };
}

/** The stamp `down` of the way, 0 to 1. The wax it takes away stands up around it: the volume stays what was poured. */
export function press(stamp: Stamp, seed: number, n: number, down = 1): Wax {
  const h = new Float32Array(n * n), bump = new Float32Array(n * n), spread = SPREAD + (1 - SPREAD) * down, over = POUR * 1.06 * (1 - down), want = volume(pour(seed, n));
  let have = 0, room = 0;
  each(n, (x, y, i) => {
    const r = Math.hypot(x, y), inside = rimAt(Math.atan2(y, x), seed) * spread - r;
    if (inside <= 0) return;
    const wave = (noise(x * 3.2, y * 3.2, seed) - 0.5) * 0.02, free = (POUR * (1 - 0.1 * down) + wave) * bead(inside) * (1.05 - 0.12 * r * r);
    const d = r < PLATE + 0.1 ? stamp(x, y) : 1, groove = smooth((0.02 - d) / 0.054), lip = 0.013 * Math.exp(-(((d - 0.042) / 0.028) ** 2));
    const under = FLOOR + over + lip - GROOVE * groove + 0.012 * r * r, wall = smooth((r - PLATE + 0.028) / 0.07);
    h[i] = Math.min(free, under + (free - under) * wall);
    bump[i] = bead(inside) * wall * (0.35 + Math.exp(-(((r - PLATE - 0.1) / 0.09) ** 2)));
    have += h[i]; room += bump[i];
  });
  const lift = (want / ((2 * SPAN) / n) ** 2 - have) / room;
  for (let i = 0; i < h.length; i++) h[i] = Math.max(0, h[i] + bump[i] * lift);
  return { n, h, size: spread };
}

export const heightAt = ({ n, h }: Wax, x: number, y: number) => { const a = Math.floor((x / SPAN + 1) * n / 2), b = Math.floor((y / SPAN + 1) * n / 2); return a < 0 || b < 0 || a >= n || b >= n ? 0 : h[b * n + a]; };

/** `line` runs x, y, x, y from the press point to the rim. */
export type Piece = { outline: Float32Array; area: number; mid: Point };
export type Break = { at: Point; seed: number; cracks: Float32Array[]; pieces: Piece[] };
/** The search grid, and the outer band that a crack crosses straight. */
const G = 150, BAND = 0.13;

/**
 * The disc breaks from the pressed point. A crack takes the way to the rim that costs it least: short, and through thin
 * wax, which is the logo's grooves. Two to five of them, well apart, cut the disc into as many pieces.
 */
export function snap(wax: Wax, seed: number, press: Point): Break {
  const far = Math.hypot(...press), most = rimAt(Math.atan2(press[1], press[0]), seed) - BAND - 0.05, k = far > most ? most / far : 1, at: Point = [press[0] * k, press[1] * k], own = seedOf(at.map((v) => Math.round(v * 40)).join()) ^ seed;
  const xy = (i: number): Point => [(((i % G) + 0.5) / G * 2 - 1) * SPAN, ((Math.floor(i / G) + 0.5) / G * 2 - 1) * SPAN], cell = (x: number, y: number) => Math.floor((y / SPAN + 1) * G / 2) * G + Math.floor((x / SPAN + 1) * G / 2);
  const price = new Float32Array(G * G), step = (2 * SPAN) / G;
  for (let i = 0; i < G * G; i++) { const [x, y] = xy(i); price[i] = rimAt(Math.atan2(y, x), seed) > Math.hypot(x, y) + BAND ? 0.3 + 26 * Math.max(0.05, heightAt(wax, x, y)) ** 2 + 0.55 * noise(x * 9, y * 9, own) : Infinity; }
  // Every cell's cheapest way back to the press point; together they are a tree, so two cracks never cross.
  const cost = new Float32Array(G * G).fill(Infinity), back = new Int32Array(G * G).fill(-1), start = cell(...at), buckets: number[][] = [[start]], W = step * 0.3;
  cost[start] = 0;
  for (let b = 0; b < buckets.length; b++) for (const i of buckets[b] ?? []) {
    if (Math.floor(cost[i] / W) !== b) continue;
    const c = i % G;
    for (const [dx, dy, len] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]]) {
      const j = i + dy * G + dx;
      if (c + dx < 0 || c + dx >= G || j < 0 || j >= G * G) continue;
      const next = cost[i] + (len * step * (price[i] + price[j])) / 2;
      if (next < cost[j] - 1e-9) { cost[j] = next; back[j] = i; (buckets[Math.floor(next / W)] ??= []).push(j); }
    }
  }
  const ends = Array.from({ length: 96 }, (_, i) => { const angle = (i / 96) * Math.PI * 2, r = rimAt(angle, seed) - BAND - step * 1.5, path: number[] = []; for (let c = cell(r * Math.cos(angle), r * Math.sin(angle)); c >= 0; c = back[c]) path.push(c); return { angle, cost: cost[path[0]], path: path.reverse() }; });
  const many = Math.min(5, Math.max(2, 3 + Math.floor(hash(7, own) * 2.99) - (far > 0.6 ? 1 : 0))), taken: typeof ends = [], used = new Set<number>();
  const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  for (let c = 0; c < many; c++) {
    let best: (typeof ends)[number] | null = null, least = Infinity;
    for (const e of ends) {
      const gap = Math.min(...taken.map((t) => apart(t.angle, e.angle)), Math.PI);
      if (gap < 0.75) continue;
      // Running along a crack that is already there takes nothing off the disc.
      const score = e.cost * (c ? 1 : 2) + 0.05 * e.path.reduce((s, p) => s + (used.has(p) ? 1 : 0), 0) - 0.8 * Math.min(2, gap);
      if (score < least) { least = score; best = e; }
    }
    if (!best) break;
    taken.push(best); best.path.forEach((p) => used.add(p));
  }
  taken.sort((a, b) => a.angle - b.angle);
  // The ways are cut where they part, each part is smoothed on its own and shared by every crack that runs through it.
  const after = new Map<number, Set<number>>(), done = new Map<string, number[]>();
  for (const t of taken) t.path.forEach((p, i) => { if (!after.has(p)) after.set(p, new Set()); if (i + 1 < t.path.length) after.get(p)!.add(t.path[i + 1]); });
  const part = (cells: number[], end?: Point) => {
    const key = `${cells[0]}:${cells.at(-1)}`; if (done.has(key)) return done.get(key)!;
    let line = cells.map(xy); if (cells[0] === start) line[0] = at; if (end) line.push(end);
    for (let s = 0; s < 4; s++) line = line.map((p, i) => (i && i < line.length - 1 ? [(line[i - 1][0] + 2 * p[0] + line[i + 1][0]) / 4, (line[i - 1][1] + 2 * p[1] + line[i + 1][1]) / 4] : p));
    // Brittle wax tears in small steps.
    const out: number[] = [...line[0]];
    for (let i = 1; i < line.length; i++) for (let s = 1; s <= 2; s++) { const x = line[i - 1][0] + (line[i][0] - line[i - 1][0]) * s / 2, y = line[i - 1][1] + (line[i][1] - line[i - 1][1]) * s / 2, still = i === line.length - 1 && s === 2 ? 0 : 0.016; out.push(x + (noise(x * 31, y * 31, own) - 0.5) * still, y + (noise(x * 31 + 50, y * 31, own) - 0.5) * still); }
    done.set(key, out); return out;
  };
  const cracks = taken.map((t) => {
    const out: number[] = [...at]; let from = 0;
    for (let i = 1; i < t.path.length; i++) if (i === t.path.length - 1 || after.get(t.path[i])!.size > 1) { const last = i === t.path.length - 1, r = rimAt(t.angle, seed); out.push(...part(t.path.slice(from, i + 1), last ? [r * Math.cos(t.angle), r * Math.sin(t.angle)] : undefined).slice(2)); from = i; }
    return Float32Array.from(out);
  });
  const pieces = cracks.map((a, i): Piece => {
    const j = (i + 1) % cracks.length, b = cracks[j], outline: number[] = [];
    let same = 0; while (same + 2 < Math.min(a.length, b.length) && a[same + 2] === b[same + 2] && a[same + 3] === b[same + 3]) same += 2;
    outline.push(...a.subarray(same));
    const from = taken[i].angle, to = taken[j].angle + (j <= i ? Math.PI * 2 : 0), n = Math.max(2, Math.ceil((to - from) / 0.015));
    for (let s = 1; s < n; s++) { const g = from + ((to - from) * s) / n, r = rimAt(g, seed); outline.push(r * Math.cos(g), r * Math.sin(g)); }
    for (let s = b.length - 2; s > same; s -= 2) outline.push(b[s], b[s + 1]);
    return { outline: Float32Array.from(outline), ...areaOf(outline) };
  });
  return { at, seed, cracks, pieces };
}

export function areaOf(p: ArrayLike<number>): { area: number; mid: Point } {
  let area = 0, x = 0, y = 0;
  for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, c = p[i] * p[j + 1] - p[j] * p[i + 1]; area += c / 2; x += (p[i] + p[j]) * c; y += (p[i + 1] + p[j + 1]) * c; }
  return { area, mid: [x / (6 * area), y / (6 * area)] };
}

/** Per grid point, how far a crack is (up to a few cells, else 1) and how far along it that is from the press point. */
export function crackMap(b: Break, n: number): { near: Float32Array; along: Float32Array } {
  const near = new Float32Array(n * n).fill(1), along = new Float32Array(n * n), cell = (2 * SPAN) / n, reach = Math.max(0.03, cell * 3);
  for (const c of b.cracks) for (let i = 0, run = 0; i + 3 < c.length; i += 2) {
    const [x, y, u, v] = [c[i], c[i + 1], c[i + 2], c[i + 3]], dx = u - x, dy = v - y, len = Math.hypot(dx, dy); if (!len) continue;
    const lo = (p: number, q: number) => Math.max(0, Math.floor((Math.min(p, q) - reach + SPAN) / cell)), hi = (p: number, q: number) => Math.min(n - 1, Math.ceil((Math.max(p, q) + reach + SPAN) / cell));
    for (let r = lo(y, v); r <= hi(y, v); r++) for (let s = lo(x, u); s <= hi(x, u); s++) { const px = (s + 0.5) * cell - SPAN, py = (r + 0.5) * cell - SPAN, t = clamp(((px - x) * dx + (py - y) * dy) / (len * len)), d = Math.hypot(px - x - t * dx, py - y - t * dy), k = r * n + s; if (d < near[k]) { near[k] = d; along[k] = run + t * len; } }
    run += len;
  }
  return { near, along };
}

/** How far the whole seal reaches down past its base, onto whatever it lies over. */
const SKIRT = 0.06;
/** A closed piece of wax: its top from the height field, its flat underside and its broken sides. `kind`: 0 top, 1 broken side, 2 underside or rim. */
export type Solid = { pos: Float32Array; nor: Float32Array; kind: Float32Array; tri: Uint32Array };
export function solid(wax: Wax, seed: number, piece: Piece | null, cracks: { near: Float32Array } | null): Solid {
  const { n, h } = wax, cell = (2 * SPAN) / n, f = new Float32Array(n * n), inside = piece ? fill(piece.outline, n) : null, box = [0, n - 1, 0, n - 1];
  if (piece) {
    const p = piece.outline, to = (v: number) => (v / SPAN + 1) * n / 2; let [x0, x1, y0, y1] = [9, -9, 9, -9];
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    [x0, y0].forEach((v, i) => { box[i * 2] = Math.max(0, Math.floor(to(v)) - 3); }); [x1, y1].forEach((v, i) => { box[i * 2 + 1] = Math.min(n - 1, Math.ceil(to(v)) + 3); });
  }
  for (let r = box[2]; r <= box[3]; r++) for (let c = box[0]; c <= box[1]; c++) {
    const i = r * n + c, x = (c + 0.5) * cell - SPAN, y = (r + 0.5) * cell - SPAN, edge = rimAt(Math.atan2(y, x), seed) * wax.size - Math.sqrt(x * x + y * y);
    f[i] = inside ? Math.min(edge, (inside[i] ? 1 : -1) * Math.max(1e-5, cracks!.near[i])) : edge;
  }
  const pos: number[] = [], nor: number[] = [], kind: number[] = [], tri: number[] = [], top = new Int32Array(n * n).fill(-1), cut = new Map<number, number>(), under = piece ? 1 : 0;
  // Every top point has its twin on the underside right after it.
  const put = (x: number, y: number, z: number) => { pos.push(x, y, z); nor.push(0, 0, 1); kind.push(0); if (under) { pos.push(x, y, 0); nor.push(0, 0, -1); kind.push(2); } return kind.length - 1 - under; };
  const at = (i: number) => (top[i] >= 0 ? top[i] : (top[i] = put(((i % n) + 0.5) * cell - SPAN, (Math.floor(i / n) + 0.5) * cell - SPAN, h[i])));
  const between = (a: number, b: number) => {
    const lo = Math.min(a, b), hi = Math.max(a, b), key = lo * 4 + (hi - lo === 1 ? 0 : hi - lo === n ? 1 : 2); let v = cut.get(key);
    if (v === undefined) { const t = f[lo] / (f[lo] - f[hi]), x = ((lo % n) + ((hi % n) - (lo % n)) * t + 0.5) * cell - SPAN, y = (Math.floor(lo / n) + (Math.floor(hi / n) - Math.floor(lo / n)) * t + 0.5) * cell - SPAN; cut.set(key, (v = put(x, y, h[lo] + (h[hi] - h[lo]) * t))); }
    return v;
  };
  const add = (a: number, b: number, c: number) => { tri.push(a, b, c); if (under) tri.push(a + 1, c + 1, b + 1); };
  const side = (a: number, b: number) => {
    const x = pos[a * 3], y = pos[a * 3 + 1], u = pos[b * 3], v = pos[b * 3 + 1], len = Math.hypot(u - x, v - y) || 1, i = kind.length;
    if (piece && pos[a * 3 + 2] + pos[b * 3 + 2] < 0.01) return;
    const foot = piece ? 0 : -SKIRT;
    for (const [px, py, pz] of [[x, y, foot], [u, v, foot], [u, v, pos[b * 3 + 2]], [x, y, pos[a * 3 + 2]]]) { pos.push(px, py, pz); nor.push(...(piece ? [(v - y) / len, (x - u) / len] : [px, py]), 0); kind.push(piece ? 1 : 2); }
    tri.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (let r = box[2]; r < box[3]; r++) for (let c = box[0]; c < box[1]; c++) {
    const i = r * n + c;
    // Most squares lie all inside or all outside.
    const full = +(f[i] > 0) + +(f[i + 1] > 0) + +(f[i + n] > 0) + +(f[i + n + 1] > 0);
    if (!full) continue;
    if (full === 4) { const a = at(i), b = at(i + 1), d = at(i + n + 1), e = at(i + n); add(a, b, d); add(a, d, e); continue; }
    for (const t of [[i, i + 1, i + n + 1], [i, i + n + 1, i + n]]) {
      const on = t.map((v) => f[v] > 0), count = +on[0] + +on[1] + +on[2];
      if (!count) continue;
      if (count === 3) { add(at(t[0]), at(t[1]), at(t[2])); continue; }
      // Turned so that the odd corner comes first.
      const k = on.indexOf(count === 1), [a, b, d] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]], p = between(a, b), q = between(a, d);
      if (count === 1) { add(at(a), p, q); side(p, q); } else { add(p, at(b), at(d)); add(p, at(d), q); side(q, p); }
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), kind: new Float32Array(kind), tri: new Uint32Array(tri) };
}

/** Which grid points lie inside a closed outline. */
export function fill(p: ArrayLike<number>, n: number): Uint8Array {
  const out = new Uint8Array(n * n), cell = (2 * SPAN) / n;
  for (let r = 0; r < n; r++) {
    const y = (r + 0.5) * cell - SPAN, xs: number[] = [];
    for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, a = p[i + 1], b = p[j + 1]; if (a <= y !== b <= y) xs.push(p[i] + ((y - a) / (b - a)) * (p[j] - p[i])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil((xs[k] + SPAN) / cell - 0.5)); c < n && (c + 0.5) * cell - SPAN < xs[k + 1]; c++) out[r * n + c] = 1;
  }
  return out;
}

/** Where a piece is `t` seconds after the snap: it jumps away from the press point, may turn over once, and lands flat. */
export type Pose = { move: [number, number, number]; axis: Point; turn: number; spin: number };
export function fly(b: Break, i: number, t: number): Pose {
  const p = b.pieces[i], dx = p.mid[0] - b.at[0] * 0.6, dy = p.mid[1] - b.at[1] * 0.6, len = Math.hypot(dx, dy) || 1, dir: Point = [dx / len, dy / len], r = (k: number) => hash(k + i * 13, b.seed), g = 15, light = 1 - clamp(p.area / 1.6), up = 4 + 2.4 * light + 0.8 * r(1);
  if (t <= 0) return { move: [0, 0, 0], axis: [1, 0], turn: 0, spin: 0 };
  let s = t, v = up, hop = 0;
  while (s > (2 * v) / g && hop < 3) { s -= (2 * v) / g; v *= 0.32; hop++; }
  const air = hop < 3 ? clamp((s * g) / (2 * v)) : 1, over = p.area < 0.75 && r(2) > 0.35, turn = hop ? (hop < 3 ? 0.22 * 0.4 ** hop * Math.sin(Math.PI * air) : 0) : over ? Math.PI * 2 * air : (0.5 + 0.5 * light) * Math.sin(Math.PI * air), size = Math.sqrt(p.area / Math.PI);
  const z = hop < 3 ? v * s - (g * s * s) / 2 : 0, away = (0.28 + 0.75 * light) * (1 - Math.exp(-2.6 * t));
  return { move: [dir[0] * away, dir[1] * away, Math.max(z, size * Math.abs(Math.sin(turn)) * 0.8)], axis: [-dir[1], dir[0]], turn, spin: (r(3) - 0.5) * 1.3 * (1 - Math.exp(-3 * t)) };
}

// ---- the link ---------------------------------------------------------------------------------------------------

export type Letter = { text: string; from: string; to: string; wax: string };
export const LETTER_LIMITS = { text: 280, name: 40, lines: 8 } as const;
/** Words from anyone, with their line breaks. */
export function cleanLetter(v: Partial<Record<keyof Letter, unknown>>): Letter {
  const lines = typeof v.text === "string" ? v.text.slice(0, 4000).split(/\r?\n/).map((l) => cleanWords(l, LETTER_LIMITS.text)) : [];
  const text = [...lines.slice(0, LETTER_LIMITS.lines), lines.slice(LETTER_LIMITS.lines).join(" ")].join("\n").trim();
  return { text: [...text].slice(0, LETTER_LIMITS.text).join("").trim(), from: cleanWords(v.from, LETTER_LIMITS.name), to: cleanWords(v.to, LETTER_LIMITS.name), wax: isHex(v.wax) ? String(v.wax).toUpperCase() : "#C8102E" };
}
/** `packed` is the logo and brand as every Lumeo link carries them; the letter follows a ~. All of it stays behind the #, which is not sent to a server. */
export const letterLink = (origin: string, packed: string, letter: Letter) => `${origin}/seal#${packed}~${to64(deflateSync(strToU8(JSON.stringify([letter.text, letter.from, letter.to, letter.wax])), { level: 9 }))}`;
/** Null when the address carries no letter, "broken" when anything about it is off. */
export function readLetterLink(hash: string): { packed: string; shared: Shared; letter: Letter } | "broken" | null {
  const s = hash.replace(/^#/, "");
  if (!s) return null;
  const [packed, words, more] = s.split("~");
  if (!words || more !== undefined || words.length > 4000 || !/^[\w-]+$/.test(words)) return "broken";
  try {
    const shared = decodeGame(packed), v: unknown = JSON.parse(strFromU8(inflateSync(from64(words), { out: new Uint8Array(4096) })));
    if (!shared || !Array.isArray(v) || v.length !== 4 || !v.every((w) => typeof w === "string") || !isHex(v[3])) return "broken";
    const letter = cleanLetter({ text: v[0], from: v[1], to: v[2], wax: v[3] });
    return letter.text ? { packed, shared, letter } : "broken";
  } catch { return "broken"; }
}
