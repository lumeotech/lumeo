import { strToU8, zipSync } from "fflate";
import { ShapeUtils, Vector2 } from "three";

/**
 * /print: a kit's logo as a file to 3D print. Everything is in millimetres with z up. A shape is a 2D field (positive
 * inside) traced with marching squares, so curves come out smooth; each traced region is pushed up into a closed solid
 * (caps by earcut, one wall quad per traced segment, every vertex shared by key, so every edge has exactly two faces).
 * The logo stands on the base as its own body: one file prints it in one color, the 3MF keeps the two apart.
 */

export const OBJECTS = ["keychain", "coaster", "sign", "magnet"] as const;
export type PrintObject = (typeof OBJECTS)[number];
export type Spec = { object: PrintObject; size: number; base: number; raise: number; wall: number };

/** Defaults and limits per object, in mm. `size`: the width (a coaster's and a magnet's diameter). */
export const PRESETS: Record<PrintObject, { size: [number, number, number]; base: number; raise: number }> = {
  keychain: { size: [25, 40, 70], base: 3, raise: 1.4 },
  coaster: { size: [70, 95, 120], base: 4, raise: 1 },
  sign: { size: [100, 140, 200], base: 4, raise: 1.4 },
  magnet: { size: [30, 50, 80], base: 4.5, raise: 1.4 },
};
export const LIMITS = { base: [1.5, 8], raise: [0.4, 4], wall: [0.4, 1.6] } as const;
/** The magnet the pocket takes: 10 mm across, 3 mm thick, with room to press it in. */
export const MAGNET = { d: 10, t: 3, pocketD: 10.3, pocketT: 3.2 } as const;
/** The split ring's hole. */
export const RING_HOLE = 4.6;
/** The desk sign leans back this far in its foot. */
export const LEAN = 12;

const clamp = (v: number, [a, b]: readonly [number, number] | number[]) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : a));
export function cleanSpec(s: Partial<Spec> & { object: PrintObject }): Spec {
  const p = PRESETS[s.object] ?? PRESETS.keychain, object = OBJECTS.includes(s.object) ? s.object : "keychain";
  return {
    object,
    size: clamp(s.size ?? p.size[1], [p.size[0], p.size[2]]),
    base: clamp(s.base ?? p.base, LIMITS.base),
    raise: clamp(s.raise ?? p.raise, LIMITS.raise),
    wall: clamp(s.wall ?? 0.8, LIMITS.wall),
  };
}

export type Pt = [number, number];
export type Mesh = { pos: number[]; tri: number[] };
/** Samples at (x0 + i·h, y0 + j·h), i = 0..nx, j = 0..ny, row by row; inside where v > 0. The outer ring counts as outside. */
export type Field = { nx: number; ny: number; h: number; x0: number; y0: number; v: Float32Array };
type Loop = { keys: string[] };
type Contours = { loops: Loop[]; at: Map<string, Pt>; cells?: string[][] };

// ---- tracing

