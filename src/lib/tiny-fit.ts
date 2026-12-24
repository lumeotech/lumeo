import { rgbToHex, type RGB } from "./color.ts";
import type { Pixels } from "./game/link.ts";
import { loopLength, simplify, traceMask, type Pt } from "./neon.ts";
import { round } from "./stencil.ts";
import { closeness, CURVE, encodeTiny, GRIDS, handles, MAX_CORNERS, MAX_LAYERS, MAX_SHAPES, MIN_CORNERS, rasterTiny, sidesOf, SMOOTH, tinyLength, type Corner, type Shape, type TinyLogo } from "./tiny.ts";

/**
 * Fits a logo's pixels to what the text of /tiny can hold. The logo becomes a few flat colors, each color's outlines
 * become points on the traced line with straight sides and curves between them, and then the point that matters least is
 * taken out, again and again, until the text is short enough. Pure, no browser.
 */

/** The longer side of the picture the fitting works on, in pixels: longer for a long word, whose letters are small. */
export const fitSide = (w: number, h: number) => Math.round(Math.min(1024, 512 * Math.sqrt(Math.max(w, h) / Math.max(1, Math.min(w, h)))));

// ---- colors -----------------------------------------------------------------------------------------------------

type Flat = { colors: RGB[]; label: Int8Array; found: number; shaded: boolean };

/**
 * The picture in at most `most` flat colors, a color per pixel (-1: see-through). Colors are read inside areas, never
 * on soft edges, so a flat logo keeps its exact ones; a pixel on an edge takes the color of the area next to it.
 */
export function flatten4({ w, h, rgba }: Pixels, most: number): Flat {
  const n = w * h, solid = (i: number) => rgba[i * 4 + 3] >= 128, inside = new Uint8Array(n), counts = new Map<number, number>(), key = (i: number) => (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
  const like = (i: number, j: number) => rgba[j * 4 + 3] > 249 && Math.abs(rgba[i * 4] - rgba[j * 4]) + Math.abs(rgba[i * 4 + 1] - rgba[j * 4 + 1]) + Math.abs(rgba[i * 4 + 2] - rgba[j * 4 + 2]) < 24;
  let area = 0, inner = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!solid(i)) continue;
    area++;
    if (rgba[i * 4 + 3] > 249 && (x === 0 || like(i, i - 1)) && (x === w - 1 || like(i, i + 1)) && (y === 0 || like(i, i - w)) && (y === h - 1 || like(i, i + w))) { inside[i] = 1; inner++; counts.set(key(i), (counts.get(key(i)) ?? 0) + 1); }
  }
  // A drawing of hairlines has no inside: then every solid pixel counts.
  if (inner < area * 0.05) { counts.clear(); for (let i = 0; i < n; i++) if (solid(i)) { inside[i] = 1; counts.set(key(i), (counts.get(key(i)) ?? 0) + 1); } }
  const rgb = (k: number): RGB => [k >> 16, (k >> 8) & 255, k & 255], far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const bins = new Map<number, { k: number; c: number; sum: number[]; n: number }>();
  for (const [k, c] of counts) { const [r, g, b] = rgb(k), q = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4), bin = bins.get(q) ?? { k, c: 0, sum: [0, 0, 0], n: 0 }; if (c > bin.c) { bin.c = c; bin.k = k; } bin.n += c; bin.sum[0] += r * c; bin.sum[1] += g * c; bin.sum[2] += b * c; bins.set(q, bin); }
  const all = [...bins.values()].map((b) => ({ at: b.sum.map((v) => v / b.n), n: b.n })).sort((a, b) => b.n - a.n), total = Math.max(1, all.reduce((s, b) => s + b.n, 0));
  let picked: number[][] = [];
  for (const b of all) if (b.n >= total * 0.004 && picked.length < 24 && picked.every((p) => far(p, b.at) > 42)) picked.push(b.at);
  if (!picked.length && all.length) picked = [all[0].at];
  const found = picked.length;
  const nearest = (p: readonly number[], c: readonly number[][]) => { let d = Infinity, k = 0; c.forEach((q, i) => { const e = far(p, q); if (e < d) { d = e; k = i; } }); return k; };
  // Too many: the pair whose merging changes the picture least becomes one, until they fit.
  let sized = picked.map((at) => ({ at, n: 0 }));
  for (const b of all) sized[nearest(b.at, picked)].n += b.n;
  while (sized.length > most) {
    let best = { cost: Infinity, i: 0, j: 1 };
    for (let i = 0; i < sized.length; i++) for (let j = i + 1; j < sized.length; j++) { const a = sized[i], b = sized[j], cost = ((a.n * b.n) / Math.max(1, a.n + b.n)) * far(a.at, b.at) ** 2; if (cost < best.cost) best = { cost, i, j }; }
    const a = sized[best.i], b = sized[best.j], m = { at: a.at.map((v, c) => (v * a.n + b.at[c] * b.n) / Math.max(1, a.n + b.n)), n: a.n + b.n };
    sized = [...sized.filter((_, k) => k !== best.i && k !== best.j), m];
  }
  let colors = sized.map((s) => s.at), off = 0;
  for (let pass = 0; pass < 4; pass++) {
    const sum = colors.map(() => [0, 0, 0, 0]);
    off = 0;
    for (const b of all) { const k = nearest(b.at, colors); for (let c = 0; c < 3; c++) sum[k][c] += b.at[c] * b.n; sum[k][3] += b.n; if (far(b.at, colors[k]) > 30) off += b.n; }
    colors = colors.map((c, k) => (sum[k][3] ? [0, 1, 2].map((j) => sum[k][j] / sum[k][3]) : c));
  }
  // The exact color most of an area has, when most of it has one.
  const top = colors.map(() => ({ k: 0, c: 0, n: 0 }));
  for (const [k, c] of counts) { const t = top[nearest(rgb(k), colors)]; t.n += c; if (c > t.c) { t.c = c; t.k = k; } }
  const exact = colors.map((c, i) => (top[i].c > top[i].n * 0.4 ? rgb(top[i].k) : (c.map(Math.round) as RGB)));

  const label = new Int8Array(n).fill(-1);
  let queue: number[] = [];
  for (let i = 0; i < n; i++) if (inside[i]) { label[i] = nearest([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]], colors); queue.push(i); }
  while (queue.length) {
    const next: number[] = [];
    for (const i of queue) { const x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && label[j] < 0 && solid(j)) { label[j] = label[i]; next.push(j); } }
    queue = next;
  }
  for (let i = 0; i < n; i++) if (label[i] < 0 && solid(i)) label[i] = nearest([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]], colors);
  return { colors: exact, label, found, shaded: off > total * 0.12 };
}

