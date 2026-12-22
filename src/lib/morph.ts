import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { blend, contrast, hexToRgb, rgbToHex } from "./color.ts";
import { cleanSide, type Side } from "./collab.ts";
import { from64, to64, unpackLogo, type Pixels } from "./game/link.ts";

/**
 * Morph (/morph): one logo turns into another. Each logo's outlines are traced from a soft mask, resampled to the same
 * number of points, and the points are lined up so each one travels the shortest way to its partner. Holes go to holes,
 * outer shapes to outer shapes; a shape with no partner grows from, or shrinks into, its own middle. Pure, so all of it is tested.
 */
export type Pt = [number, number];
export type Loop = Pt[];
/** One outline on its way from A to B: the same number of points on both sides, point i of `a` becomes point i of `b`. */
export type Pair = { a: Loop; b: Loop; hole: boolean };

// ---- tracing ---------------------------------------------------------------------------------------------------

/**
 * Closed outlines where `field` (w × h, 0 outside to 1 inside) crosses `level`, by marching squares with the crossing
 * found between samples, so a soft edge gives a smooth line. The field is read as 0 past its border, so every loop closes.
 */
export function trace(field: ArrayLike<number>, w: number, h: number, level = 0.5): Loop[] {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : field[y * w + x]);
  // A point on a cell edge, keyed by the edge: horizontal edges (x, y)-(x+1, y) and vertical edges (x, y)-(x, y+1).
  const key = (x: number, y: number, v: 0 | 1) => ((y + 1) * (w + 2) + (x + 1)) * 2 + v;
  const point = (x: number, y: number, v: 0 | 1): Pt => {
    const p = at(x, y), q = v ? at(x, y + 1) : at(x + 1, y), k = p === q ? 0.5 : (level - p) / (q - p);
    return v ? [x, y + k] : [x + k, y];
  };
  const next = new Map<number, number>(), where = new Map<number, Pt>();
  const link = (a: [number, number, 0 | 1], b: [number, number, 0 | 1]) => {
    const ka = key(...a), kb = key(...b);
    if (!where.has(ka)) where.set(ka, point(...a));
    if (!where.has(kb)) where.set(kb, point(...b));
    next.set(ka, kb);
  };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const tl = at(x, y) >= level, tr = at(x + 1, y) >= level, br = at(x + 1, y + 1) >= level, bl = at(x, y + 1) >= level;
    const c = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0);
    if (c === 0 || c === 15) continue;
    // Edges of this cell: top, right, bottom, left. Each segment runs with the inside on its right (y down).
    const T: [number, number, 0 | 1] = [x, y, 0], R: [number, number, 0 | 1] = [x + 1, y, 1], B: [number, number, 0 | 1] = [x, y + 1, 0], L: [number, number, 0 | 1] = [x, y, 1];
    const mid = (at(x, y) + at(x + 1, y) + at(x + 1, y + 1) + at(x, y + 1)) / 4 >= level;
    switch (c) {
      case 1: link(L, B); break;
      case 2: link(B, R); break;
      case 3: link(L, R); break;
      case 4: link(R, T); break;
      case 5: if (mid) { link(L, T); link(R, B); } else { link(L, B); link(R, T); } break;
      case 6: link(B, T); break;
      case 7: link(L, T); break;
      case 8: link(T, L); break;
      case 9: link(T, B); break;
      case 10: if (mid) { link(T, R); link(B, L); } else { link(T, L); link(B, R); } break;
      case 11: link(T, R); break;
      case 12: link(R, L); break;
      case 13: link(R, B); break;
      case 14: link(B, L); break;
    }
  }
  const loops: Loop[] = [], used = new Set<number>();
  for (const start of next.keys()) {
    if (used.has(start)) continue;
    const loop: Loop = [];
    for (let k: number | undefined = start; k !== undefined && !used.has(k); k = next.get(k)) { used.add(k); loop.push(where.get(k)!); }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

// ---- measuring and resampling ----------------------------------------------------------------------------------

/** Signed area: positive when the loop runs clockwise on screen (y down). */
export const area = (l: Loop) => l.reduce((s, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return s + x * v - u * y; }, 0) / 2;
export const perimeter = (l: Loop) => l.reduce((s, p, i) => s + Math.hypot(l[(i + 1) % l.length][0] - p[0], l[(i + 1) % l.length][1] - p[1]), 0);
export const centroid = (l: Loop): Pt => { const n = l.length || 1; return [l.reduce((s, p) => s + p[0], 0) / n, l.reduce((s, p) => s + p[1], 0) / n]; };

/** `n` points evenly spaced along the closed loop, starting at its first point. */
export function resample(l: Loop, n: number): Loop {
  const total = perimeter(l);
  if (l.length < 2 || total === 0) return Array.from({ length: n }, () => [...(l[0] ?? [0, 0])] as Pt);
  const out: Loop = [], step = total / n;
  let i = 0, walked = 0, seg = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]);
  for (let k = 0; k < n; k++) {
    const want = k * step;
    while (walked + seg < want && i < l.length - 1) { walked += seg; i++; const a = l[i], b = l[(i + 1) % l.length]; seg = Math.hypot(b[0] - a[0], b[1] - a[1]); }
    const a = l[i], b = l[(i + 1) % l.length], u = seg ? (want - walked) / seg : 0;
    out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
  }
  return out;
}