export function trace(f: Field): Contours {
  const { nx, ny, h, x0, y0 } = f, W = nx + 1, at = new Map<string, Pt>(), next = new Map<string, string>(), cells: string[][] = [];
  const val = (i: number, j: number) => (i <= 0 || j <= 0 || i >= nx || j >= ny ? -1 : f.v[j * W + i]);
  const corner = (i: number, j: number) => { const k = `c${i},${j}`; if (!at.has(k)) at.set(k, [x0 + i * h, y0 + j * h]); return k; };
  // A crossing point belongs to its edge, so the two cells that share the edge share the point.
  const cross = (i: number, j: number, horizontal: boolean) => {
    const k = `${horizontal ? "h" : "v"}${i},${j}`;
    if (!at.has(k)) {
      const a = val(i, j), b = horizontal ? val(i + 1, j) : val(i, j + 1), t = Math.min(0.98, Math.max(0.02, a / (a - b)));
      // A millionth of a cell off the grid line, so no three points line up exactly (earcut makes flat triangles of those).
      const nudge = ((((i * 73856093) ^ (j * 19349663)) >>> 0) % 1021 / 1021 - 0.5) * 2e-6 * h;
      at.set(k, horizontal ? [x0 + (i + t) * h, y0 + j * h + nudge] : [x0 + i * h + nudge, y0 + (j + t) * h]);
    }
    return k;
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cs: [number, number][] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], vs = cs.map(([a, b]) => val(a, b)), inside = vs.map((v) => v > 0);
    const n = inside.filter(Boolean).length;
    if (n === 0) continue;
    if (n === 4) { cells.push(cs.map(([a, b]) => corner(a, b))); continue; }
    const edges = [cross(i, j, true), cross(i + 1, j, false), cross(i, j + 1, true), cross(i, j, false)];
    // Round the cell counter-clockwise: inside corners, and each crossing as an exit (inside to outside) or an entry.
    const items: { key: string; kind: "c" | "exit" | "entry" }[] = [];
    for (let k = 0; k < 4; k++) {
      if (inside[k]) items.push({ key: corner(...cs[k]), kind: "c" });
      if (inside[k] !== inside[(k + 1) % 4]) items.push({ key: edges[k], kind: inside[k] ? "exit" : "entry" });
    }
    const m = items.length, saddle = m === 6 && vs.reduce((a, b) => a + b, 0) <= 0;
    if (!saddle) {
      cells.push(items.map((it) => it.key));
      items.forEach((it, p) => { if (it.kind === "exit") next.set(it.key, items[(p + 1) % m].key); });
    } else {
      // Two corners that only touch across the middle stay apart.
      items.forEach((it, p) => {
        if (it.kind !== "c") return;
        const before = items[(p + m - 1) % m].key, after = items[(p + 1) % m].key;
        cells.push([before, it.key, after]);
        next.set(after, before);
      });
    }
  }
  const loops: Loop[] = [], seen = new Set<string>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const keys: string[] = [];
    for (let k: string | undefined = start; k !== undefined && !seen.has(k); k = next.get(k)) { seen.add(k); keys.push(k); }
    if (keys.length >= 3) loops.push({ keys });
  }
  return { loops, at, cells };
}

const area = (pts: Pt[]) => pts.reduce((s, [x, y], i) => { const [u, w] = pts[(i + 1) % pts.length]; return s + x * w - u * y; }, 0) / 2;
function insidePoly([x, y]: Pt, pts: Pt[]) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Triangles covering the traced regions (key triples, counter-clockwise), each outline with the holes it holds. */
function capTris(c: Contours, extraHoles: Loop[] = []): string[][] {
  const pts = (l: Loop) => l.keys.map((k) => c.at.get(k)!), all = c.loops.map((l) => ({ l, p: pts(l), a: area(pts(l)) }));
  const outers = all.filter((o) => o.a > 0).sort((a, b) => a.a - b.a), groups = outers.map((o) => ({ o, holes: [] as Loop[] }));
  for (const hole of [...all.filter((o) => o.a < 0).map((o) => o.l), ...extraHoles]) {
    const g = groups.find((g) => insidePoly(c.at.get(hole.keys[0])!, g.o.p));
    g?.holes.push(hole);
  }
  const out: string[][] = [];
  for (const { o, holes } of groups) {
    const keys = [o.l.keys, ...holes.map((h) => h.keys)].flat(), v = (l: Loop) => l.keys.map((k) => new Vector2(...c.at.get(k)!));
    let tris = ShapeUtils.triangulateShape(v(o.l), holes.map(v)).map(([a, b, d]) => [keys[a], keys[b], keys[d]]);
    // Earcut winds every triangle the same way; turn them all counter-clockwise together (a sliver alone can't be trusted).
    if (tris.reduce((s, t) => s + area(t.map((k) => c.at.get(k)!)), 0) < 0) tris = tris.map(([a, b, d]) => [a, d, b]);
    out.push(...tris);
  }
  return out;
}

/**
 * The traced regions pushed up from z0 to z1. `pocket`: a hole up into the solid from its underside (a magnet's).
 * `cells`: cap each traced cell instead of earcut, which cannot fail; the fallback when earcut leaves a gap.
 */