/**
 * One mask per color, bottom first, biggest area first. What a higher layer covers need not be cut out of a lower one:
 * a part that lies mostly on a color is filled in under it, and elsewhere the lower color runs a few pixels under the
 * higher one, so no gap shows between them.
 */
export function stack({ colors, label }: Flat, w: number, h: number): { color: string; mask: Uint8Array }[] {
  const area = colors.map(() => 0);
  for (const l of label) if (l >= 0) area[l]++;
  const order = colors.map((_, i) => i).filter((i) => area[i]).sort((a, b) => area[b] - area[a]), rank = colors.map((_, i) => order.indexOf(i));
  const beside = (i: number) => { const x = i % w; return [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < w * (h - 1) ? i + w : -1]; };
  return order.map((c, k) => {
    const mask = Uint8Array.from(label, (l) => (l === c ? 1 : 0)), above = (i: number) => label[i] >= 0 && rank[label[i]] > k, seen = new Uint8Array(w * h);
    for (let s = 0; s < w * h; s++) {
      if (seen[s] || !above(s)) continue;
      const part = [s];
      let on = 0, off = 0;
      seen[s] = 1;
      for (let q = 0; q < part.length; q++) for (const j of beside(part[q])) {
        if (j >= 0 && above(j)) { if (!seen[j]) { seen[j] = 1; part.push(j); } } else if (j >= 0 && label[j] === c) on++; else off++;
      }
      if (on >= off) for (const i of part) mask[i] = 1;
    }
    for (let pass = 0; pass < 3; pass++) { const grow: number[] = []; for (let i = 0; i < w * h; i++) if (!mask[i] && above(i) && beside(i).some((j) => j >= 0 && mask[j])) grow.push(i); for (const i of grow) mask[i] = 1; }
    return { color: rgbToHex(colors[c]).toUpperCase(), mask };
  });
}

// ---- shapes -----------------------------------------------------------------------------------------------------

/** A shape being fitted: its points (on a grid `u` pixels wide), and the place on the traced line that each one stands for. */
type Fit = { line: Float64Array; weight: Float64Array; c: Corner[]; m: number[]; u: number };

