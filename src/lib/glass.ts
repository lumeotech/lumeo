import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { outlineField } from "./cast.ts";
import { hexToRgb, isHex, luminance, rgbToHex } from "./color.ts";
import { cleanWords, from64, to64 } from "./game/link.ts";
import type { Mark } from "./logo-mark.ts";
import { simplify } from "./neon.ts";
import { A4, ascii, pdfFile, pdfText } from "./pdf.ts";

/**
 * /glass: a logo as a leaded window. The logo's colors and the ground around them are traced into one net of shared
 * lines, then cut the way a glazier has to: no piece with a hole in it, a cut from every tight inside corner, a wide
 * inside curve in steps, no slivers. Two pieces always share the very same points along a line, so the pieces tile the
 * window exactly. The sun is the real one for a south window at 40° north, and its light lands by plain geometry.
 * The logo's longer side is 1, x right, y up, the middle of the logo at 0,0. Pure, no browser.
 */
export type Pt = [number, number];
export const FRAMES = ["arch", "round", "square"] as const;
export type Frame = (typeof FRAMES)[number];
export type Piece = {
  no: number;
  /** Its outline, counter-clockwise, as numbers of `points`. */
  loop: number[];
  color: string;
  ground: boolean;
  area: number;
  /** Where its number goes: the middle of its widest part, and how far that is from the edge. */
  at: Pt;
  room: number;
};
export type Glass = { frame: Frame; points: Pt[]; pieces: Piece[]; /** Every lead line once, as pairs of points. */ lead: [number, number][]; rim: Pt[]; bolder: boolean };

/** Half the width of a lead line, the smallest piece, and the thinnest: in logo lengths. */
export const LEAD = 0.0135, LEAST = 0.0034, THIN = 0.034;
const NARROW = 0.055, SHARP = 0.42, BEND = 1.4, TAU = Math.PI * 2, deg = Math.PI / 180;
const ARCH = { w: 0.8, low: -0.9, spring: 0.24 }, ROUND = 0.86, SQUARE = 0.79;
/** The box around each frame: x0, y0, x1, y1. */
export const BOX: Record<Frame, [number, number, number, number]> = { arch: [-ARCH.w, ARCH.low, ARCH.w, ARCH.spring + ARCH.w], round: [-ROUND, -ROUND, ROUND, ROUND], square: [-SQUARE, -SQUARE, SQUARE, SQUARE] };

function rimOf(frame: Frame): Pt[] {
  const arc = (r: number, cy: number, a0: number, a1: number, n: number): Pt[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [r * Math.cos(a), cy + r * Math.sin(a)]; });
  if (frame === "round") return arc(ROUND, 0, 0, TAU, 96).slice(0, -1);
  if (frame === "square") return [[-SQUARE, -SQUARE], [SQUARE, -SQUARE], [SQUARE, SQUARE], [-SQUARE, SQUARE]];
  return [[-ARCH.w, ARCH.low], [ARCH.w, ARCH.low], ...arc(ARCH.w, ARCH.spring, 0, Math.PI, 48)];
}

// ---- from pixels to lines

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]], len = (a: Pt) => Math.hypot(a[0], a[1]), dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]), unit = (a: Pt): Pt => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; }, dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1], cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
const turnOf = (a: Pt, b: Pt, c: Pt) => { const u = sub(b, a), v = sub(c, b); return Math.atan2(cross(u, v), dot(u, v)); };

/** Schneider's fit of cubic curves to points, sampled so that no step turns more than a few degrees. */
function curve(p: Pt[], t1: Pt, t2: Pt, err: number, out: Pt[]): void {
  const n = p.length - 1, a = p[0], b = p[n], chord = dist(a, b);
  let off = 0;
  for (const q of p) off = Math.max(off, chord > 1e-6 ? Math.abs(cross(sub(q, a), sub(b, a))) / chord : dist(q, a));
  if (n < 6 || (off < err && chord > 1)) { out.push(b); return; }
  const u = [0];
  for (let i = 1; i <= n; i++) u.push(u[i - 1] + dist(p[i], p[i - 1]));
  for (let i = 1; i <= n; i++) u[i] /= u[n];
  let split = n >> 1;
  for (let pass = 0; pass < 6; pass++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    for (let i = 0; i <= n; i++) {
      const t = u[i], s = 1 - t, b1 = 3 * t * s * s, b2 = 3 * t * t * s, A: Pt = [t1[0] * b1, t1[1] * b1], B: Pt = [t2[0] * b2, t2[1] * b2], h0 = s * s * s + b1, h1 = t * t * t + b2, r: Pt = [p[i][0] - a[0] * h0 - b[0] * h1, p[i][1] - a[1] * h0 - b[1] * h1];
      c00 += dot(A, A); c01 += dot(A, B); c11 += dot(B, B); x0 += dot(A, r); x1 += dot(B, r);
    }
    const d = c00 * c11 - c01 * c01;
    let l1 = d ? (x0 * c11 - x1 * c01) / d : 0, l2 = d ? (c00 * x1 - c01 * x0) / d : 0;
    if (l1 < chord * 0.05 || l2 < chord * 0.05 || l1 > chord * 4 || l2 > chord * 4) l1 = l2 = chord / 3;
    const c1: Pt = [a[0] + t1[0] * l1, a[1] + t1[1] * l1], c2: Pt = [b[0] + t2[0] * l2, b[1] + t2[1] * l2];
    const at = (t: number): Pt => { const s = 1 - t, k0 = s * s * s, k1 = 3 * t * s * s, k2 = 3 * t * t * s, k3 = t * t * t; return [a[0] * k0 + c1[0] * k1 + c2[0] * k2 + b[0] * k3, a[1] * k0 + c1[1] * k1 + c2[1] * k2 + b[1] * k3]; };
    let worst = 0;
    for (let i = 1; i < n; i++) { const e = dist(at(u[i]), p[i]); if (e > worst) { worst = e; split = i; } }
    if (worst < err) {
      let bend = 0;
      for (let i = 1; i < 16; i++) bend += Math.abs(turnOf(at((i - 1) / 16), at(i / 16), at((i + 1) / 16)));
      const steps = Math.max(2, Math.ceil(bend / (4 * deg)));
      for (let i = 1; i < steps; i++) out.push(at(i / steps));
      out.push(b);
      return;
    }
    // Newton's step for every parameter, then fit again.
    for (let i = 1; i < n; i++) {
      const t = u[i], s = 1 - t, q = sub(at(t), p[i]), v: Pt = [0, 1].map((k) => 3 * s * s * (c1[k] - a[k]) + 6 * s * t * (c2[k] - c1[k]) + 3 * t * t * (b[k] - c2[k])) as Pt, w: Pt = [0, 1].map((k) => 6 * s * (c2[k] - 2 * c1[k] + a[k]) + 6 * t * (b[k] - 2 * c2[k] + c1[k])) as Pt, e = dot(v, v) + dot(q, w);
      if (Math.abs(e) > 1e-9) u[i] = Math.min(1, Math.max(0, t - dot(q, v) / e));
    }
  }
  split = Math.min(Math.ceil(n * 0.75), Math.max(Math.floor(n * 0.25), split));
  const from = p[Math.max(0, split - 6)], to = p[Math.min(n, split + 6)], mid = unit(sub(from, to));
  curve(p.slice(0, split + 1), t1, mid, err, out);
  curve(p.slice(split), [-mid[0], -mid[1]], t2, err, out);
}