function prism(c: Contours, z0: number, z1: number, o: { pocket?: { loop: Loop; depth: number }; cells?: boolean } = {}): Mesh {
  const pos: number[] = [], tri: number[] = [], ids = new Map<string, number>();
  const v = (k: string, z: number, tag: string) => {
    const id = `${tag}${k}`;
    let n = ids.get(id);
    if (n === undefined) { const [x, y] = c.at.get(k)!; n = pos.length / 3; pos.push(x, y, z); ids.set(id, n); }
    return n;
  };
  const top = (k: string) => v(k, z1, "t"), bot = (k: string) => v(k, z0, "b");
  const caps = (holes: Loop[]) => (o.cells && c.cells ? c.cells.flatMap((p) => p.slice(1, -1).map((_, i) => [p[0], p[i + 1], p[i + 2]])) : capTris(c, holes));
  const upper = caps([]);
  for (const [a, b, d] of upper) tri.push(top(a), top(b), top(d));
  for (const [a, b, d] of o.pocket ? caps([o.pocket.loop]) : upper) tri.push(bot(a), bot(d), bot(b));
  const walls = (l: Loop, lo: (k: string) => number, hi: (k: string) => number) => l.keys.forEach((k, i) => {
    const n = l.keys[(i + 1) % l.keys.length];
    tri.push(lo(k), lo(n), hi(n), lo(k), hi(n), hi(k));
  });
  for (const l of c.loops) walls(l, bot, top);
  if (o.pocket) {
    const { loop, depth } = o.pocket, roof = (k: string) => v(k, z0 + depth, "p");
    walls(loop, bot, roof);
    for (let i = 1; i < loop.keys.length - 1; i++) tri.push(roof(loop.keys[0]), roof(loop.keys[i]), roof(loop.keys[i + 1]));
  }
  return { pos, tri };
}

/**
 * The outlines without points that sit within 0.005 mm of a straight line through their neighbours: far below what a
 * printer draws, and the near-straight runs are what trips earcut into overlapping slivers.
 */
function straighten(c: Contours, tol = 0.005): Contours {
  const off = (q: Pt, p: Pt, r: Pt) => Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / (Math.hypot(r[0] - p[0], r[1] - p[1]) || 1);
  const pass = (keys: string[]) => {
    const pts = keys.map((k) => c.at.get(k)!), out = [0];
    let skipped: number[] = [];
    for (let i = 1; i < keys.length; i++) {
      const p = pts[out[out.length - 1]], r = pts[(i + 1) % keys.length];
      if ([...skipped, i].every((j) => off(pts[j], p, r) < tol)) skipped.push(i);
      else { out.push(i); skipped = []; }
    }
    return out.map((i) => keys[i]);
  };
  // A pass only looks one point ahead, so the corners of a staircase go in the next one; four passes keep the drift under 0.02 mm.
  const loops = c.loops.map(({ keys }) => {
    for (let n = 0; n < 4; n++) { const k = pass(keys); if (k.length === keys.length) break; keys = k; }
    return { keys };
  });
  return { loops: loops.filter((l) => l.keys.length >= 3), at: c.at };
}

/** prism() with earcut caps, or with cell caps when earcut left the solid open. */
function solid(c: Contours, z0: number, z1: number): Mesh {
  const m = prism(straighten(c), z0, z1);
  return closed(m).closed ? m : prism(c, z0, z1, { cells: true });
}

// ---- checks

/** Closed: every edge has exactly two faces, running opposite ways. Volume (mm³) is positive when the faces point out. */
export function closed(m: Mesh): { closed: boolean; volume: number; triangles: number } {
  const edges = new Map<number, number>(), K = 2 ** 26, { pos, tri } = m;
  let volume = 0, ok = true;
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [tri[i], tri[i + 1], tri[i + 2]];
    if (a === b || b === c || a === c) ok = false;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) edges.set(p * K + q, (edges.get(p * K + q) ?? 0) + 1);
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [a, b, c].flatMap((n) => [pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]]);
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  for (const [k, n] of edges) if (n !== 1 || edges.get((k % K) * K + Math.floor(k / K)) !== 1) { ok = false; break; }
  return { closed: ok && tri.length > 0, volume, triangles: tri.length / 3 };
}