/** Few points of the traced line that say all of it: where it turns, and never far apart. Each stands for half the way to its neighbours. `where` is the point each sample of the line went to. */
function keys(line: Float64Array): { line: Float64Array; weight: Float64Array; where: number[] } {
  const N = line.length / 2, all = Array.from({ length: N }, (_, k) => ({ x: line[k * 2], y: line[k * 2 + 1], k })), turns = new Set(simplify(all, 0.35).map((p) => (p as (typeof all)[number]).k)), kept: number[] = [];
  for (let k = 0; k < N; k++) if (turns.has(k) || !kept.length || k - kept[kept.length - 1] >= 11) kept.push(k);
  const out = new Float64Array(kept.length * 2), weight = new Float64Array(kept.length), where: number[] = [];
  kept.forEach((k, i) => { out[i * 2] = line[k * 2]; out[i * 2 + 1] = line[k * 2 + 1]; weight[i] = (at(N, kept[(i + 1) % kept.length] - kept[at(kept.length, i - 1)]) * SPACE) / 2; });
  for (let k = 0, i = 0; k < N; k++) { while (i + 1 < kept.length && kept[i + 1] - k <= k - kept[i]) i++; where.push(i); }
  return { line: out, weight, where };
}

const seg = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0, ex = ax + dx * t - px, ey = ay + dy * t - py; return ex * ex + ey * ey; };
const SPACE = 2;

/** The traced line at even steps of SPACE pixels: x, y, x, y… */
function even(l: Pt[]): Float64Array {
  const total = loopLength(l), n = Math.max(12, Math.round(total / SPACE)), out = new Float64Array(n * 2);
  let i = 0, done = 0;
  for (let k = 0; k < n; k++) {
    const want = (total * k) / n;
    for (;;) { const a = l[i], b = l[(i + 1) % l.length], d = Math.hypot(b.x - a.x, b.y - a.y); if (done + d >= want || i === l.length - 1) { const t = d ? Math.min(1, (want - done) / d) : 0; out[k * 2] = a.x + (b.x - a.x) * t; out[k * 2 + 1] = a.y + (b.y - a.y) * t; break; } done += d; i++; }
  }
  return out;
}

const at = (n: number, i: number) => ((i % n) + n) % n;
const DENT = 0.7;
const DOTS = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];
const drawn = new Float64Array(32);
/**
 * How far `count` sides, from side `from` on, are from the traced line, both ways: squared pixels times length. A straight side
 * that is neither level nor upright costs a little for its length, because the eye sees one that is almost so before it sees a
 * pixel of distance. `enough`: stop counting past this.
 */
function miss(f: Fit, c: Corner[], m: number[], from: number, count: number, enough = Infinity): number {
  const n = c.length, L = f.line, N = L.length / 2, u = f.u, sides = sidesOf(c);
  let sum = 0;
  for (let e = 0; e < Math.min(n, count); e++) {
    const i = at(n, count >= n ? e : from + e), { a, b, c: p, d: q } = sides[i], start = m[i], samples = at(N, m[at(n, i + 1)] - start);
    if (a.x === b.x && a.y === b.y) return Infinity;
    // A curve that turns only a little at a point should not have a corner there: the eye reads that as a dent.
    const next = sides[at(n, i + 1)];
    if (!(c[at(n, i + 1)].r & SMOOTH) && (q || next.c)) {
      const ex = b.x - (q ?? a).x, ey = b.y - (q ?? a).y, gx = (next.c ?? next.b).x - b.x, gy = (next.c ?? next.b).y - b.y, turn = Math.abs(Math.atan2(ex * gy - ey * gx, ex * gx + ey * gy));
      if (turn < DENT) sum += 60 * (1 - turn / DENT);
    }
    let D = 0;
    drawn[D++] = a.x * u; drawn[D++] = a.y * u;
    if (p && q) for (const t of DOTS) { const s = 1 - t, A = s * s * s, B = 3 * s * s * t, C = 3 * s * t * t, E = t * t * t; drawn[D++] = (A * a.x + B * p.x + C * q.x + E * b.x) * u; drawn[D++] = (A * a.y + B * p.y + C * q.y + E * b.y) * u; }
    // A curve with hardly any bend counts as a straight side here.
    const flat = (v: { x: number; y: number }) => Math.abs((v.x - a.x) * (b.y - a.y) - (v.y - a.y) * (b.x - a.x)) < 0.05 * ((b.x - a.x) ** 2 + (b.y - a.y) ** 2), straight = !p || !q;
    if (a.x !== b.x && a.y !== b.y && (straight || (flat(p) && flat(q)))) { const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y), l = Math.max(dx, dy); sum += l * u * u * u * (Math.min(dx, dy) < l * 0.04 ? 1.5 : straight ? 0.25 : 0); }
    drawn[D++] = b.x * u; drawn[D++] = b.y * u;
    for (let k = 0; k <= samples; k++) {
      const o = at(N, start + k), x = L[o * 2], y = L[o * 2 + 1];
      let d = Infinity;
      for (let j = 0; j + 3 < D; j += 2) { const s = seg(x, y, drawn[j], drawn[j + 1], drawn[j + 2], drawn[j + 3]); if (s < d) d = s; }
      sum += d * f.weight[o] * (k && k < samples ? 1 : 0.5);
      if (sum > enough) return sum;
    }
    for (let j = 0; j + 3 < D; j += 2) {
      const x0 = drawn[j], y0 = drawn[j + 1], x1 = drawn[j + 2], y1 = drawn[j + 3], len = Math.hypot(x1 - x0, y1 - y0), parts = len > 40 ? 3 : 1;
      for (let h = 0; h < parts; h++) {
        const t = (h + 0.5) / parts, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        let d = samples ? Infinity : (L[start * 2] - x) ** 2 + (L[start * 2 + 1] - y) ** 2;
        for (let k = 0; k < samples; k++) { const g = at(N, start + k), z = at(N, start + k + 1), s = seg(x, y, L[g * 2], L[g * 2 + 1], L[z * 2], L[z * 2 + 1]); if (s < d) d = s; }
        sum += (d * len) / parts;
      }
      if (sum > enough) return sum;
    }
  }
  return sum;
}
/** Moving a point changes the curves up to a few points away; past NEAR sides nobody sees it. */
const NEAR = 3;