/** A run of pixel edges as a clean line: straight where it is straight, sharp where it turns, one curve in between. */
function clean(raw: Pt[], closed: boolean): Pt[] {
  const p: Pt[] = closed ? raw.slice(0, -1).map((q, i) => [(q[0] + raw[i + 1][0]) / 2, (q[1] + raw[i + 1][1]) / 2]) : [raw[0], ...raw.slice(0, -1).map((q, i): Pt => [(q[0] + raw[i + 1][0]) / 2, (q[1] + raw[i + 1][1]) / 2]), raw[raw.length - 1]];
  const n = p.length, at = (i: number) => closed ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i));
  const G = [0.4, 0.24, 0.06], blurred = (q: Pt[]) => q.map((_, i): Pt => [0, 1].map((k) => G[0] * q[i][k] + G[1] * (q[at(i - 1)][k] + q[at(i + 1)][k]) + G[2] * (q[at(i - 2)][k] + q[at(i + 2)][k])) as Pt), soft = blurred(p);
  const angle = (i: number, k: number) => Math.abs(turnOf(soft[at(i - k)], soft[i], soft[at(i + k)]));
  const corners: number[] = [];
  if (n > 24) for (let i = closed ? 0 : 5; i < (closed ? n : n - 5); i++) {
    const wide = angle(i, 11), near = angle(i, 5);
    if (wide < 26 * deg || near < 0.66 * wide) continue;
    let top = true;
    for (let j = -7; j <= 7; j++) { const q = at(i + j); if (q !== i && (angle(q, 5) > near || (angle(q, 5) === near && q < i))) top = false; }
    if (top) corners.push(i);
  }
  // A corner is where the lines on its two sides meet, not the pixel in between.
  const line = (i: number, s: number) => { let x = 0, y = 0, xx = 0, xy = 0, yy = 0, m = 0; for (let k = 3; k <= 12; k++) { const q = p[at(i + s * k)]; x += q[0]; y += q[1]; m++; } x /= m; y /= m; for (let k = 3; k <= 12; k++) { const q = p[at(i + s * k)]; xx += (q[0] - x) ** 2; xy += (q[0] - x) * (q[1] - y); yy += (q[1] - y) ** 2; } const a = Math.atan2(2 * xy, xx - yy) / 2; return { o: [x, y] as Pt, d: [Math.cos(a), Math.sin(a)] as Pt }; };
  const spots = corners.map((i): Pt => { const a = line(i, -1), b = line(i, 1), k = cross(a.d, b.d); if (Math.abs(k) < 0.2) return p[i]; const t = cross(sub(b.o, a.o), b.d) / k, q: Pt = [a.o[0] + a.d[0] * t, a.o[1] + a.d[1] * t]; return dist(q, p[i]) < 3.5 ? q : p[i]; });
  const ends: { i: number; q: Pt; smooth: Pt | null }[] = closed ? [] : [{ i: 0, q: p[0], smooth: null }];
  corners.forEach((i, k) => ends.push({ i, q: spots[k], smooth: null }));
  if (!closed) ends.push({ i: n - 1, q: p[n - 1], smooth: null });
  else if (ends.length < 2) for (const i of ends.length ? [(ends[0].i + (n >> 1)) % n] : [0, n >> 2, n >> 1, (3 * n) >> 2]) { const t = unit(sub(p[at(i + 6)], p[at(i - 6)])); ends.push({ i, q: soft[i], smooth: t }); }
  ends.sort((a, b) => a.i - b.i);
  const softer = blurred(blurred(soft)), out: Pt[] = [ends[0].q], count = closed ? ends.length : ends.length - 1;
  for (let k = 0; k < count; k++) {
    const a = ends[k], b = ends[(k + 1) % ends.length], to = b.i > a.i ? b.i : b.i + n, mid: Pt[] = [];
    for (let i = a.i + 1; i < to; i++) if (a.smooth || b.smooth || (dist(p[at(i)], a.q) > 5 && dist(p[at(i)], b.q) > 5)) mid.push(softer[at(i)]);
    const all = [a.q, ...mid, b.q], m = all.length - 1, far = Math.min(6, m), t1 = a.smooth ?? unit(sub(all[far], a.q)), t2 = b.smooth ? ([-b.smooth[0], -b.smooth[1]] as Pt) : unit(sub(all[m - far], b.q));
    curve(all, t1, t2, 0.72, out);
  }
  if (closed) out.pop();
  return out;
}

type Occ = { v: number };
type Face = { loops: Occ[][]; color: number };
/** Where on a face's edge: from this point, this part of the way to the next. */
type Spot = { occ: Occ; t: number };

