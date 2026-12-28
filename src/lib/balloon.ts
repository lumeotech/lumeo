import { blur } from "./cast.ts";
import type { Mark } from "./logo-mark.ts";

/**
 * /balloon: a logo as a foil balloon. Two flat sheets of foil are welded together a little inside the logo's outline
 * and filled with air. Foil hardly stretches, so when the middle rises the edge has to come in, and the foil that is
 * then too long along the weld folds up: the wrinkles are the simulation's, nothing is painted on. Position based
 * dynamics with a fixed step and no clock, so the same air always gives the same balloon.
 * The logo's longer side is 1, x right, y up, z towards the viewer. Pure, no browser.
 */

/** The flat pattern: front sheet first, then the back sheet's own vertices, then the edge of the weld. */
export type Pattern = {
  /** Vertices of one sheet, and of everything. */
  n: number;
  all: number;
  /** Where each vertex lies on the flat logo. */
  flat: Float32Array;
  /** The back sheet's vertex for each front one; the same vertex along the weld. */
  back: Int32Array;
  /** One sheet's triangles, counter-clockwise from the front. */
  sheet: Int32Array;
  /** The two layers welded flat, outside the weld line. */
  rim: Int32Array;
  /** Which balloon each vertex belongs to. */
  piece: Int32Array;
  pieces: number;
  /** Roughly the most air each balloon holds. */
  room: Float64Array;
  /** Mean length of an edge. */
  grain: number;
  /** True when the logo's lines had to be drawn wider to hold air. */
  bolder: boolean;
};

/** Points on one sheet, the narrowest line that still holds air, the widest weld. */
const POINTS = 4000, NARROW = 0.05, WELD = 0.011;