/** The nearest place on the traced line to a point, looking only between two others. */
function nearest(f: Fit, [x, y]: [number, number], from: number, to: number): number {
  const N = f.line.length / 2, n = at(N, to - from);
  let d = Infinity, best = from;
  for (let k = 0; k <= n; k++) { const j = at(N, from + k), e = (f.line[j * 2] - x) ** 2 + (f.line[j * 2 + 1] - y) ** 2; if (e < d) { d = e; best = j; } }
  return best;
}
const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]], AROUND = [...BESIDE, [1, 1], [-1, -1], [1, -1], [-1, 1]];
/** Moves point i, and makes it a corner or smooth and its side straight or curved, for as long as that brings the line closer. Changes `c` and `m`. */
function tune(f: Fit, c: Corner[], m: number[], i: number, reach: number, box?: { x: number; y: number }, quick = false): number {
  const n = c.length, k = at(n, i), side = quick ? 2 : NEAR, cost = (enough: number) => miss(f, c, m, k - side, side * 2, enough);
  let best = cost(Infinity), step = reach;
  const attempt = (v: Corner) => {
    if (box && (v.x < 0 || v.y < 0 || v.x > box.x || v.y > box.y)) return false;
    const old = c[k], was = m[k];
    c[k] = v;
    if (v.x !== old.x || v.y !== old.y) m[k] = nearest(f, [v.x * f.u, v.y * f.u], m[at(n, k - 1)], m[at(n, k + 1)]);
    const e = cost(best);
    if (e < best - 1e-9) { best = e; return true; }
    c[k] = old; m[k] = was;
    return false;
  };
  while (step >= 1) {
    let moved = false;
    if (!quick || step === reach) for (const r of [0, 1, 2, 3]) if (r !== c[k].r) moved = attempt({ ...c[k], r }) || moved;
    for (const [dx, dy] of quick ? BESIDE : AROUND) while (attempt({ ...c[k], x: c[k].x + dx * step, y: c[k].y + dy * step })) moved = true;
    if (!moved) step >>= 1;
  }
  return best;
}

type Cut = { c: Corner[]; m: number[]; cost: number };
/** The shape without point i, its neighbours moved to make up for it, and how much worse that is. Two ways are tried: leaving it out, and letting it and the next meet where their outer sides cross. */
function without(f: Fit, i: number, quick: boolean): Cut {
  const n = f.c.length, tries: Cut[] = [];
  // `took` old sides from i - NEAR on became one fewer.
  const shape = (c: Corner[], m: number[], a: number, b: number, from: number, took: number) => {
    const small = took >= n, before = miss(f, f.c, f.m, i - NEAR, took);
    for (let pass = quick ? 1 : 0; pass < 2; pass++) for (const k of [a, b]) tune(f, c, m, at(c.length, k), quick ? 2 : pass ? 1 : 4, undefined, quick);
    tries.push({ c, m, cost: miss(f, c, m, from, small ? n : took - 1) - before });
  };
  {
    const c = f.c.slice(), m = f.m.slice(), p = at(n, i - 1);
    if (c[i].r >= CURVE && c[p].r < CURVE) c[p] = { ...c[p], r: c[p].r | CURVE };
    c.splice(i, 1); m.splice(i, 1);
    shape(c, m, i - 1, i, i - NEAR, NEAR * 2);
  }
  { // Joined with the next one, when both ends are straight sides.
    const j = at(n, i + 1), p = f.c[at(n, i - 1)], a = f.c[i], b = f.c[j], q = f.c[at(n, i + 2)], x1 = a.x - p.x, y1 = a.y - p.y, x2 = q.x - b.x, y2 = q.y - b.y, cross = x1 * y2 - y1 * x2;
    if (n > 4 && p.r < CURVE && b.r < CURVE && Math.abs(cross) > 1e-6) {
      const t = ((b.x - p.x) * y2 - (b.y - p.y) * x2) / cross, x = Math.round(p.x + x1 * t), y = Math.round(p.y + y1 * t);
      if (Math.hypot(x - a.x, y - a.y) + Math.hypot(x - b.x, y - b.y) < 3 * Math.hypot(a.x - b.x, a.y - b.y) + 20) {
        const c = f.c.slice(), m = f.m.slice(), k = j < i ? i - 1 : i;
        c[i] = { x, y, r: 0 }; c.splice(j, 1); m.splice(j, 1);
        m[k] = nearest(f, [x * f.u, y * f.u], m[at(n - 1, k - 1)], m[at(n - 1, k + 1)]);
        shape(c, m, k, k + 1, k - NEAR, NEAR * 2 + 1);
      }
    }
  }
  return tries.reduce((x, y) => (y.cost < x.cost ? y : x));
}