/** The colors and the ground around them as faces of one net. Colors are numbers of the mark's, the ground is -1. */
function traced(m: Mark, grow: number): { points: Pt[]; faces: Face[]; /** How much of the logo the bolder lines and the lost specks changed, in parts of its area. */ lost: number } {
  const n = m.n, k = 1 / (n * 0.8), lab = new Int16Array(n * n), least = LEAST / (k * k);
  // Rows run up from here on.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (n - 1 - y) * n + x; lab[y * n + x] = m.field[i] <= grow ? m.label[i] : -1; }
  if (grow > 0) {
    // The lines drawn wider take the color next to them, ring by ring.
    let edge = Array.from(lab.keys()).filter((i) => lab[i] < 0 && m.field[(n - 1 - ((i / n) | 0)) * n + (i % n)] <= grow);
    while (edge.length) { const more: number[] = [], set: [number, number][] = []; for (const i of edge) { const c = [i - 1, i + 1, i - n, i + n].map((j) => lab[j] ?? -1).find((v) => v >= 0); if (c === undefined) more.push(i); else set.push([i, c]); } if (!set.length) break; for (const [i, c] of set) lab[i] = c; edge = more; }
  }
  const comp = new Int32Array(n * n);
  let sizes: number[] = [], kind: number[] = [];
  const flood = () => {
    comp.fill(-1); sizes = []; kind = [];
    const stack: number[] = [];
    for (let s = 0; s < n * n; s++) {
      if (comp[s] >= 0) continue;
      const c = sizes.length; sizes.push(0); kind.push(lab[s]); comp[s] = c; stack.push(s);
      while (stack.length) { const i = stack.pop()!, x = i % n; sizes[c]++; for (const j of [x ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) if (j >= 0 && j < n * n && comp[j] < 0 && lab[j] === lab[i]) { comp[j] = c; stack.push(j); } }
    }
  };
  // What is too small to be a piece of glass takes the color around it, the smallest first.
  for (flood(); ; flood()) {
    const small = sizes.map((s, c) => [s, c]).filter(([s]) => s < least).sort((a, b) => a[0] - b[0])[0];
    if (!small || sizes.length < 2) break;
    const near = new Map<number, number>();
    for (let i = 0; i < n * n; i++) if (comp[i] === small[1]) for (const j of [i - 1, i + 1, i - n, i + n]) if (j >= 0 && j < n * n && comp[j] !== small[1]) near.set(lab[j], (near.get(lab[j]) ?? 0) + 1);
    const to = [...near].sort((a, b) => b[1] - a[1])[0][0];
    for (let i = 0; i < n * n; i++) if (comp[i] === small[1]) lab[i] = to;
  }
  // The bolder lines made thin again: where that is not the logo any more, gaps have closed or parts are gone.
  const field = outlineField(Uint8Array.from(lab, (v) => +(v >= 0)), n), slim = -grow * 0.8;
  let lost = 0, whole = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const was = m.label[(n - 1 - y) * n + x], i = y * n + x; whole += +(was >= 0); lost += +((was >= 0) !== (lab[i] >= 0 && field[i] <= slim)); }
  // Pixel corners are (n + 1)²; an edge leaves a corner in one of four directions with a cell on its left and right.
  const M = n + 1, cell = (x: number, y: number) => (x < 0 || y < 0 || x >= n || y >= n ? -1 : comp[y * n + x]);
  const sides = (x: number, y: number, d: number): [number, number] => d === 0 ? [cell(x, y), cell(x, y - 1)] : d === 1 ? [cell(x - 1, y), cell(x, y)] : d === 2 ? [cell(x - 1, y - 1), cell(x - 1, y)] : [cell(x, y - 1), cell(x - 1, y - 1)];
  const is = (x: number, y: number, d: number) => { const [l, r] = sides(x, y, d); return l >= 0 && r >= 0 && l !== r; };
  const ways = (c: number) => [0, 1, 2, 3].filter((d) => is(c % M, (c / M) | 0, d));
  const points: Pt[] = [], nodeId = new Map<number, number>(), starts = new Map<number, { ids: number[]; end: number; dir: number; left: number }>();
  const real = (p: Pt): Pt => [(p[0] - n / 2) * k, (p[1] - n / 2) * k], idOf = (c: number) => { let v = nodeId.get(c); if (v === undefined) { v = points.length; points.push(real(meet(c))); nodeId.set(c, v); } return v; };
  const seen = new Set<number>(), rings: { ids: number[]; left: number; right: number }[] = [];
  const walk = (from: number, d0: number, closed: boolean) => {
    const raw: Pt[] = [[from % M, (from / M) | 0]], [left, right] = sides(from % M, (from / M) | 0, d0);
    let c = from, d = d0;
    for (;;) {
      seen.add(c * 4 + d); c += DX[d] + DY[d] * M; seen.add(c * 4 + ((d + 2) % 4)); raw.push([c % M, (c / M) | 0]);
      if (closed ? c === from : ways(c).length !== 2) break;
      d = ways(c).find((e) => e !== (d + 2) % 4)!;
    }
    if (!closed) { raw[0] = meet(from); raw[raw.length - 1] = meet(c); }
    const line = clean(raw, closed);
    if (closed) { const ids = line.map((p) => points.push(real(p)) - 1); rings.push({ ids, left, right }); return; }
    const ids = [idOf(from), ...line.slice(1, -1).map((p) => points.push(real(p)) - 1), idOf(c)];
    starts.set(from * 4 + d0, { ids, end: c, dir: d, left }); starts.set(c * 4 + ((d + 2) % 4), { ids: [...ids].reverse(), end: from, dir: (d0 + 2) % 4, left: right });
  };
  // Where three lines meet, the point closest to all of them: a pixel corner would put a kink in the one that goes straight on.
  const meet = (c0: number): Pt => {
    const o: Pt = [c0 % M, (c0 / M) | 0];
    let a = 0.02, b = 0, d = 0.02, e = 0, f = 0;
    for (const d0 of ways(c0)) {
      const q: Pt[] = [];
      let c = c0, w = d0;
      for (let i = 0; i < 16; i++) { const to = c + DX[w] + DY[w] * M; q.push([((c % M) + (to % M)) / 2 - o[0], (((c / M) | 0) + ((to / M) | 0)) / 2 - o[1]]); c = to; const on = ways(c); if (on.length !== 2) break; w = on.find((v) => v !== (w + 2) % 4)!; }
      const s = q.slice(3), m = s.length;
      if (m < 6) continue;
      const x = s.reduce((t, p) => t + p[0], 0) / m, y = s.reduce((t, p) => t + p[1], 0) / m, xx = s.reduce((t, p) => t + (p[0] - x) ** 2, 0), xy = s.reduce((t, p) => t + (p[0] - x) * (p[1] - y), 0), yy = s.reduce((t, p) => t + (p[1] - y) ** 2, 0), g = Math.atan2(2 * xy, xx - yy) / 2, nx = -Math.sin(g), ny = Math.cos(g), k = nx * x + ny * y;
      a += nx * nx; b += nx * ny; d += ny * ny; e += nx * k; f += ny * k;
    }
    const det = a * d - b * b, p: Pt = [(e * d - f * b) / det, (a * f - b * e) / det];
    return len(p) < 3 ? [o[0] + p[0], o[1] + p[1]] : o;
  };
  const live = Array.from({ length: M * M }, (_, c) => c).filter((c) => ways(c).length);
  for (const c of live) if (ways(c).length !== 2) for (const d of ways(c)) if (!seen.has(c * 4 + d)) walk(c, d, false);
  for (const c of live) for (const d of ways(c)) if (!seen.has(c * 4 + d)) walk(c, d, true);
  const loops = new Map<number, number[][]>(), put = (c: number, ids: number[]) => { const l = loops.get(c); if (l) l.push(ids); else loops.set(c, [ids]); }, used = new Set<number>();
  for (const r of rings) { put(r.left, r.ids); put(r.right, [...r.ids].reverse()); }
  for (const key of starts.keys()) {
    if (used.has(key)) continue;
    const ids: number[] = [], left = starts.get(key)!.left;
    for (let at = key; !used.has(at); ) {
      used.add(at);
      const s = starts.get(at)!; ids.push(...s.ids.slice(0, -1));
      const x = s.end % M, y = (s.end / M) | 0, next = [(s.dir + 1) % 4, s.dir, (s.dir + 3) % 4].find((d) => is(x, y, d) && sides(x, y, d)[0] === left)!;
      at = s.end * 4 + next;
    }
    put(left, ids);
  }
  return { lost: lost / Math.max(1, whole), points, faces: [...loops].map(([c, l]) => ({ color: kind[c], loops: l.map((ids) => ids.map((v) => ({ v }))) })) };
}

// ---- the glazier

const areaOf = (P: Pt[], l: Occ[]) => l.reduce((s, o, i) => s + cross(P[o.v], P[l[(i + 1) % l.length].v]), 0) / 2;
const wideOf = (P: Pt[], l: Occ[]) => (2 * Math.abs(areaOf(P, l))) / l.reduce((s, o, i) => s + dist(P[o.v], P[l[(i + 1) % l.length].v]), 0);
const inside = (P: Pt[], l: { v: number }[], [x, y]: Pt) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = P[l[i].v], b = P[l[j].v]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

type Net = { P: Pt[]; faces: Face[] };
type Cut = { a: Spot; b: Spot; cost: number };