/** A triangle lattice whose points near the outline are pulled onto it; what still crosses it is cut there. */
export function patternOf(mark: Mark, points = POINTS): Pattern | null {
  const grow = Math.max(0, (NARROW - mark.stroke) / 2), stroke = Math.max(NARROW, mark.stroke), weld = Math.min(WELD, stroke * 0.1), N = mark.n, soft = blur(mark.field, N, N, 2), cell = N * 0.8;
  const phi = (x: number, y: number) => {
    const u = Math.min(N - 1.001, Math.max(0, x * cell + N / 2 - 0.5)), v = Math.min(N - 1.001, Math.max(0, -y * cell + N / 2 - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i;
    return (soft[k] * (1 - a) + soft[k + 1] * a) * (1 - b) + (soft[k + N] * (1 - a) + soft[k + N + 1] * a) * b - grow + weld;
  };
  const onto = (x: number, y: number): [number, number] => {
    for (let t = 0; t < 3; t++) { const d = phi(x, y), e = 0.004, gx = (phi(x + e, y) - phi(x - e, y)) / (2 * e), gy = (phi(x, y + e) - phi(x, y - e)) / (2 * e), g = Math.max(0.3, gx * gx + gy * gy); x -= (d * gx) / g; y -= (d * gy) / g; }
    return [x, y];
  };
  let inside = 0;
  for (let i = 0; i < soft.length; i++) if (soft[i] - grow + weld < 0) inside++;
  const area = inside / (cell * cell);
  if (area < 1e-4) return null;
  // Five edges across the thin lines, as long as that does not ask for twice the points.
  const even = Math.sqrt((area * 1.1547) / points), h = Math.max(even * 0.72, Math.min(even, stroke / 5)), row = h * 0.8660254, half = 0.56, W = Math.ceil((2 * half) / h) + 2, H = Math.ceil((2 * half) / row) + 1;
  const px: number[] = [], py: number[] = [], pd: number[] = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let x = -half + (i + (j & 1) / 2) * h, y = -half + j * row, d = phi(x, y);
    if (Math.abs(d) < 0.38 * h) { [x, y] = onto(x, y); d = 0; }
    px.push(x); py.push(y); pd.push(d);
  }
  const tri: number[] = [], cuts = new Map<number, number>();
  const cut = (a: number, b: number) => {
    const key = Math.min(a, b) * W * H + Math.max(a, b), had = cuts.get(key);
    if (had !== undefined) return had;
    const t = pd[a] / (pd[a] - pd[b]), [x, y] = onto(px[a] + (px[b] - px[a]) * t, py[a] + (py[b] - py[a]) * t);
    px.push(x); py.push(y); pd.push(0); cuts.set(key, px.length - 1);
    return px.length - 1;
  };
  const add = (t: number[]) => {
    const out = t.filter((v) => pd[v] > 0).length;
    if (!out) { if (t.some((v) => pd[v] < 0) || phi((px[t[0]] + px[t[1]] + px[t[2]]) / 3, (py[t[0]] + py[t[1]] + py[t[2]]) / 3) < 0) tri.push(...t); return; }
    if (!t.some((v) => pd[v] < 0)) return;
    const poly: number[] = [];
    t.forEach((v, i) => { const w = t[(i + 1) % 3]; if (pd[v] <= 0) poly.push(v); if (pd[v] * pd[w] < 0) poly.push(cut(v, w)); });
    for (let i = 2; i < poly.length; i++) tri.push(poly[0], poly[i - 1], poly[i]);
  };
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    if (j & 1) { add([a, b, d]); add([a, d, c]); } else { add([a, b, c]); add([b, d, c]); }
  }

  // Pieces too small to be a balloon go, and the points are numbered again.
  const up = px.map((_, i) => i), find = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < tri.length; t += 3) { up[find(tri[t])] = find(tri[t + 1]); up[find(tri[t + 1])] = find(tri[t + 2]); }
  const faces = new Map<number, number>();
  for (let t = 0; t < tri.length; t += 3) { const p = find(tri[t]); faces.set(p, (faces.get(p) ?? 0) + 1); }
  const real = [...faces].filter(([, c]) => c >= 24).map(([p]) => p), id = new Map<number, number>(), x: number[] = [], y: number[] = [], of: number[] = [], sheet: number[] = [];
  if (!real.length) return null;
  for (let t = 0; t < tri.length; t += 3) {
    const p = real.indexOf(find(tri[t]));
    if (p < 0) continue;
    for (let k = 0; k < 3; k++) { const v = tri[t + k]; let m = id.get(v); if (m === undefined) { m = x.length; id.set(v, m); x.push(px[v]); y.push(py[v]); of.push(p); } sheet.push(m); }
  }
  // An edge from weld to weld across the foil would belong to both sheets and pinch them together: it gets a point of its own.
  const M = 1 << 20, ways = () => { const w = new Set<number>(); for (let t = 0; t < sheet.length; t += 3) for (let k = 0; k < 3; k++) w.add(sheet[t + k] * M + sheet[t + ((k + 1) % 3)]); return w; };
  const first = ways(), welded = new Set<number>();
  for (const e of first) { const a = Math.floor(e / M), b = e % M; if (!first.has(b * M + a)) { welded.add(a); welded.add(b); } }
  for (const e of first) {
    const a = Math.floor(e / M), b = e % M;
    if (a > b || !welded.has(a) || !welded.has(b) || !first.has(b * M + a)) continue;
    const m = x.length;
    x.push((x[a] + x[b]) / 2); y.push((y[a] + y[b]) / 2); of.push(of[a]);
    for (let t = 0, end = sheet.length; t < end; t += 3) for (let k = 0; k < 3; k++) {
      const u = sheet[t + k], v = sheet[t + ((k + 1) % 3)], w = sheet[t + ((k + 2) % 3)];
      if (!((u === a && v === b) || (u === b && v === a))) continue;
      sheet[t] = u; sheet[t + 1] = m; sheet[t + 2] = w; sheet.push(m, v, w);
      break;
    }
  }
  const n = x.length, next = new Map<number, number[]>(), prev = new Map<number, number[]>(), seen = ways();
  const lists = (m: Map<number, number[]>, k: number, v: number) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  for (const e of seen) { const a = Math.floor(e / M), b = e % M; if (!seen.has(b * M + a)) { lists(next, a, b); lists(prev, b, a); } }

  // Even the triangles out: inner points to the middle of their neighbours, points on the weld along it.
  const near = Array.from({ length: n }, () => new Set<number>());
  for (const e of seen) { const a = Math.floor(e / M), b = e % M; near[a].add(b); near[b].add(a); }
  for (let pass = 0; pass < 8; pass++) for (let i = 0; i < n; i++) {
    const a = prev.get(i), b = next.get(i);
    if (a && b) {
      if (a.length > 1) continue;
      const mx = (x[a[0]] + x[b[0]]) / 2, my = (y[a[0]] + y[b[0]]) / 2;
      // A sharp corner of the logo keeps its point.
      if (Math.hypot(mx - x[i], my - y[i]) > 0.35 * h) continue;
      [x[i], y[i]] = onto(x[i] + (mx - x[i]) * 0.5, y[i] + (my - y[i]) * 0.5);
    } else {
      let mx = 0, my = 0;
      for (const j of near[i]) { mx += x[j]; my += y[j]; }
      x[i] += (mx / near[i].size - x[i]) * 0.6; y[i] += (my / near[i].size - y[i]) * 0.6;
    }
  }

  const flat = [...Array(n).keys()].flatMap((i) => [x[i], y[i]]), piece = [...of], back = new Int32Array(n), outer = new Map<number, number>(), rim: number[] = [];
  let all = n;
  for (let i = 0; i < n; i++) if (next.has(i)) back[i] = i; else { back[i] = all++; flat.push(x[i], y[i]); piece.push(of[i]); }
  for (const [i, [b]] of next) {
    const [a] = prev.get(i)!, ux = y[b] - y[a], uy = x[a] - x[b], u = Math.hypot(ux, uy) || 1;
    outer.set(i, all++); flat.push(x[i] + (ux / u) * weld, y[i] + (uy / u) * weld); piece.push(of[i]);
  }
  for (const [a, bs] of next) for (const b of bs) { const p = outer.get(a)!, q = outer.get(b)!; rim.push(a, p, q, a, q, b); }

  const room = new Float64Array(real.length);
  for (let t = 0; t < sheet.length; t += 3) {
    const [a, b, c] = [sheet[t], sheet[t + 1], sheet[t + 2]], s = ((x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a])) / 2;
    // A tube cut from two strips holds 4/π of the way to its edge at every point, a disc 1.16.
    room[of[a]] += s * Math.max(0, -phi((x[a] + x[b] + x[c]) / 3, (y[a] + y[b] + y[c]) / 3)) * 1.2;
  }
  return { n, all, flat: Float32Array.from(flat), back, sheet: Int32Array.from(sheet), rim: Int32Array.from(rim), piece: Int32Array.from(piece), pieces: real.length, room, grain: h, bolder: grow > 0.002 };
}