/** `costs`: what taking out each corner would cost, once worked out. */
type Outline = { layer: number; fit: Fit; area: number; length: number; costs: (number | null)[] };
const areaOf = (l: Pt[]) => Math.abs(l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;

/** What leaving a whole shape out costs: its area, and how thick it is. */
const loss = (o: Outline) => (8 * o.area * o.area) / o.length;
/** About how many bits a corner and a whole shape's start take: what taking them out wins. */
const CORNER_BITS = 13, SHAPE_BITS = 24;
/** Squared pixels times length: half a pixel off along 80 pixels. */
const UNSEEN = 12;

/** What a point has to save in the first fit, in squared pixels times length: less in a small shape, where every bend shows. */
const firstOf = (length: number) => Math.max(1, Math.min(6, length / 100));
type Line = { x: number; y: number; dx: number; dy: number };
/** The straight line that lies closest to samples from..to of a closed line, pointing the way the samples run. */
function trend(L: Float64Array, from: number, to: number): Line {
  const N = L.length / 2, n = to - from + 1;
  let mx = 0, my = 0, xx = 0, xy = 0, yy = 0;
  for (let k = from; k <= to; k++) { mx += L[at(N, k) * 2] / n; my += L[at(N, k) * 2 + 1] / n; }
  for (let k = from; k <= to; k++) { const x = L[at(N, k) * 2] - mx, y = L[at(N, k) * 2 + 1] - my; xx += x * x; xy += x * y; yy += y * y; }
  const a = Math.atan2(2 * xy, xx - yy) / 2, ex = L[at(N, to) * 2] - L[at(N, from) * 2], ey = L[at(N, to) * 2 + 1] - L[at(N, from) * 2 + 1], s = Math.cos(a) * ex + Math.sin(a) * ey < 0 ? -1 : 1;
  return { x: mx, y: my, dx: Math.cos(a) * s, dy: Math.sin(a) * s };
}
const turnOf = (a: Line, b: Line) => Math.atan2(a.dx * b.dy - a.dy * b.dx, a.dx * b.dx + a.dy * b.dy);
const crossing = (a: Line, b: Line): Pt | null => { const c = a.dx * b.dy - a.dy * b.dx; if (Math.abs(c) < 1e-4) return null; const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / c; return { x: a.x + a.dx * t, y: a.y + a.dy * t }; };

/** Where the traced line has real corners: the samples where the way it comes in and the way it leaves differ most, and where those two ways cross. */
function sharps(L: Float64Array, arm: number): { k: number; p: Pt }[] {
  const N = L.length / 2, turn = Array.from({ length: N }, (_, k) => Math.abs(turnOf(trend(L, k - arm, k), trend(L, k, k + arm)))), out: { k: number; p: Pt }[] = [];
  for (let k = 0; k < N; k++) {
    if (turn[k] < 0.62) continue;
    let top = true;
    for (let j = 1; j <= arm && top; j++) if (turn[at(N, k - j)] >= turn[k] || turn[at(N, k + j)] > turn[k]) top = false;
    if (!top) continue;
    const p = crossing(trend(L, k - arm, k - 1), trend(L, k + 1, k + arm)), x = L[k * 2], y = L[k * 2 + 1];
    out.push({ k, p: p && Math.hypot(p.x - x, p.y - y) < 6 ? p : { x, y } });
  }
  return out;
}

/**
 * The fewest points that follow a stretch of the line, samples a..b, with straight sides and curves between them: the
 * cheapest way there is. `hard`: the stretch runs from one real corner to another. Returns the sample and the kind of
 * each point but the last.
 */
function pieces(L: Float64Array, a: number, b: number, hard: boolean, price: number): { k: number; r: number }[] {
  const N = L.length / 2, step = Math.max(1, Math.round((b - a) / 110)), arm = Math.max(3, Math.min(8, Math.floor((b - a) / 9))), stops: number[] = [], spot = (k: number) => ({ x: L[at(N, k) * 2], y: L[at(N, k) * 2 + 1] });
  for (let k = a; k <= b - step / 2; k += step) stops.push(k);
  stops.push(b);
  const n = stops.length, P = stops.map(spot);
  // Next to a real corner only this side of it says where the line is going, so there the way is read a little further on and carried back.
  const way = stops.map((k) => {
    const from = hard ? Math.max(a, k - arm) : k - arm, to = hard ? Math.min(b, k + arm) : k + arm, w = trend(L, from, to), off = (from + to) / 2 - k, now = Math.atan2(w.dy, w.dx);
    return Math.abs(off) < 0.6 || b - a < arm * 3 ? now : now - (off / arm) * turnOf(trend(L, from - Math.min(0, Math.sign(off)) * -arm, to - Math.min(0, Math.sign(off)) * -arm), trend(L, from + Math.max(0, Math.sign(off)) * arm, to + Math.max(0, Math.sign(off)) * arm));
  });
  const wrapped = (v: number) => v - Math.PI * 2 * Math.round(v / (Math.PI * 2)), pts = new Float64Array(16);
  const far = (i: number, j: number, D: number) => {
    let sum = 0;
    const from = stops[i], count = stops[j] - from, skip = Math.max(1, Math.floor(count / 14));
    for (let k = skip; k < count; k += skip) { const o = at(N, from + k), x = L[o * 2], y = L[o * 2 + 1]; let d = Infinity; for (let s = 0; s + 3 < D; s += 2) d = Math.min(d, seg(x, y, pts[s], pts[s + 1], pts[s + 2], pts[s + 3])); sum += d * skip * SPACE; }
    return sum;
  };
  const best = Array.from({ length: n }, () => ({ cost: Infinity, i: -1, curve: false }));
  best[0].cost = 0;
  for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) {
    if (best[i].cost === Infinity || (!hard && i === 0 && j > n / 2)) continue;
    const A = P[i], B = P[j], chord = Math.atan2(B.y - A.y, B.x - A.x), t = wrapped(way[i] - chord), f = wrapped(chord - way[j]) * -1, long = Math.hypot(B.x - A.x, B.y - A.y);
    pts[0] = A.x; pts[1] = A.y; pts[2] = B.x; pts[3] = B.y;
    // A straight side has to run the way the line does at both its ends, unless those are corners.
    const bend = (i || !hard ? Math.abs(t) : 0) + (j < n - 1 || !hard ? Math.abs(f) : 0), line = best[i].cost + far(i, j, 4) + bend * bend * long * 8 + price;
    if (line < best[j].cost) best[j] = { cost: line, i, curve: false };
    if (Math.abs(t) > 1.4 || Math.abs(f) > 1.4 || j - i < 2) continue;
    const [c, d] = handles(A, B, t, -f);
    let D = 0;
    for (const v of [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1]) { const s = 1 - v, w = [s * s * s, 3 * s * s * v, 3 * s * v * v, v * v * v]; pts[D++] = w[0] * A.x + w[1] * c.x + w[2] * d.x + w[3] * B.x; pts[D++] = w[0] * A.y + w[1] * c.y + w[2] * d.y + w[3] * B.y; }
    const cost = best[i].cost + far(i, j, D) + price * 1.5;
    if (cost < best[j].cost) best[j] = { cost, i, curve: true };
  }
  const out: { k: number; r: number }[] = [];
  for (let j = n - 1; j > 0; j = best[j].i) out.unshift({ k: stops[best[j].i], r: (best[j].curve ? CURVE : 0) | (best[j].i || !hard ? SMOOTH : 0) });
  return out;
}