function reader({ P, faces }: Net, f: Face) {
  const where = new Map<Occ, [number, number]>();
  f.loops.forEach((l, k) => l.forEach((o, i) => where.set(o, [k, i])));
  const next = (o: Occ) => { const [k, i] = where.get(o)!; return f.loops[k][(i + 1) % f.loops[k].length]; }, prev = (o: Occ) => { const [k, i] = where.get(o)!; return f.loops[k][(i + f.loops[k].length - 1) % f.loops[k].length]; };
  const pos = (s: Spot): Pt => { const a = P[s.occ.v]; if (!s.t) return a; const b = P[next(s.occ).v]; return [a[0] + (b[0] - a[0]) * s.t, a[1] + (b[1] - a[1]) * s.t]; };
  /** From the way on along the outline, turning left through the glass, to the way back. */
  const wedge = (s: Spot) => { const p = pos(s), out = sub(P[next(s.occ).v], p), back = sub(P[s.t ? s.occ.v : prev(s.occ).v], p), a = Math.atan2(out[1], out[0]); let w = Math.atan2(back[1], back[0]) - a; while (w <= 1e-9) w += TAU; return { a, w }; };
  const turn = (o: Occ) => turnOf(P[prev(o).v], P[o.v], P[next(o).v]);
  const ray = (s: Spot, d: Pt): { spot: Spot; far: number } | null => {
    const p = pos(s), skip = s.t ? [s.occ] : [s.occ, prev(s.occ)];
    let best: { spot: Spot; far: number } | null = null;
    for (const l of f.loops) for (let i = 0; i < l.length; i++) {
      if (skip.includes(l[i])) continue;
      const a = P[l[i].v], e = sub(P[l[(i + 1) % l.length].v], a), k = cross(d, e);
      if (Math.abs(k) < 1e-12) continue;
      const r = sub(a, p), far = cross(r, e) / k, t = cross(r, d) / k;
      if (far > 1e-7 && t >= -1e-9 && t < 1 - 1e-9 && (!best || far < best.far)) best = { spot: { occ: l[i], t: Math.max(0, t) }, far };
    }
    return best;
  };
  /** The directions of the lead on the other side of a point: a cut that goes on from one of them reads as one line. */
  const beyond = (v: number, own: Occ) => { const out: Pt[] = [], n = next(own).v, b = prev(own).v; for (const g of faces) for (const l of g.loops) for (let i = 0; i < l.length; i++) if (l[i].v === v) { const w = l[(i + 1) % l.length].v; if (w !== n && w !== b) out.push(unit(sub(P[w], P[v]))); } return out; };
  return { pos, next, prev, wedge, turn, ray, where, beyond };
}

/** What a cut from `a` to `b` would cost, or null when a glazier would not make it. */
function weigh(net: Net, f: Face, R: ReturnType<typeof reader>, a: Spot, b: Spot, far: number, mode: "need" | "more", force = false): number | null {
  const { P } = net, p = R.pos(a), q = R.pos(b), d = unit(sub(q, p)), wa = R.wedge(a), wb = R.wedge(b), off = (w: { a: number; w: number }, x: number, y: number) => { let v = Math.atan2(y, x) - w.a; while (v < 0) v += TAU; while (v >= TAU) v -= TAU; return v; };
  const a1 = off(wa, d[0], d[1]), a2 = wa.w - a1, b1 = off(wb, -d[0], -d[1]), b2 = wb.w - b1, least = Math.min(a1, a2, b1, b2);
  if (a2 <= 0.02 || b2 <= 0.02 || least < 0.02 || (least < 24 * deg && !force)) return null;
  let cost = 0;
  for (const v of [a1, a2, b1, b2]) { if (v < 65 * deg) cost += 1.1 * (1 - v / (65 * deg)) ** 1.5 + (v < 38 * deg ? 0.5 : 0); if (v > Math.PI + 0.15) cost += 0.55 * (v - Math.PI); }
  if (f.color < 0) {
    // On the ground the lines run out from the logo, or around it.
    const m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], r = unit(m), s = cross(d, r) ** 2;
    cost += (mode === "need" ? s : 2.4 * s * (1 - s)) * 0.55 * Math.min(1, len(m) / 0.3);
  }
  for (const [o, w, way] of [[a, wa, d], [b, wb, [-d[0], -d[1]]]] as [Spot, { w: number }, Pt][]) {
    if (o.t) { if (mode === "need") cost += 0.06; continue; }
    if (w.w > Math.PI + SHARP) cost -= 0.3;
    if (R.beyond(o.occ.v, o.occ).some((x) => dot(x, way) < -0.985)) cost -= 0.28;
    else {
      // Going straight on from an edge of the shape itself.
      const n = unit(sub(P[R.next(o.occ).v], P[o.occ.v])), b = unit(sub(P[R.prev(o.occ).v], P[o.occ.v]));
      if (dot(n, way) < -0.998 || dot(b, way) < -0.998) cost -= 0.2;
    }
  }
  // Too close past a corner leaves a neck that breaks.
  for (const l of f.loops) for (const o of l) { const v = sub(P[o.v], p), t = dot(v, d); if (t > 0.05 && t < far - 0.05) { const h = Math.abs(cross(v, d)); if (h < 0.06) cost += (0.06 - h) * 9; } }
  const [la, ia] = R.where.get(a.occ)!, [lb, ib] = R.where.get(b.occ)!;
  if (la !== lb) return cost + far * (mode === "need" ? 1 : 0.4);
  const L = f.loops[la], one: Pt[] = [p], two: Pt[] = [q];
  for (let i = (ia + 1) % L.length; ; i = (i + 1) % L.length) { one.push(P[L[i].v]); if (i === ib) break; }
  if (b.t) one.push(q);
  for (let i = (ib + 1) % L.length; ; i = (i + 1) % L.length) { two.push(P[L[i].v]); if (i === ia) break; }
  if (a.t) two.push(p);
  const both = [one, two].map((l) => { let s = 0, r = 0; l.forEach((x, i) => { const y = l[(i + 1) % l.length]; s += cross(x, y) / 2; r += dist(x, y); }); return { s, w: (2 * s) / r }; });
  if (both.some((x) => x.s < LEAST) || (!force && both.some((x) => x.w < THIN))) return null;
  const all = both[0].s + both[1].s, small = Math.min(both[0].s, both[1].s);
  cost += Math.max(0, 1 - small / (LEAST * 3)) * 0.5;
  return mode === "need" ? cost + far : cost + (1 - (2 * small) / all) * 1.1 + (far / Math.sqrt(all)) * 0.55;
}

function vertex(net: Net, R: ReturnType<typeof reader>, s: Spot): Occ {
  if (!s.t) return s.occ;
  const u = s.occ.v, w = R.next(s.occ).v, v = net.P.push(R.pos(s)) - 1;
  let mine: Occ | null = null;
  for (const f of net.faces) for (const l of f.loops) for (let i = 0; i < l.length; i++) {
    const a = l[i], b = l[(i + 1) % l.length];
    if (!((a.v === u && b.v === w) || (a.v === w && b.v === u))) continue;
    const o = { v }; l.splice(i + 1, 0, o); if (a === s.occ) mine = o; i++;
  }
  return mine!;
}