/** Sticks that keep their length (pairs of offsets into the positions), and the loose ones across two triangles that make foil stiff to fold. */
type Sticks = { pair: Int32Array; rest: Float64Array; stiff: number };
function sticksOf(tris: Int32Array[], lay: Float32Array): { hold: Sticks; fold: Sticks } {
  const across = new Map<number, number>(), pair: number[] = [], fold: number[] = [], M = 1 << 20;
  for (const t of tris) for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = t[i + k], b = t[i + ((k + 1) % 3)], c = t[i + ((k + 2) % 3)], key = Math.min(a, b) * M + Math.max(a, b), had = across.get(key);
    if (had === undefined) { across.set(key, c); pair.push(a, b); } else fold.push(had, c);
  }
  const make = (p: number[], stiff: number): Sticks => ({ pair: Int32Array.from(p, (v) => v * 3), stiff, rest: Float64Array.from({ length: p.length / 2 }, (_, i) => Math.hypot(...[0, 1, 2].map((k) => lay[p[i * 2] * 3 + k] - lay[p[i * 2 + 1] * 3 + k]))) });
  return { hold: make(pair, 1), fold: make(fold, FOLD) };
}

export const FPS = 60;
const SUB = 10, DT = 1 / FPS / SUB, FOLD = 0.1, SQUASH = 0.45, DRAG = 0.98;
/** How hard missing room pushes back, the push of a full balloon, and the one that bursts it. */
const PUSH = 90;
export const FULL = 9, BURST = 26;

export type Balloon = { pattern: Pattern; /** The foil before any air. */ lay: Float32Array; pos: Float32Array; /** Air let in, 1 is about what fits without force. */ air: number; /** 0 flat, 1 full, BURST / FULL bursts. */ tight: number; step: (air?: number) => void; };