function outline(l: Pt[], layer: number): Outline {
  const raw = even(l), N = raw.length / 2, hard = sharps(raw, Math.max(3, Math.min(4, Math.floor(N / 14)))), line = raw.slice();
  // The steps of the pixels rubbed out, except at real corners.
  const near = new Uint8Array(N); for (const { k } of hard) for (let j = -2; j <= 2; j++) near[at(N, k + j)] = 1;
  for (let k = 0; k < N; k++) if (!near[k]) for (const c of [0, 1]) line[k * 2 + c] = [1, 4, 6, 4, 1].reduce((s, w, j) => s + (w / 16) * raw[at(N, k + j - 2) * 2 + c], 0);
  for (const { k, p } of hard) { line[k * 2] = p.x; line[k * 2 + 1] = p.y; }
  let top = 0;
  for (let k = 1; k < N; k++) if (line[k * 2 + 1] < line[top * 2 + 1]) top = k;
  // No corner to start from: start at the top, where a round shape is level.
  let marks = hard.length ? hard.flatMap((h, i) => pieces(line, h.k, i + 1 < hard.length ? hard[i + 1].k : hard[0].k + N, true, firstOf(N * SPACE))) : pieces(line, top, top + N, false, firstOf(N * SPACE));
  while (marks.length > MAX_CORNERS) marks = marks.filter((_, i) => i % 4);
  if (marks.length < MIN_CORNERS) marks = Array.from({ length: 6 }, (_, i) => ({ k: Math.round((i * N) / 6), r: SMOOTH | CURVE }));
  const key = keys(line), f: Fit = { line: key.line, weight: key.weight, c: marks.map(({ k, r }) => ({ x: Math.round(line[at(N, k) * 2]), y: Math.round(line[at(N, k) * 2 + 1]), r })), m: marks.map(({ k }) => key.where[at(N, k)]), u: 1 };
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < f.c.length; i++) tune(f, f.c, f.m, i, 1);
  return { layer, fit: f, area: areaOf(l), length: N * SPACE, costs: [] };
}