/** Each loop's points made a little rounder, so a traced pixel stair does not show once the logo is drawn large. */
export const smooth = (l: Loop, passes = 2): Loop => {
  let p = l;
  for (let k = 0; k < passes; k++) p = p.map((q, i) => { const a = p[(i - 1 + p.length) % p.length], b = p[(i + 1) % p.length]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; });
  return p;
};

// ---- matching --------------------------------------------------------------------------------------------------

/**
 * `b` turned to line up with `a` (same length): the same direction round, and starting at the point that makes the
 * total travel least once both are centred on their middles, so a shape that only moves or grows does not twist.
 */
export function align(a: Loop, b: Loop): Loop {
  const n = a.length, same = Math.sign(area(a)) === Math.sign(area(b)) || area(a) === 0 || area(b) === 0, bb = same ? b : [...b].reverse();
  const [ax, ay] = centroid(a), [bx, by] = centroid(bb);
  let best = 0, least = Infinity;
  for (let o = 0; o < n; o++) {
    let d = 0;
    for (let i = 0; i < n && d < least; i++) { const p = a[i], q = bb[(i + o) % n]; d += (p[0] - ax - q[0] + bx) ** 2 + (p[1] - ay - q[1] + by) ** 2; }
    if (d < least) { least = d; best = o; }
  }
  return Array.from({ length: n }, (_, i) => bb[(i + best) % n]);
}

/** Which loops are holes: those inside an odd number of the others. */
export function holes(loops: Loop[]): boolean[] {
  const inside = ([x, y]: Pt, l: Loop) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [xi, yi] = l[i], [xj, yj] = l[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  return loops.map((l, i) => loops.filter((m, j) => j !== i && Math.abs(area(m)) > Math.abs(area(l)) && inside(l[0], m)).length % 2 === 1);
}

/** The most loops a side keeps, and the points all pairs share between them. */
export const MOST_LOOPS = 32, BUDGET = 2400;

/**
 * Every outline of A paired with one of B. Outer shapes pair with outer shapes and holes with holes, the biggest first,
 * each with the partner nearest in place and size. One left over grows from, or shrinks into, its own middle. Loops
 * smaller than `tiny` of the largest are dropped as specks.
 */
export function pairUp(A: Loop[], B: Loop[], tiny = 0.002): Pair[] {
  const prep = (ls: Loop[]) => {
    const big = Math.max(0, ...ls.map((l) => Math.abs(area(l))));
    const kept = ls.filter((l) => Math.abs(area(l)) >= big * tiny).sort((p, q) => Math.abs(area(q)) - Math.abs(area(p))).slice(0, MOST_LOOPS);
    const h = holes(kept);
    return kept.map((l, i) => ({ l, hole: h[i], c: centroid(l), s: Math.sqrt(Math.abs(area(l))), len: perimeter(l) }));
  };
  const a = prep(A), b = prep(B), pairs: { a: (typeof a)[number] | null; b: (typeof b)[number] | null; hole: boolean }[] = [];
  const taken = new Set<number>();
  for (const x of a) {
    let pick = -1, least = Infinity;
    b.forEach((y, j) => { if (taken.has(j) || y.hole !== x.hole) return; const d = Math.hypot(x.c[0] - y.c[0], x.c[1] - y.c[1]) + Math.abs(x.s - y.s); if (d < least) { least = d; pick = j; } });
    if (pick >= 0) taken.add(pick);
    pairs.push({ a: x, b: pick >= 0 ? b[pick] : null, hole: x.hole });
  }
  b.forEach((y, j) => { if (!taken.has(j)) pairs.push({ a: null, b: y, hole: y.hole }); });
  const lengths = pairs.map((p) => Math.max(p.a?.len ?? 0, p.b?.len ?? 0)), sum = lengths.reduce((s, v) => s + v, 0) || 1;
  return pairs.map((p, i) => {
    const n = Math.max(24, Math.min(720, Math.round((BUDGET * lengths[i]) / sum)));
    const ra = p.a ? resample(p.a.l, n) : null, rb = p.b ? resample(p.b.l, n) : null;
    // A shape with no partner: its partner is its own middle, so it grows out of or shrinks into one point.
    const dot = (c: Pt): Loop => Array.from({ length: n }, () => [c[0], c[1]] as Pt);
    const la = ra ?? dot(p.b!.c), lb = rb ?? dot(p.a!.c);
    return { a: la, b: ra && rb ? align(la, lb) : lb, hole: p.hole };
  });
}

/** Loops `t` of the way from A to B. */
export const between = (pairs: Pair[], t: number): Loop[] => pairs.map((p) => p.a.map((q, i) => [q[0] * (1 - t) + p.b[i][0] * t, q[1] * (1 - t) + p.b[i][1] * t] as Pt));

/** Loops moved into a box of side 1 centred on 0, all by the same amount, so two logos share one frame. Also the shift and scale used. */
export function normalise(loops: Loop[]): { loops: Loop[]; cx: number; cy: number; side: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of loops) for (const [x, y] of l) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (!loops.length) return { loops, cx: 0, cy: 0, side: 1 };
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, side = Math.max(x1 - x0, y1 - y0) || 1;
  return { loops: loops.map((l) => l.map(([x, y]) => [(x - cx) / side, (y - cy) / side] as Pt)), cx, cy, side };
}