function solver(pos: Float32Array, hold: Sticks, fold: Sticks) {
  const vel = new Float32Array(pos.length), old = new Float32Array(pos.length);
  let turn = 0;
  const one = ({ pair, rest, stiff }: Sticks, back: boolean) => {
    const m = rest.length, way = back ? -1 : 1, slack = stiff * SQUASH;
    for (let i = 0, q = back ? m - 1 : 0; i < m; i++, q += way) {
      const a = pair[q * 2], b = pair[q * 2 + 1], ax = pos[a], ay = pos[a + 1], az = pos[a + 2], bx = pos[b], by = pos[b + 1], bz = pos[b + 2], dx = bx - ax, dy = by - ay, dz = bz - az, off = 0.5 - (0.5 * rest[q]) / Math.sqrt(dx * dx + dy * dy + dz * dz + 1e-12);
      const k = off * (off < 0 ? slack : stiff), x = dx * k, y = dy * k, z = dz * k;
      pos[a] = ax + x; pos[a + 1] = ay + y; pos[a + 2] = az + z; pos[b] = bx - x; pos[b + 1] = by - y; pos[b + 2] = bz - z;
    }
  };
  return {
    vel,
    /** One small step under `force` (an acceleration per coordinate). */
    move(force: Float32Array | null, drag: number, fall = 0) {
      for (let i = 0; i < pos.length; i++) { old[i] = pos[i]; vel[i] = vel[i] * drag + (force ? force[i] * DT : 0) - (fall && i % 3 === 1 ? fall * DT : 0); pos[i] += vel[i] * DT; }
      // Up the list, then down it, so no direction of the foil is favoured.
      if (turn & 1) one(fold, (turn & 2) === 2);
      one(hold, (turn & 1) === 1);
      turn++;
      for (let i = 0; i < pos.length; i++) vel[i] = (pos[i] - old[i]) / DT;
    },
  };
}

/** Low waves in directions that never line up, so the flat foil shows no pattern. */
const WAVES = [[17, 9], [-11, 23], [29, -14], [5, -33], [-37, -8], [21, 41]];
const noise = (x: number, y: number) => WAVES.reduce((s, [a, b], i) => s + Math.sin(x * a + y * b + i * 1.9 + Math.sin(x * b * 0.31 - y * a * 0.27 + i)) / (1 + i * 0.4), 0) / 2;

export function balloonOf(pattern: Pattern): Balloon {
  const { n, all, flat, back, sheet, rim, piece, pieces, room } = pattern, pos = new Float32Array(all * 3), turned = Int32Array.from(sheet, (_, i) => back[sheet[i - (i % 3) + [0, 2, 1][i % 3]]]);
  // Foil never lies quite flat, and a perfectly flat sheet would not know which way to fold.
  for (let i = 0; i < all; i++) { pos[i * 3] = flat[i * 2]; pos[i * 3 + 1] = flat[i * 2 + 1]; pos[i * 3 + 2] = noise(flat[i * 2], flat[i * 2 + 1]) * 0.0013; }
  for (let i = 0; i < n; i++) if (back[i] !== i) { pos[i * 3 + 2] += 0.0012; pos[back[i] * 3 + 2] -= 0.0012; }
  const lay = pos.slice(), { hold, fold } = sticksOf([sheet, turned, rim], lay), run = solver(pos, hold, fold), force = new Float32Array(all * 3), push = new Float64Array(pieces), vol = new Float64Array(pieces);
  const area = pattern.grain * pattern.grain * 0.866, skins = [sheet, turned];
  const blow = (air: number) => {
    force.fill(0); vol.fill(0);
    for (const s of skins) for (let t = 0; t < s.length; t += 3) {
      const a = s[t] * 3, b = s[t + 1] * 3, c = s[t + 2] * 3, p = piece[s[t]], ax = pos[a], ay = pos[a + 1], az = pos[a + 2], ux = pos[b] - ax, uy = pos[b + 1] - ay, uz = pos[b + 2] - az, vx = pos[c] - ax, vy = pos[c + 1] - ay, vz = pos[c + 2] - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, k = push[p] / (6 * area);
      vol[p] += (ax * nx + ay * ny + az * nz) / 6;
      const fx = nx * k, fy = ny * k, fz = nz * k;
      force[a] += fx; force[a + 1] += fy; force[a + 2] += fz; force[b] += fx; force[b + 1] += fy; force[b + 2] += fz; force[c] += fx; force[c + 1] += fy; force[c + 2] += fz;
    }
    for (let p = 0; p < pieces; p++) push[p] = Math.max(0, air - vol[p] / room[p]) * PUSH;
  };
  const b: Balloon = {
    pattern, lay, pos, air: 0, tight: 0,
    step(air = 0) {
      b.air += air;
      for (let s = 0; s < SUB; s++) { if (s % 3 === 0) blow(b.air); run.move(force, DRAG); }
      b.tight = Math.max(...push) / FULL;
    },
  };
  return b;
}