export function bounds(ms: Mesh[]): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const { pos } of ms) for (let i = 0; i < pos.length; i++) { min[i % 3] = Math.min(min[i % 3], pos[i]); max[i % 3] = Math.max(max[i % 3], pos[i]); }
  return { min, max };
}

const move = (m: Mesh, dx: number, dy: number, dz: number): Mesh => ({ tri: m.tri, pos: m.pos.map((p, i) => p + [dx, dy, dz][i % 3]) });

/** Distance in cells to the nearest seed (1 and √2 steps): small, fast, close enough for a wall check. */
function reach(seed: (i: number) => boolean, nx: number, ny: number): Float32Array {
  const W = nx + 1, H = ny + 1, d = new Float32Array(W * H), R = Math.SQRT2;
  for (let i = 0; i < d.length; i++) d[i] = seed(i) ? 0 : 1e9;
  const step = (i: number, x: number, y: number, dx: number, dy: number, w: number) => { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) d[i] = Math.min(d[i], d[Y * W + X] + w); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; step(i, x, y, -1, 0, 1); step(i, x, y, 0, -1, 1); step(i, x, y, -1, -1, R); step(i, x, y, 1, -1, R); }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; step(i, x, y, 1, 0, 1); step(i, x, y, 0, 1, 1); step(i, x, y, 1, 1, R); step(i, x, y, -1, 1, R); }
  return d;
}

/**
 * Parts of the logo narrower than `wall`: whatever no disc of that width fits in. A sharp corner is left out (its patch
 * is tiny); a thin line is not. `area` in mm²; `thin` marks the samples.
 */
export function thinParts(f: Field, wall: number): { area: number; thin: Uint8Array } {
  const { nx, ny, h, v } = f, W = nx + 1, r = wall / 2, inside = (i: number) => v[i] > 0;
  const toEdge = reach((i) => !inside(i), nx, ny), centre = (i: number) => inside(i) && toEdge[i] * h >= r + h / 2 - 1e-9;
  const toCentre = reach(centre, nx, ny), loose = new Uint8Array(v.length);
  for (let i = 0; i < v.length; i++) if (inside(i) && toCentre[i] * h > r + h / 2 + 1e-9) loose[i] = 1;
  // Keep patches bigger than a corner's leftover.
  const thin = new Uint8Array(v.length), min = (1.5 * r * r) / (h * h);
  let total = 0;
  for (let s = 0; s < v.length; s++) {
    if (loose[s] !== 1) continue;
    const patch = [s], stack = [s];
    loose[s] = 2;
    while (stack.length) {
      const i = stack.pop()!, x = i % W, y = (i / W) | 0;
      for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const j = Y * W + X;
        if (X >= 0 && Y >= 0 && X < W && Y <= ny && loose[j] === 1) { loose[j] = 2; stack.push(j); patch.push(j); }
      }
    }
    if (patch.length > min) { for (const i of patch) thin[i] = 1; total += patch.length; }
  }
  return { area: total * h * h, thin };
}

/** The logo with its thin parts grown to `wall` wide. */
export function thicken(f: Field, wall: number): Field {
  const { thin } = thinParts(f, wall), d = reach((i) => thin[i] === 1, f.nx, f.ny), v = f.v.slice();
  for (let i = 0; i < v.length; i++) if (d[i] * f.h <= wall / 2 + f.h / 2) v[i] = Math.max(v[i], 0.5);
  return { ...f, v };
}

// ---- shapes