const MOST_POINTS = 230;
/** One step on the way from the full logo to nothing: which shapes are left, as they were then. */
type State = { shapes: { layer: number; fit: Fit }[]; corners: number };
export type Prepared = { w: number; h: number; colors: string[]; found: number; shaded: boolean; specks: number; shapes: number; corners: number; states: State[]; half: Pixels };

/** Everything that depends on the picture alone. Yields now and then, so a page can stay awake. */
export function* prepareTiny(px: Pixels, colors: number): Generator<number, Prepared | null> {
  const { w, h } = px, flat = flatten4(px, colors), layers = flat.colors.length ? stack(flat, w, h) : [];
  yield 0;
  const outlines: Outline[] = [];
  let specks = 0;
  const loops = layers.flatMap(({ mask }, layer) => traceMask(mask, w, h).map((l) => ({ layer, l: round(l, 0.75) }))).filter(({ l }) => areaOf(l) >= 24 || (specks++, false)).sort((a, b) => areaOf(b.l) - areaOf(a.l));
  const count = () => outlines.reduce((s, o) => s + o.fit.c.length, 0);
  // Biggest first. Some hundred points are the most a post holds, so what comes after far more than that would only be taken out again.
  for (const { l, layer } of loops.slice(0, MAX_SHAPES)) { outlines.push(outline(l, layer)); yield 0.1; if (count() > MOST_POINTS) break; }
  if (!outlines.length) return null;
  const corners = count(), states: State[] = [], shapes = outlines.length;
  specks += loops.length - shapes;
  const keep = () => states.push({ shapes: outlines.map((o) => ({ layer: o.layer, fit: o.fit })), corners: count() });
  for (let left = corners; outlines.length; ) {
    let best = { cost: Infinity, o: 0, i: -1 };
    outlines.forEach((o, k) => {
      const n = o.fit.c.length;
      for (let i = 0; i < n && n > MIN_CORNERS; i++) { const cost = (o.costs[i] ??= without(o.fit, i, true).cost) / CORNER_BITS; if (cost < best.cost) best = { cost, o: k, i }; }
      const all = loss(o) / (n * CORNER_BITS + SHAPE_BITS);
      if (all < best.cost) best = { cost: all, o: k, i: -1 };
    });
    const o = outlines[best.o];
    // As long as a corner can go without anyone seeing it, the logo is not fitted yet; from here on every step loses something.
    if (states.length || best.cost > UNSEEN / CORNER_BITS) keep();
    yield 0.1 + 0.9 * (1 - left / corners);
    if (best.i < 0) { outlines.splice(best.o, 1); if (!outlines.length) break; }
    else {
      const cut = without(o.fit, best.i, false), n = o.fit.c.length, old = o.costs;
      o.fit = { ...o.fit, c: cut.c, m: cut.m };
      // Only the corners near the change have to be looked at again.
      o.costs = cut.c.map((_, j) => { const was = j < best.i ? j : j + 1; return n <= 9 || Math.min(at(n, was - best.i), at(n, best.i - was)) <= 4 ? null : (old[was] ?? null); });
    }
    left = count();
  }
  return { w, h, colors: layers.map((l) => l.color), found: flat.found, shaded: flat.shaded, specks, shapes, corners, states, half: halved(px) };
}