export type Scraps = { /** Vertex of the balloon each one was. */ from: Int32Array; tri: Int32Array; pos: Float32Array; step: () => void };
/** The balloon in the moment after it burst: the foil torn into scraps, thrown out from the middle. */
export function burst(b: Balloon, seed = 7): Scraps {
  const { n, flat, back, sheet, rim } = b.pattern, rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const seeds = Array.from({ length: 46 }, () => { const v = Math.floor(rnd() * n); return [flat[v * 2], flat[v * 2 + 1], rnd() < 0.5 ? 0 : 1, 0.75 + rnd() * 0.5]; });
  const id = new Map<number, number>(), from: number[] = [], tri: number[] = [], part: number[] = [];
  const cut = (t: Int32Array, layer: number) => {
    for (let i = 0; i < t.length; i += 3) {
      const cx = (flat[t[i] * 2] + flat[t[i + 1] * 2] + flat[t[i + 2] * 2]) / 3, cy = (flat[t[i] * 2 + 1] + flat[t[i + 1] * 2 + 1] + flat[t[i + 2] * 2 + 1]) / 3;
      let best = 0, least = Infinity;
      seeds.forEach(([x, y, l, k], s) => { const d = Math.hypot(cx - x + 0.014 * Math.sin(cy * 60), cy - y + 0.014 * Math.sin(cx * 53)) * k + (l === layer ? 0 : 0.5); if (d < least) { least = d; best = s; } });
      for (let k = 0; k < 3; k++) { const key = best * 1048576 + t[i + k]; let v = id.get(key); if (v === undefined) { v = from.length; id.set(key, v); from.push(t[i + k]); part.push(best); } tri.push(v); }
    }
  };
  cut(sheet, 0); cut(rim, 0); cut(Int32Array.from(sheet, (_, i) => back[sheet[i - (i % 3) + [0, 2, 1][i % 3]]]), 1);
  const pos = new Float32Array(from.length * 3), at = new Float32Array(from.length * 3), T = Int32Array.from(tri);
  from.forEach((v, i) => { pos.set(b.pos.subarray(v * 3, v * 3 + 3), i * 3); at.set(b.lay.subarray(v * 3, v * 3 + 3), i * 3); });
  const { hold, fold } = sticksOf([T], at), run = solver(pos, hold, fold);
  const mid = seeds.map(() => [0, 0, 0, 0]);
  part.forEach((p, i) => { const m = mid[p]; for (let k = 0; k < 3; k++) m[k] += pos[i * 3 + k]; m[3]++; });
  const fly = mid.map((m) => { const [x, y, z] = m.map((v) => v / Math.max(1, m[3])), l = Math.hypot(x, y, z * 2) + 0.05, s = 1.7 + rnd() * 2.6, r = () => (rnd() - 0.5) * 2; return { at: [x, y, z], v: [(x / l) * s + r() * 0.5, (y / l) * s + 0.5 + r() * 0.5, ((z * 2) / l) * s + r() * 0.6], w: [r() * 16, r() * 16, r() * 9] }; });
  part.forEach((p, i) => { const { at: c, v, w } = fly[p], x = pos[i * 3] - c[0], y = pos[i * 3 + 1] - c[1], z = pos[i * 3 + 2] - c[2]; run.vel.set([v[0] + w[1] * z - w[2] * y, v[1] + w[2] * x - w[0] * z, v[2] + w[0] * y - w[1] * x], i * 3); });
  return { from: Int32Array.from(from), tri: T, pos, step() { for (let s = 0; s < SUB; s += 2) run.move(null, 0.9965, 4.2); } };
}