const len = (x: number, y: number) => Math.hypot(x, y);
const circle = (r: number) => (x: number, y: number) => len(x, y) - r;
const roundRect = (hw: number, hh: number, r: number) => (x: number, y: number) => {
  const qx = Math.abs(x) - hw + r, qy = Math.abs(y) - hh + r;
  return len(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const smoothUnion = (a: number, b: number, k: number) => { const t = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (t * t * k) / 4; };

/** A shape given by its distance function, sampled so that x = 0 and y = 0 fall on grid lines (straight sides land exactly). */
function shapeField(sdf: (x: number, y: number) => number, half: number, h: number): Field {
  const n = 2 * Math.ceil(half / h + 2), x0 = (-n / 2) * h, v = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v[j * (n + 1) + i] = -sdf(x0 + i * h, x0 + j * h);
  return { nx: n, ny: n, h, x0, y0: x0, v };
}

const polyLoop = (pts: Pt[], tag: string, at: Map<string, Pt>): Loop => ({ keys: pts.map((p, i) => { at.set(`${tag}${i}`, p); return `${tag}${i}`; }) });
const ring = (r: number, n: number, cw: boolean): Pt[] => Array.from({ length: n }, (_, i) => { const a = ((cw ? -i : i) / n) * Math.PI * 2; return [r * Math.cos(a), r * Math.sin(a)]; });

export type Box = { cx: number; cy: number; w: number; h: number };
type Shape = { sdf: (x: number, y: number) => number; half: number; box: Box; walls: { label: string; mm: number }[] };

/** The foot that holds the desk sign: its side profile (u front to back, v up), pushed out along x. */
function footProfile(t: number) {
  const D = 24, H = 14, floor = 3, slot = t + 0.35, a = (LEAN * Math.PI) / 180, ub = 11;
  const B0: Pt = [ub, floor], Bt: Pt = [ub + (H - floor) * Math.tan(a), H];
  const F0: Pt = [ub - slot * Math.cos(a), floor + slot * Math.sin(a)], Ft: Pt = [F0[0] + (H - F0[1]) * Math.tan(a), H];
  return { D, H, B0, pts: [[0, 0], [D, 0], [D, H], Bt, B0, F0, Ft, [0, H]] as Pt[], front: F0[0], back: D - Bt[0] };
}

const signSize = (w: number) => ({ w, h: Math.round(w * 0.32) });

function shape(s: Spec): Shape {
  const S = s.size;
  if (s.object === "keychain") {
    const hole = RING_HOLE / 2, ringWall = Math.max(2.2, S * 0.06), R = hole + ringWall, cy = S / 2 + 0.5;
    const body = roundRect(S / 2, S / 2, S * 0.24), tab = circle(R);
    return {
      sdf: (x, y) => Math.max(smoothUnion(body(x, y), tab(x, y - cy), 3), -(len(x, y - cy) - hole)),
      half: Math.max(S / 2, cy + R), box: { cx: 0, cy: -0.02 * S, w: S * 0.66, h: S * 0.66 },
      walls: [{ label: "Ring wall", mm: ringWall }],
    };
  }
  if (s.object === "sign") {
    const { w, h } = signSize(S), low = -h / 2 + 12, high = h / 2 - 4;
    return { sdf: roundRect(w / 2, h / 2, 4), half: w / 2, box: { cx: 0, cy: (low + high) / 2, w: w - 12, h: high - low }, walls: [] };
  }
  const r = S / 2;
  return { sdf: circle(r), half: r, box: { cx: 0, cy: 0, w: S * (s.object === "coaster" ? 0.58 : 0.66), h: S * (s.object === "coaster" ? 0.58 : 0.66) }, walls: s.object === "magnet" ? [{ label: "Around the magnet", mm: r - MAGNET.pocketD / 2 }, { label: "Above the magnet", mm: s.base - MAGNET.pocketT }] : [] };
}

/** Where the logo goes on the base, and the grid it is sampled on (square cells, about 0.12 to 0.3 mm). */
export function logoGrid(s: Spec): Box & { nx: number; ny: number; cell: number } {
  const box = shape(s).box, cell = Math.max(0.12, Math.max(box.w, box.h) / 220);
  return { ...box, nx: Math.round(box.w / cell), ny: Math.round(box.h / cell), cell };
}

/**
 * The logo's field from coverage samples (0 to 1, as many as logoGrid's (nx + 1) × (ny + 1), rows top to bottom like a
 * canvas). Half covered is the edge.
 */
export function logoField(s: Spec, coverage: ArrayLike<number>): Field {
  const g = logoGrid(s), W = g.nx + 1, v = new Float32Array(W * (g.ny + 1));
  for (let j = 0; j <= g.ny; j++) for (let i = 0; i < W; i++) v[j * W + i] = (coverage[(g.ny - j) * W + i] ?? 0) - 0.5;
  return { nx: g.nx, ny: g.ny, h: g.cell, x0: g.cx - (g.nx * g.cell) / 2, y0: g.cy - (g.ny * g.cell) / 2, v };
}

// ---- the model

export type Part = "base" | "logo";
/** `stand`: how the body is turned and moved to show the object in use (the desk sign upright in its foot); print layout otherwise. */
export type Body = { part: Part; mesh: Mesh; stand?: { rx: number; t: [number, number, number] } };
export type Check = { id: string; label: string; ok: boolean; detail: string };
export type Model = { bodies: Body[]; size: [number, number, number]; triangles: number; checks: Check[]; thin: Mesh | null };

const mm = (n: number) => `${Math.round(n * 10) / 10} mm`;

export function build(spec: Spec, logo: Field): Model {
  const s = cleanSpec(spec), sh = shape(s), base = shapeField(sh.sdf, sh.half, Math.min(0.5, Math.max(0.2, (sh.half * 2) / 300))), c = trace(base);
  const bodies: Body[] = [];
  if (s.object === "magnet") {
    const at = c.at, pocket = { loop: polyLoop(ring(MAGNET.pocketD / 2, 64, true), "p", at), depth: MAGNET.pocketT };
    bodies.push({ part: "base", mesh: prism(straighten(c), 0, s.base, { pocket }) });
  } else bodies.push({ part: "base", mesh: solid(c, 0, s.base) });
  const logoMesh = solid(trace(logo), s.base, s.base + s.raise);
  if (logoMesh.tri.length) bodies.push({ part: "logo", mesh: logoMesh });

  const walls = [...sh.walls];
  if (s.object === "sign") {
    // The plate leans back in the foot's slot, its back face on the slot's back wall and its bottom edge on the floor.
    const { h } = signSize(s.size), f = footProfile(s.base), L = Math.round(s.size * 0.7), at = new Map<string, Pt>();
    const prof = prism({ loops: [polyLoop(f.pts, "f", at)], at }, -L / 2, L / 2);
    // Profile (u, v) pushed along x becomes (x, u, v): a turn of the axes, so the faces still point out.
    const foot = { tri: prof.tri, pos: prof.pos.map((_, i, p) => p[i - (i % 3) + ((i % 3) + 2) % 3]) };
    const rx = ((90 - LEAN) * Math.PI) / 180, t: [number, number, number] = [0, f.B0[0] + (h / 2) * Math.cos(rx), f.B0[1] + (h / 2) * Math.sin(rx)];
    for (const b of bodies) b.stand = { rx, t };
    bodies.push({ part: "base", mesh: move(foot, 0, -h / 2 - 6 - f.D, 0), stand: { rx: 0, t: [0, h / 2 + 6 + f.D, 0] } });
    walls.push({ label: "Foot, in front of the slot", mm: f.front }, { label: "Foot, behind the slot", mm: f.back });
  }

  const { area, thin } = thinParts(logo, s.wall), shut = bodies.every((b) => closed(b.mesh).closed);
  const thinField = area > 0 ? { ...logo, v: Float32Array.from(thin, (t) => (t ? 0.5 : -0.5)) } : null;
  const checks: Check[] = [
    { id: "lines", label: `Logo lines at least ${mm(s.wall)} wide`, ok: area === 0, detail: area === 0 ? "No part of the logo is thinner than that." : `About ${Math.max(1, Math.round(area))} mm² is thinner and may not print.` },
    { id: "base", label: "Base thick enough", ok: s.base >= s.wall * 2, detail: `${mm(s.base)} (at least ${mm(s.wall * 2)})` },
    { id: "raise", label: "Logo stands out", ok: s.raise >= 0.4, detail: `${mm(s.raise)} high, ${Math.round(s.raise / 0.2)} layers at 0.2 mm` },
    ...walls.map((w, i) => ({ id: `wall${i}`, label: w.label, ok: w.mm >= s.wall, detail: `${mm(w.mm)} (at least ${mm(s.wall)})` })),
    { id: "closed", label: "Closed solid", ok: shut, detail: shut ? "Every edge joins two faces: no holes for the slicer to guess at." : "A face is missing; the slicer may repair it." },
  ];
  const b = bounds(bodies.map((x) => x.mesh));
  return {
    bodies, checks, thin: thinField ? solid(trace(thinField), s.base + s.raise, s.base + s.raise + 0.05) : null,
    size: [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]],
    triangles: bodies.reduce((n, x) => n + x.mesh.tri.length / 3, 0),
  };
}

// ---- files

/** Everything moved onto a 200 mm bed: centred on it, standing on z = 0. */
function onBed(ms: Mesh[]): Mesh[] {
  const { min, max } = bounds(ms);
  return ms.map((m) => move(m, 100 - (min[0] + max[0]) / 2, 100 - (min[1] + max[1]) / 2, -min[2]));
}

/** Binary STL of every body, one color. */
export function stl(model: Model): Uint8Array {
  const ms = onBed(model.bodies.map((b) => b.mesh)), n = ms.reduce((s, m) => s + m.tri.length / 3, 0), out = new Uint8Array(84 + n * 50), d = new DataView(out.buffer);
  out.set(strToU8("Lumeo /print, millimetres".padEnd(80, " ")));
  d.setUint32(80, n, true);
  let o = 84;
  for (const { pos, tri } of ms) for (let i = 0; i < tri.length; i += 3) {
    const p = [tri[i], tri[i + 1], tri[i + 2]].map((k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]]);
    const u = [0, 1, 2].map((k) => p[1][k] - p[0][k]), w = [0, 1, 2].map((k) => p[2][k] - p[0][k]);
    const nrm = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...nrm) || 1;
    for (const x of [...nrm.map((x) => x / l), ...p.flat()]) { d.setFloat32(o, x, true); o += 4; }
    o += 2;
  }
  return out;
}