/** The picture at half its size: what the rebuilt logo is compared with. */
function halved({ w, h, rgba }: Pixels): Pixels {
  const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = [0, 0, 0, 0];
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = (Math.min(h - 1, y * 2 + dy) * w + Math.min(w - 1, x * 2 + dx)) * 4, a = rgba[i + 3]; for (let c = 0; c < 3; c++) s[c] += rgba[i + c] * a; s[3] += a; }
    out.set([s[0] / (s[3] || 1), s[1] / (s[3] || 1), s[2] / (s[3] || 1), s[3] / 4], (y * W + x) * 4);
  }
  return { w: W, h: H, rgba: out };
}

/** A state's shapes on a grid of `side` steps, tuned there when `polish` is set. */
function onGrid(p: Prepared, s: State, side: number, polish: boolean): TinyLogo {
  const u = Math.max(p.w, p.h) / side, w = Math.max(1, Math.min(side, Math.round(p.w / u))), h = Math.max(1, Math.min(side, Math.round(p.h / u))), box = { x: w, y: h };
  const layers = p.colors.map((color) => ({ color, shapes: [] as Shape[] }));
  for (const { layer, fit } of s.shapes) {
    const keep: number[] = [], c = fit.c.map((q) => ({ x: Math.max(0, Math.min(w, Math.round((q.x * fit.u) / u))), y: Math.max(0, Math.min(h, Math.round((q.y * fit.u) / u))), r: q.r }));
    c.forEach((q, i) => { const a = keep.length ? c[keep[keep.length - 1]] : null; if (!(a && a.x === q.x && a.y === q.y)) keep.push(i); });
    while (keep.length > 1 && c[keep[0]].x === c[keep[keep.length - 1]].x && c[keep[0]].y === c[keep[keep.length - 1]].y) keep.pop();
    if (keep.length < MIN_CORNERS) continue;
    const f: Fit = { line: fit.line, weight: fit.weight, c: keep.map((i) => c[i]), m: keep.map((i) => fit.m[i]), u };
    if (polish) for (let pass = 0; pass < 3; pass++) for (let i = 0; i < f.c.length; i++) tune(f, f.c, f.m, i, pass ? 1 : 2, box);
    layers[layer].shapes.push(f.c);
  }
  return { w, h, layers: layers.filter((l) => l.shapes.length) };
}

export type Tiny = {
  logo: TinyLogo; code: string; close: number;
  /** What it took: how many of the logo's colors, shapes and corners are left. */
  colors: [number, number]; shapes: [number, number]; corners: number; shaded: boolean;
};

/** The closest version of the logo whose text is at most `room` characters, or null when nothing fits. */
export function* fitTiny(p: Prepared, room: number): Generator<number, Tiny | null> {
  let best: Tiny | null = null;
  const fits = (l: TinyLogo) => l.layers.length > 0 && tinyLength(l) <= room;
  for (const side of GRIDS) {
    let lo = 0, hi = p.states.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (fits(onGrid(p, p.states[mid], side, false))) hi = mid; else lo = mid + 1; }
    for (let i = lo; i < p.states.length; i++) {
      const logo = onGrid(p, p.states[i], side, true);
      yield 1;
      if (!fits(logo)) continue;
      const code = encodeTiny(logo);
      if (code.length > room) continue;
      const close = closeness(p.half.rgba, rasterTiny(logo, p.half.w, p.half.h));
      if (!best || close > best.close) best = { logo, code, close, colors: [logo.layers.length, p.found], shapes: [logo.layers.reduce((s, l) => s + l.shapes.length, 0), p.shapes + p.specks], corners: logo.layers.reduce((s, l) => s + l.shapes.reduce((t, c) => t + c.length, 0), 0), shaded: p.shaded };
      break;
    }
  }
  return best;
}

/** The picture read once for each number of colors it may end up with: fewer colors leave more room for the outline. */
export function* prepareAll(px: Pixels): Generator<number, Prepared[]> {
  const out: Prepared[] = [];
  for (let n = MAX_LAYERS; n > 0; n--) {
    const p = yield* prepareTiny(px, n);
    if (!p) break;
    out.push(p);
    // A logo whose colors all fit easily has nothing to win from losing one.
    n = Math.min(n, p.colors.length);
    if (p.states[0].corners <= 24) break;
  }
  return out;
}
export function* bestTiny(all: Prepared[], room: number): Generator<number, Tiny | null> {
  let best: Tiny | null = null;
  // One color fewer has to be clearly closer to win.
  for (const p of all) { const t = yield* fitTiny(p, room); if (t && (!best || t.close > best.close + 0.01)) best = t; if (best && best.close > 0.985) break; }
  return best;
}