/** Loop subdivision, worked out once: every fine vertex is a fixed mix of coarse ones, so a mirror shows curves and not the triangles. */
export type Finer = { count: number; tri: Uint32Array; start: Uint32Array; from: Uint32Array; weight: Float32Array };
export function finer(tri: ArrayLike<number>, count: number): Finer {
  const M = 1 << 20, edges = new Map<number, { id: number; far: number[] }>(), out: number[] = [];
  let next = count;
  const edge = (a: number, b: number, far: number) => { const key = Math.min(a, b) * M + Math.max(a, b); let e = edges.get(key); if (!e) edges.set(key, (e = { id: next++, far: [] })); e.far.push(far); return e.id; };
  for (let t = 0; t < tri.length; t += 3) { const a = tri[t], b = tri[t + 1], c = tri[t + 2], ab = edge(a, b, c), bc = edge(b, c, a), ca = edge(c, a, b); out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
  const near: number[][] = Array.from({ length: count }, () => []), rim: number[][] = Array.from({ length: count }, () => []), mix: [number, number][][] = Array(next);
  for (const [key, { id, far }] of edges) {
    const a = Math.floor(key / M), b = key % M;
    near[a].push(b); near[b].push(a);
    if (far.length === 2) mix[id] = [[a, 3 / 8], [b, 3 / 8], [far[0], 1 / 8], [far[1], 1 / 8]]; else { rim[a].push(b); rim[b].push(a); mix[id] = [[a, 0.5], [b, 0.5]]; }
  }
  for (let v = 0; v < count; v++) {
    const k = near[v].length, w = k === 3 ? 3 / 16 : 3 / (8 * k);
    mix[v] = rim[v].length === 2 ? [[v, 0.75], ...rim[v].map((r): [number, number] => [r, 0.125])] : rim[v].length || !k ? [[v, 1]] : [[v, 1 - k * w], ...near[v].map((r): [number, number] => [r, w])];
  }
  const start = new Uint32Array(next + 1), from: number[] = [], weight: number[] = [];
  mix.forEach((m, i) => { for (const [f, w] of m) { from.push(f); weight.push(w); } start[i + 1] = from.length; });
  return { count: next, tri: Uint32Array.from(out), start, from: Uint32Array.from(from), weight: Float32Array.from(weight) };
}
/** `width` numbers a vertex, mixed. */
export function refine(f: Finer, coarse: Float32Array, width: number, out: Float32Array = new Float32Array(f.count * width)): Float32Array {
  for (let v = 0; v < f.count; v++) for (let k = 0; k < width; k++) { let s = 0; for (let i = f.start[v]; i < f.start[v + 1]; i++) s += coarse[f.from[i] * width + k] * f.weight[i]; out[v * width + k] = s; }
  return out;
}

/** Moves the coarse vertices out by what one mixing takes away, so the smooth surface runs through the simulated points and keeps the fine wrinkles as deep as they are. */
export function through(f: Finer, coarse: Float32Array, out: Float32Array = new Float32Array(coarse.length)): Float32Array {
  for (let v = 0; v < coarse.length / 3; v++) for (let k = 0; k < 3; k++) { let s = 0; for (let i = f.start[v]; i < f.start[v + 1]; i++) s += coarse[f.from[i] * 3 + k] * f.weight[i]; out[v * 3 + k] = 2 * coarse[v * 3 + k] - s; }
  return out;
}

/** The skins of a balloon as they are drawn: front, back and rim, each with its own edge so the weld stays a crease. */
export function skins(p: Pattern): { tri: Int32Array; from: Int32Array } {
  const from: number[] = [], tri: number[] = [];
  const add = (t: Int32Array, map: (v: number) => number) => { const id = new Map<number, number>(); for (const v of t) { let m = id.get(v); if (m === undefined) { m = from.length; id.set(v, m); from.push(map(v)); } tri.push(m); } };
  add(p.sheet, (v) => v);
  add(Int32Array.from(p.sheet, (_, i) => p.sheet[i - (i % 3) + [0, 2, 1][i % 3]]), (v) => p.back[v]);
  // The rim is seen from both sides, and each side is drawn only from its front.
  add(p.rim, (v) => v);
  add(Int32Array.from(p.rim, (_, i) => p.rim[i - (i % 3) + [0, 2, 1][i % 3]]), (v) => v);
  return { tri: Int32Array.from(tri), from: Int32Array.from(from) };
}

/** The air a saved clip has let in after `t` seconds: six strokes of the pump, each a push and a breath. */
export const CLIP = 8, STROKES = 6, FILLED = 1.25;
export function airAt(t: number): number {
  const u = Math.min(1, Math.max(0, (t - 0.5) / 5.4)) * STROKES, n = Math.floor(u), k = Math.min(1, (u - n) / 0.62);
  return (Math.min(STROKES, n + k * k * (3 - 2 * k)) / STROKES) * FILLED;
}

export type Finish = "mirror" | "satin";
/** Ready-made kits go by name, any other logo travels packed after the #. */
export function balloonLink(origin: string, kit: { id: string } | { packed: string }, finish: Finish, clear: boolean): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), ...(finish === "satin" ? { foil: "satin" } : {}), ...(clear ? { back: "clear" } : {}) }).toString();
  return `${origin}/balloon${q ? `?${q}` : ""}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readBalloonLink(search: string, hash: string): { kit: string | null; packed: string | null; finish: Finish; clear: boolean } {
  const q = new URLSearchParams(search);
  return { kit: q.get("kit"), packed: hash.replace(/^#/, "") || null, finish: q.get("foil") === "satin" ? "satin" : "mirror", clear: q.get("back") === "clear" };
}