function apply(net: Net, f: Face, c: Cut) {
  const a = vertex(net, reader(net, f), c.a), b = vertex(net, reader(net, f), c.b);
  const la = f.loops.findIndex((l) => l.includes(a)), lb = f.loops.findIndex((l) => l.includes(b)), A = f.loops[la], B = f.loops[lb], from = (l: Occ[], o: Occ) => { const i = l.indexOf(o); return [...l.slice(i), ...l.slice(0, i)]; };
  if (la !== lb) { f.loops = [[...from(A, a), { v: a.v }, ...from(B, b), { v: b.v }], ...f.loops.filter((l) => l !== A && l !== B)]; return; }
  const L = from(A, a), i = L.indexOf(b), one = L.slice(0, i + 1), two = [{ v: b.v }, ...L.slice(i + 1), { v: a.v }], rest = f.loops.filter((l) => l !== A), hold = rest.map((l) => inside(net.P, one, net.P[l[0].v]));
  f.loops = [one, ...rest.filter((_, k) => hold[k])];
  net.faces.push({ color: f.color, loops: [two, ...rest.filter((_, k) => !hold[k])] });
}

/** The points a cut has to start from: tight inside corners, and wide inside curves in even steps. */
function needsOf(net: Net, f: Face, R: ReturnType<typeof reader>): { occ: Occ; bad: number }[] {
  const out: { occ: Occ; bad: number }[] = [];
  for (const l of f.loops) {
    const t = l.map((o) => R.turn(o)), n = l.length, bent = t.map((v, i) => v < 0.02 && v > -SHARP && dist(net.P[l[i].v], net.P[l[(i + 1) % n].v]) < 0.16), start = bent.findIndex((v, i) => !v || t[(i + n - 1) % n] <= -SHARP);
    t.forEach((v, i) => { if (v <= -SHARP) out.push({ occ: l[i], bad: 10 - v }); });
    if (start < 0) {
      // A whole round hole: six ways out, the first straight up.
      const c: Pt = [l.reduce((s, o) => s + net.P[o.v][0], 0) / n, l.reduce((s, o) => s + net.P[o.v][1], 0) / n], up = l.reduce((b, o) => (net.P[o.v][1] - Math.abs(net.P[o.v][0] - c[0]) > net.P[b.v][1] - Math.abs(net.P[b.v][0] - c[0]) ? o : b), l[0]);
      out.push({ occ: up, bad: 8 });
      continue;
    }
    for (let k = 0; k < n; ) {
      if (!bent[(start + k) % n]) { k++; continue; }
      let sum = 0, e = k;
      while (e < n && bent[(start + e) % n]) sum -= t[(start + e++) % n];
      if (sum > BEND) {
        const parts = Math.ceil(sum / BEND), goal = (sum * Math.ceil((parts - 1) / 2)) / parts;
        let s = 0, j = k;
        while (j < e - 1 && s - t[(start + j) % n] / 2 < goal) s -= t[(start + j++) % n];
        out.push({ occ: l[(start + j) % n], bad: sum });
      }
      k = e;
    }
  }
  return out.sort((a, b) => b.bad - a.bad);
}

/** The points on a face worth cutting to: its corners, and where lead already arrives from the other side. */
function specials(net: Net, f: Face, R: ReturnType<typeof reader>, joints: Set<number>): Occ[] { return f.loops.flat().filter((o) => joints.has(o.v) || Math.abs(R.turn(o)) > 0.35); }
function jointsOf(net: Net): Set<number> { const near = new Map<number, Set<number>>(); for (const f of net.faces) for (const l of f.loops) l.forEach((o, i) => { const s = near.get(o.v) ?? new Set(); s.add(l[(i + 1) % l.length].v); s.add(l[(i + l.length - 1) % l.length].v); near.set(o.v, s); }); return new Set([...near].filter(([, s]) => s.size > 2).map(([v]) => v)); }

function bestFrom(net: Net, f: Face, R: ReturnType<typeof reader>, a: Spot, to: Occ[], mode: "need" | "more", force: boolean, best: Cut | null): Cut | null {
  const p = R.pos(a), w = R.wedge(a), ways: Pt[] = [], add = (v: number) => { if (v > 0.03 && v < w.w - 0.03) ways.push([Math.cos(w.a + v), Math.sin(w.a + v)]); };
  if (mode === "need") for (let v = 15 * deg; v < w.w; v += 7.5 * deg) add(v);
  add(Math.PI); add(w.w - Math.PI); add(w.w / 2); add(w.w / 2 + 10 * deg); add(w.w / 2 - 10 * deg);
  for (const d of ways) { const h = R.ray(a, d); if (!h) continue; const c = weigh(net, f, R, a, h.spot, h.far, mode, force); if (c !== null && (!best || c < best.cost)) best = { a, b: h.spot, cost: c }; }
  for (const o of to) {
    const q = net.P[o.v], far = dist(p, q);
    if (far < 0.03 || o === a.occ) continue;
    const h = R.ray(a, unit(sub(q, p)));
    if (!h || h.far < far - 1e-6) continue;
    const c = weigh(net, f, R, a, { occ: o, t: 0 }, far, mode, force);
    if (c !== null && c - 0.08 < (best?.cost ?? Infinity)) best = { a, b: { occ: o, t: 0 }, cost: c - 0.08 };
  }
  return best;
}

/** How many pieces to aim for; a logo that needs more to be cut at all gets more. */
export const PIECES = { min: 16, start: 40, max: 90 } as const;

/** More pieces than this, or this much of the logo closed up by its lead, and it is no window any more. */
const MOST = 120, BLURRED = 0.15;

/** Light tints of the logo's own colors for the ground, the palest first. A pale logo stands on the kit's darker colors instead. */
export function groundOf(colors: string[], kit: string[] = []): string[] {
  const pale = (c: string, k: number) => rgbToHex(hexToRgb(c).map((v) => Math.round(v + (255 - v) * k)) as [number, number, number]);
  const light = (c: string) => luminance(hexToRgb(c));
  if (colors.every((c) => light(c) > 0.62)) {
    const deep = kit.filter((c) => light(c) < 0.3).slice(0, 2);
    return (deep.length ? deep : ["#23518F"]).flatMap((c) => [pale(c, light(c) < 0.02 ? 0.3 : 0), pale(c, 0.16), pale(c, 0.42)]);
  }
  return ["#F4FAFF", ...colors.slice(0, 3).flatMap((c) => [pale(c, 0.66), pale(c, 0.82)])];
}