const join = (ms: Mesh[]): Mesh => ms.reduce((a, m) => ({ pos: a.pos.concat(m.pos), tri: a.tri.concat(m.tri.map((k) => k + a.pos.length / 3)) }), { pos: [], tri: [] } as Mesh);
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * 3MF. Two colors: the base and the logo are two objects, each with its own color, so a multi-color printer (or a pause
 * to swap filament) can tell them apart. One color: one object.
 */
export function threeMf(model: Model, title: string, colors: { base: string; logo: string } | null): Uint8Array {
  const moved = onBed(model.bodies.map((b) => b.mesh)), parts = (p: Part) => join(moved.filter((_, i) => model.bodies[i].part === p));
  const objects = colors ? [{ name: "Base", mesh: parts("base"), color: colors.base }, { name: "Logo", mesh: parts("logo"), color: colors.logo }] : [{ name: title, mesh: join(moved), color: null }];
  const hex = (c: string) => `${c.toUpperCase().replace(/^#?([0-9A-F]{6}).*$/, "#$1")}FF`;
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
    `<metadata name="Title">${esc(title)}</metadata><metadata name="Application">Lumeo</metadata>`,
    "<resources>",
    colors ? `<basematerials id="1">${objects.map((o) => `<base name="${o.name}" displaycolor="${hex(o.color!)}"/>`).join("")}</basematerials>` : "",
    ...objects.map((o, i) => {
      const { pos, tri } = o.mesh, v: string[] = [], t: string[] = [];
      for (let k = 0; k < pos.length; k += 3) v.push(`<vertex x="${+pos[k].toFixed(4)}" y="${+pos[k + 1].toFixed(4)}" z="${+pos[k + 2].toFixed(4)}"/>`);
      for (let k = 0; k < tri.length; k += 3) t.push(`<triangle v1="${tri[k]}" v2="${tri[k + 1]}" v3="${tri[k + 2]}"/>`);
      return `<object id="${i + 2}" type="model" name="${esc(o.name)}"${colors ? ` pid="1" pindex="${i}"` : ""}><mesh><vertices>${v.join("")}</vertices><triangles>${t.join("")}</triangles></mesh></object>`;
    }),
    "</resources>",
    `<build>${objects.map((_, i) => `<item objectid="${i + 2}"/>`).join("")}</build>`,
    "</model>",
  ].join("\n");
  return zipSync({
    "[Content_Types].xml": strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
    "_rels/.rels": strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
    "3D/3dmodel.model": strToU8(xml),
  });
}