// ---- color ----------------------------------------------------------------------------------------------------

/** The color the logo is drawn in on a kit's ground: its first other color that reads there (3:1), else whichever reads best, white and near-black included. */
export function inkFor(colors: string[]): string {
  const ground = colors[0], rest = colors.slice(1);
  return rest.find((c) => contrast(c, ground) >= 3) ?? [...rest, "#FFFFFF", "#0B0B0F"].reduce((b, c) => (contrast(c, ground) > contrast(b, ground) ? c : b));
}
/** `t` of the way from color `a` to color `b`. */
export const mix = (a: string, b: string, t: number) => rgbToHex(blend(hexToRgb(b), hexToRgb(a), t));

// ---- timing ----------------------------------------------------------------------------------------------------

export const SECONDS = { least: 3, most: 6, start: 4 } as const;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
/** How far the morph is (0: logo A, 1: logo B) at `t` of a clip `seconds` long: A holds, it morphs, B holds. `back`: it returns to A in the second half, for a GIF that loops without a jump. */
export function progress(t: number, seconds: number, back = false): number {
  if (back) { const half = seconds / 2; return t <= half ? progress(t, half) : progress(seconds - t, half); }
  const hold = Math.min(0.9, seconds * 0.18), run = seconds - 2 * hold;
  return easeInOut(Math.min(1, Math.max(0, (t - hold) / run)));
}

// ---- the link --------------------------------------------------------------------------------------------------

export const STYLES = [
  { id: "flat", name: "Flat" },
  { id: "chrome", name: "Chrome" },
  { id: "liquid", name: "Liquid" },
] as const;
export type StyleId = (typeof STYLES)[number]["id"];
export const FORMATS = [
  { id: "16x9", name: "16:9", w: 1920, h: 1080 },
  { id: "1x1", name: "Square", w: 1080, h: 1080 },
] as const;
export type FormatId = (typeof FORMATS)[number]["id"];
export type Morph = { a: Side; b: Side; style: StyleId; seconds: number; names: boolean };
const PREFIX = "m1", MAX_LINK = 9000;
const cleanSeconds = (v: unknown) => (typeof v === "number" && v >= SECONDS.least && v <= SECONDS.most ? Math.round(v * 2) / 2 : SECONDS.start);

/** The part after the #, which browsers never send to a server: both sides' names and colors, the style, and each logo as a small picture. */
export function encodeMorph(m: Morph, logos: { a: Uint8Array; b: Uint8Array }): string {
  const side = (s: Side) => [s.name, s.colors.map((x) => x.slice(1).toUpperCase()).join("")];
  const words = JSON.stringify([STYLES.findIndex((s) => s.id === m.style), m.seconds, m.names ? 1 : 0, side(m.a), side(m.b)]);
  return `${PREFIX}.${to64(deflateSync(strToU8(words), { level: 9 }))}.${to64(logos.a)}.${to64(logos.b)}`;
}

/** A morph from the part after the #, or null when anything about it is off. */
export function decodeMorph(fragment: string): { morph: Morph; logos: { a: Pixels; b: Pixels } } | null {
  const s = fragment.replace(/^#/, "");
  if (s.length > MAX_LINK || !/^m1\.[\w-]+\.[\w-]+\.[\w-]+$/.test(s)) return null;
  try {
    const [, words, pa, pb] = s.split("."), v: unknown = JSON.parse(strFromU8(inflateSync(from64(words), { out: new Uint8Array(1024) })));
    if (!Array.isArray(v) || v.length !== 5) return null;
    const side = (x: unknown) => (Array.isArray(x) && typeof x[1] === "string" && /^([\dA-F]{6}){2,4}$/.test(x[1]) ? cleanSide({ name: x[0], colors: x[1].match(/.{6}/g)!.map((c) => `#${c}`), hub: null }) : null);
    const a = side(v[3]), b = side(v[4]), la = unpackLogo(from64(pa)), lb = unpackLogo(from64(pb));
    if (!a || !b || !la || !lb) return null;
    return { morph: { a, b, style: STYLES[typeof v[0] === "number" ? v[0] : -1]?.id ?? "chrome", seconds: cleanSeconds(v[1]), names: v[2] === 1 }, logos: { a: la, b: lb } };
  } catch { return null; }
}