/** `ground`: colors for the pieces around the logo. Null when there is no logo, or none that can be cut. */
export function glassOf(mark: Mark, frame: Frame = "arch", want: number = PIECES.start, ground: string[] = groundOf(mark.colors)): Glass | null {
  const grow = Math.max(0, (NARROW - mark.stroke) / 2), { points: P, faces, lost } = traced(mark, grow), rim = rimOf(frame);
  if (!faces.some((f) => f.color >= 0) || lost > BLURRED) return null;
  const outer = faces.reduce((a, f) => (f.color < 0 && f.loops.reduce((s, l) => s + areaOf(P, l), 0) < 0 ? f : a), faces[0]), base = P.length;
  P.push(...rim.map((p): Pt => [...p]));
  outer.loops.unshift(rim.map((_, i) => ({ v: base + i })));
  const net: Net = { P, faces }, given = new Set<Occ>();
  for (let guard = 0; guard < 400; guard++) {
    if (net.faces.length > MOST) return null;
    const joints = jointsOf(net);
    let done = true;
    for (const f of net.faces) {
      const R = reader(net, f), need = needsOf(net, f, R).find((x) => !given.has(x.occ));
      if (!need) continue;
      const to = specials(net, f, R, joints), a = { occ: need.occ, t: 0 }, cut = bestFrom(net, f, R, a, to, "need", false, null) ?? (f.loops.length > 1 ? bestFrom(net, f, R, a, to, "need", true, null) : null);
      if (cut) { apply(net, f, cut); done = false; break; }
      given.add(need.occ);
    }
    if (done) break;
  }
  if (net.faces.some((f) => f.loops.length > 1)) return null;
  const full = new Set<Face>();
  while (net.faces.length < want) {
    const f = net.faces.filter((x) => !full.has(x) && x.loops.length === 1).map((x) => [areaOf(P, x.loops[0]) * (x.color < 0 ? 1 : 1.5), x] as const).sort((a, b) => b[0] - a[0])[0]?.[1];
    if (!f) break;
    const R = reader(net, f), to = specials(net, f, R, jointsOf(net)), l = f.loops[0], round = l.reduce((s, o) => s + dist(P[o.v], P[R.next(o).v]), 0), from: Spot[] = to.map((occ) => ({ occ, t: 0 }));
    let run = 0, next = round / 40;
    for (const o of l) { const d = dist(P[o.v], P[R.next(o).v]); while (next < run + d) { from.push({ occ: o, t: Math.max(0.001, Math.min(0.999, (next - run) / d)) }); next += round / 20; } run += d; }
    let cut: Cut | null = null;
    for (const a of from) cut = bestFrom(net, f, R, a, to, "more", false, cut);
    if (cut) apply(net, f, cut); else full.add(f);
  }

  const shapes = net.faces.filter((f) => f.loops.length === 1).map((f) => ({ f, ids: f.loops[0].map((o) => o.v), ...poleOf(P, f.loops[0]) }));
  // The logo's pieces get the first numbers, then the ground, clockwise from the top.
  const clock = (p: Pt) => (Math.atan2(p[0], p[1]) + TAU) % TAU;
  shapes.sort((a, b) => +(a.f.color < 0) - +(b.f.color < 0) || (a.f.color < 0 ? clock(a.at) - clock(b.at) : a.f.color - b.f.color || b.at[1] - a.at[1]));
  const edges = new Map<string, number>(), near = shapes.map(() => new Set<number>()), lead: [number, number][] = [];
  shapes.forEach((s, k) => s.ids.forEach((v, i) => { const w = s.ids[(i + 1) % s.ids.length], key = v < w ? `${v},${w}` : `${w},${v}`, had = edges.get(key); if (had === undefined) { edges.set(key, k); lead.push([v, w]); } else if (had !== k) { near[k].add(had); near[had].add(k); } }));
  const tint: number[] = [], load = ground.map(() => 0);
  shapes.forEach((s, k) => { if (s.f.color >= 0) { tint[k] = -1; return; } const taken = new Set([...near[k]].map((j) => tint[j])), free = ground.map((_, c) => c).filter((c) => !taken.has(c)), c = (free.length ? free : ground.map((_, c) => c)).reduce((a, b) => (load[b] < load[a] ? b : a)); tint[k] = c; load[c] += areaOf(P, s.f.loops[0]); });
  return { frame, points: P, rim, lead, bolder: grow > 0.002, pieces: shapes.map((s, k) => ({ no: k + 1, loop: s.ids, color: s.f.color < 0 ? ground[tint[k]] : mark.colors[s.f.color], ground: s.f.color < 0, area: areaOf(P, s.f.loops[0]), at: s.at, room: s.room })) };
}

/** The point of a piece farthest from its edge. */
function poleOf(P: Pt[], l: Occ[]): { at: Pt; room: number } {
  const xs = l.map((o) => P[o.v][0]), ys = l.map((o) => P[o.v][1]), depth = (q: Pt) => { let d = Infinity; for (let i = 0; i < l.length; i++) { const a = P[l[i].v], e = sub(P[l[(i + 1) % l.length].v], a), t = Math.min(1, Math.max(0, dot(sub(q, a), e) / (dot(e, e) || 1))); d = Math.min(d, Math.hypot(q[0] - a[0] - e[0] * t, q[1] - a[1] - e[1] * t)); } return inside(P, l, q) ? d : -d; };
  let at: Pt = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], step = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2, room = depth(at);
  for (let pass = 0; pass < 7; pass++, step /= pass === 1 ? 6 : 2.5) { const c = at; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const q: Pt = [c[0] + (i * step) / 6, c[1] + (j * step) / 6], d = depth(q); if (d > room) { room = d; at = q; } } }
  return { at, room };
}
/** Which piece a point of the window lies in, or -1. */
export const pieceAt = (g: Glass, p: Pt) => g.pieces.findIndex((x) => inside(g.points, x.loop.map((v) => ({ v })), p));

// ---- the sun

/** The window's middle is `sill` above the floor plus half its height. The room has x right, y up from the floor, z into the room, in logo lengths. */
export type Room = { /** Height of the logo's middle above the floor. */ up: number; /** The side wall: where it stands on the floor at z = 0, and how far it leans away from straight ahead, in radians. */ wall: { x: number; turn: number } };
export type V3 = [number, number, number];
/** From when to when the sun stands in front of the window. */
export const HOURS = { min: 7, start: 9, max: 17 } as const;
/** The way sunlight travels at an hour of the day, for a window that looks south at 40° north in early spring. */
export function sunAt(hour: number): V3 {
  const lat = 40 * deg, dec = -6 * deg, h = (hour - 12) * 15 * deg, up = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h), west = Math.cos(dec) * Math.sin(h), south = Math.sin(lat) * Math.cos(dec) * Math.cos(h) - Math.cos(lat) * Math.sin(dec);
  // Facing a south window from inside, west is on the right, so the morning's light falls to the right.
  return [-west, -up, south];
}
/** Where the light through a point of the window lands: the floor, or the side wall if that is in the way first. */
export function landsAt(room: Room, sun: V3, [x, y]: Pt): { on: "floor" | "wall"; at: V3 } {
  const from: V3 = [x, y + room.up, 0], down = from[1] / -sun[1], go = (t: number): V3 => [from[0] + sun[0] * t, from[1] + sun[1] * t, sun[2] * t], n = wallNormal(room), toWall = (room.wall.x * n[0] - (from[0] * n[0] + from[2] * n[2])) / (sun[0] * n[0] + sun[2] * n[2]);
  return toWall > 0 && toWall < down ? { on: "wall", at: go(toWall) } : { on: "floor", at: go(down) };
}
/** Out of the wall, towards the window's light. */
export const wallNormal = (r: Room): V3 => [-Math.cos(r.wall.turn), 0, Math.sin(r.wall.turn)];

// ---- the pattern on paper, in mm, y down

/** How long the window's longer side is, in inches. */
export const SIZES = [12, 18, 24] as const;
export type Size = (typeof SIZES)[number];
export const PAPERS = { letter: { w: 215.9, h: 279.4, name: "US Letter" }, a4: { ...A4, name: "A4" } } as const;
export type Paper = keyof typeof PAPERS;
const INCH = 25.4;
/** The lines are as wide as the heart of the lead that ends up between two pieces: 1/16 inch. */
export const HEART = INCH / 16;

export type Sheet = { w: number; h: number; name: string; pieces: { no: number; loop: Pt[]; color: string; /** The middle of its number, and how tall that is. */ at: Pt; text: number; /** Its width and height, from the middle of the lines. */ w: number; h: number }[] };
/** The window in mm. The sheet ends at the middle of the outer line. */
export function sheetOf(g: Glass, size: Size, title: string): Sheet {
  const [x0, y0, x1, y1] = BOX[g.frame], k = (size * INCH) / Math.max(x1 - x0, y1 - y0), mm = ([x, y]: Pt): Pt => [(x - x0) * k, (y1 - y) * k];
  return {
    w: (x1 - x0) * k, h: (y1 - y0) * k, name: ascii(title).trim().slice(0, 40) || "Logo",
    pieces: g.pieces.map((p) => {
      const loop = p.loop.map((v) => mm(g.points[v])), xs = loop.map((q) => q[0]), ys = loop.map((q) => q[1]), digits = String(p.no).length;
      // The number's box, as wide as Helvetica draws it, stays inside the largest circle the piece holds.
      return { no: p.no, loop, color: p.color, at: mm(p.at), text: Math.min(9, (1.8 * (p.room * k - HEART / 2)) / Math.hypot(0.556 * digits, 0.72)), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }),
  };
}

const n2 = (v: number) => String(Math.round(v * 100) / 100);
/** The glass's color, light enough on paper to read a number on. */
const tint = (c: string) => hexToRgb(c).map((v) => Math.round(255 - (255 - v) * 0.3));
/** To the nearest sixteenth of an inch, the way a ruler says it. */
export function inches(mm: number): string {
  const all = Math.round((mm / INCH) * 16), whole = Math.floor(all / 16);
  let a = all % 16, b = 16;
  if (!a) return String(whole);
  while (a % 2 === 0) { a /= 2; b /= 2; }
  return `${whole ? `${whole} ` : ""}${a}/${b}`;
}

/** The pattern as one drawing at its true size, a path and a number to a piece. */
export function patternSvg(s: Sheet): string {
  const e = HEART / 2, W = n2(s.w + HEART), H = n2(s.h + HEART);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="${n2(-e)} ${n2(-e)} ${W} ${H}">
<title>${s.name.replace(/[<>&"]/g, "")} window, cutting pattern in mm</title>
<g stroke="#14161C" stroke-width="${n2(HEART)}" stroke-linejoin="round">
${s.pieces.map((p) => `<path id="piece-${p.no}" fill="${rgbToHex(tint(p.color) as [number, number, number])}" d="M${p.loop.map((q) => q.map(n2).join(" ")).join("L")}Z"/>`).join("\n")}
</g>
<g fill="#14161C" font-family="Helvetica, Arial, sans-serif" text-anchor="middle">
${s.pieces.map((p) => `<text x="${n2(p.at[0])}" y="${n2(p.at[1] + p.text * 0.36)}" font-size="${n2(p.text)}">${p.no}</text>`).join("\n")}
</g>
</svg>
`;
}

/** The edge a home printer leaves blank, a wider one below for the page's own line, and how far two pages overlap. */
const EDGE = 10, FOOT = 17, LAP = 12;
/** The part of the sheet every page shows, the pages upright or on their side, whichever needs fewer. */
export function tilesOf(s: Sheet, paper: Paper): { w: number; h: number; aw: number; ah: number; pages: { col: number; row: number; x: number; y: number }[] } {
  const { w: a, h: b } = PAPERS[paper], W = s.w + HEART, H = s.h + HEART;
  const [up, side] = [[a, b], [b, a]].map(([w, h]) => {
    const aw = w - EDGE * 2, ah = h - EDGE - FOOT, count = (l: number, r: number) => (l <= r ? 1 : Math.ceil((l - LAP) / (r - LAP))), cols = count(W, aw), rows = count(H, ah), dx = aw - LAP, dy = ah - LAP;
    // What the pages have to spare goes evenly around the window.
    const ox = -HEART / 2 - (cols * dx + LAP - W) / 2, oy = -HEART / 2 - (rows * dy + LAP - H) / 2;
    return { w, h, aw, ah, pages: Array.from({ length: cols * rows }, (_, i) => ({ col: i % cols, row: Math.floor(i / cols), x: ox + (i % cols) * dx, y: oy + Math.floor(i / cols) * dy })) };
  });
  return side.pages.length < up.pages.length ? side : up;
}

/** The pattern at its true size over as many pages as it takes, and a first page that lists the pieces. */
export function patternPdf(s: Sheet, paper: Paper): Uint8Array {
  const t = tilesOf(s, paper), metric = paper === "a4", ink = "0.08 0.09 0.11", soft = "0.32 0.34 0.38", rgb = (c: string) => tint(c).map((v) => n2(v / 255)).join(" "), size = (w: number, h: number) => (metric ? `${Math.round(w)} x ${Math.round(h)} mm` : `${inches(w)} x ${inches(h)} in`);
  const path = (l: Pt[]) => `${l.map((q, i) => `${n2(q[0])} ${n2(q[1])} ${i ? "l" : "m"}`).join(" ")} h`;
  const art = s.pieces.map((p) => `${rgb(p.color)} rg ${path(p.loop)} f`).join("\n") + `\n${ink} RG ${n2(HEART)} w 1 j\n` + s.pieces.map((p) => `${path(p.loop)} S`).join("\n") + "\n" + s.pieces.map((p) => pdfText(p.at[0] - String(p.no).length * 0.278 * p.text, p.at[1] + p.text * 0.36, p.text, String(p.no), ink)).join("\n");
  const bar = metric ? 50 : 2 * INCH, page = PAPERS[paper], out: { w: number; h: number; body: string }[] = [], per = 3 * 38;
  for (let from = 0; from < s.pieces.length; from += per) {
    const b = [pdfText(EDGE + 4, 24, 8, `${s.name}${from ? ", more pieces" : ""}`, ink, true)];
    if (!from) [`${size(s.w, s.h)}, ${s.pieces.length} pieces, on ${t.pages.length} ${t.pages.length > 1 ? "pages" : "page"} of ${page.name}. Print at 100%, not "fit to page".`, "Every line is 1/16 in (1.6 mm) wide, the room the lead takes. Cut each piece along the inside of its line.", "Sizes below are width x height, from the middle of the lines."].forEach((l, i) => b.push(pdfText(EDGE + 4, 32 + i * 5, 3.5, l, soft)));
    s.pieces.slice(from, from + per).forEach((p, i) => {
      const x = EDGE + 4 + Math.floor(i / 38) * 63, y = 53 + (i % 38) * 5.6;
      b.push(`${rgb(p.color)} rg 0.45 G 0.15 w ${n2(x)} ${n2(y - 3.4)} 5 4.2 re B`, pdfText(x + 7, y, 3.6, String(p.no), ink, true), pdfText(x + 16, y, 3.6, size(p.w, p.h), soft));
    });
    out.push({ w: page.w, h: page.h, body: b.join("\n") });
  }
  t.pages.forEach((pg, i) => {
    const m = EDGE, { aw, ah } = t, b = [`q ${m} ${m} ${n2(aw)} ${n2(ah)} re W n 1 0 0 1 ${n2(m - pg.x)} ${n2(m - pg.y)} cm ${art} Q`, "0.15 w 0 G"];
    for (const [x, y, sx, sy] of [[m, m, -1, -1], [m + aw, m, 1, -1], [m, m + ah, -1, 1], [m + aw, m + ah, 1, 1]]) b.push(`${n2(x + sx * 1.5)} ${n2(y)} m ${n2(x + sx * 6.5)} ${n2(y)} l S ${n2(x)} ${n2(y + sy * 1.5)} m ${n2(x)} ${n2(y + sy * 6.5)} l S`);
    // Where this page lies on the one before it.
    b.push("[1.5 1.5] 0 d 0.5 G");
    if (pg.col) b.push(`${m + LAP} ${m} m ${m + LAP} ${n2(m + ah)} l S`);
    if (pg.row) b.push(`${m} ${m + LAP} m ${n2(m + aw)} ${m + LAP} l S`);
    const y = t.h - 6.5, right = m + aw - 8;
    b.push(`[] 0 d ${ink} RG 0.3 w ${n2(right - bar)} ${n2(y)} m ${n2(right)} ${n2(y)} l S ${n2(right - bar)} ${n2(y - 1.5)} m ${n2(right - bar)} ${n2(y + 1.5)} l S ${n2(right)} ${n2(y - 1.5)} m ${n2(right)} ${n2(y + 1.5)} l S`, pdfText(right - bar + 1, y - 1.2, 2.8, metric ? "This bar is 50 mm" : "This bar is 2 in", soft));
    b.push(pdfText(m + 8, y - 1.2, 2.8, t.pages.length > 1 ? `Page ${i + 1} of ${t.pages.length}: row ${pg.row + 1}, column ${pg.col + 1}` : `${s.name}, ${size(s.w, s.h)}`, ink, true));
    if (pg.col || pg.row) b.push(pdfText(m + 8, y + 2.4, 2.6, `Trim the ${pg.col && pg.row ? "left and top edges" : pg.col ? "left edge" : "top edge"} at the marks and match ${pg.col && pg.row ? "both pages" : pg.col ? "the page on the left" : "the page above"} up to the dashed line.`, soft));
    out.push({ w: t.w, h: t.h, body: b.join("\n") });
  });
  return pdfFile(out);
}

// ---- the day on the page, and the link

/** From when to when the light falls into the part of the room the page shows. */
export const DAY = { min: 7.5, start: 10.5, max: 15.25 } as const;
/** How an hour reads on a clock, to five minutes. */
export function clock(hour: number): string { const m = Math.round(hour * 12) * 5, h = Math.floor(m / 60); return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; }

/**
 * An uploaded logo travels in the link as the outlines it was cut along: a small picture would come back with steps in its
 * edges, and every step would ask for a cut. Name, colors, for every color its loops as steps of a
 * thousandth, and the kit's colors, which a pale logo needs for the glass around it.
 */
const MARK = "g1.", FINE = 1000, ROOMY = 1 << 16;
export function packMark(g: Glass, name: string, kit: string[] = []): string {
  const colors = [...new Set(g.pieces.filter((p) => !p.ground).map((p) => p.color))];
  const loops = colors.map((c) => {
    // What two pieces of one color share is a cut, not an outline.
    const next = new Map<number, number[]>(), on = new Set<string>(), mine = g.pieces.filter((p) => !p.ground && p.color === c), out: number[][] = [];
    for (const p of mine) p.loop.forEach((v, i) => on.add(`${v}>${p.loop[(i + 1) % p.loop.length]}`));
    for (const e of on) { const [v, w] = e.split(">").map(Number); if (!on.has(`${w}>${v}`)) next.set(v, [...(next.get(v) ?? []), w]); }
    for (const from of next.keys()) while (next.get(from)!.length) {
      const ids = [from];
      for (let v = next.get(from)!.pop()!; v !== from; v = next.get(v)!.pop()!) ids.push(v);
      let x = 0, y = 0;
      out.push(simplify(ids.map((v) => ({ x: g.points[v][0], y: g.points[v][1] })), 0.8 / FINE).flatMap((p) => { const u = Math.round(p.x * FINE), v = Math.round(p.y * FINE), d = [u - x, v - y]; x = u; y = v; return d; }));
    }
    return out;
  });
  return MARK + to64(deflateSync(strToU8(JSON.stringify([name, colors, loops, kit.slice(0, 8)])), { level: 9 }));
}
/** The logo out of a link as a drawing, or null when the link is not whole. */
export function unpackMark(packed: string): { name: string; svg: string; kit: string[] } | null {
  try {
    if (!packed.startsWith(MARK)) return null;
    const [name, colors, loops, kit] = JSON.parse(strFromU8(inflateSync(from64(packed.slice(MARK.length)), { out: new Uint8Array(ROOMY) }))) as [unknown, unknown[], number[][][], unknown[]];
    if (!colors.length || colors.length > 8 || !colors.every(isHex) || loops.length !== colors.length || !kit.every(isHex)) return null;
    const paths = loops.map((of, c) => {
      const d = of.map((l) => { let x = 0, y = 0; if (l.length < 6 || l.length % 2 || !l.every((v) => Number.isInteger(v) && Math.abs(v) <= 2 * FINE)) throw new Error("bent"); return `M${Array.from({ length: l.length / 2 }, (_, i) => `${(x += l[2 * i])} ${-(y += l[2 * i + 1])}`).join("L")}Z`; });
      return `<path fill="${colors[c]}" fill-rule="evenodd" d="${d.join("")}"/>`;
    });
    return { name: cleanWords(name, 40) || "Logo", kit: kit.slice(0, 8) as string[], svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="-600 -600 1200 1200">${paths.join("")}</svg>` };
  } catch { return null; }
}

export type Setup = { frame: Frame; pieces: number; hour: number };
export function glassLink(origin: string, kit: { id: string } | { packed: string }, s: Setup): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), frame: s.frame, pieces: String(s.pieces), at: String(Math.round(s.hour * 100) / 100) });
  return `${origin}/glass?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readGlassLink(search: string, hash: string): Setup & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), num = (k: string, min: number, max: number, or: number) => { const v = parseFloat(q.get(k) ?? ""); return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : or; };
  return { kit: q.get("kit"), packed: hash.replace(/^#/, "") || null, frame: FRAMES.find((f) => f === q.get("frame")) ?? "arch", pieces: Math.round(num("pieces", PIECES.min, PIECES.max, PIECES.start)), hour: num("at", DAY.min, DAY.max, DAY.start) };
}
