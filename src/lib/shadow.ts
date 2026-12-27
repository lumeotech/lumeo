import { blur } from "./cast.ts";
import type { Mark } from "./logo-mark.ts";
import type { Mesh, Model } from "./print.ts";

/**
 * /shadow: one solid that throws two logos. Lit from the front its shadow is logo A, lit from the side it is logo B.
 * At every height the solid is A's spans (along x) times B's spans (along y), the most material both shadows allow, so
 * a slab between two heights is a grid of blocks with flat sides. The blocks share their corners, which keeps the whole
 * thing one closed surface. Pieces that would hang in the air get a thin post to the rest, and the shadows say what it cost.
 * Millimetres, z up.
 */
export type Span = [number, number];
/** The spans of one logo at one height, left to right, never touching. */
export type Row = Span[];

export const HEIGHT = { min: 40, start: 80, max: 160 } as const;
export const ROWS = 220;
/** Lines are grown to this, and posts are this wide: two passes of a 0.4 mm nozzle and some to spare. */
export const LINE = 1.2;
export const POST = 1.4;
const BASE = { h: 4, edge: 3, bevel: 0.8 };

/** The field between its cells. `x`, `y` in cells, cell centers at .5. */
function sample(m: Pick<Mark, "n" | "field">, x: number, y: number) {
  const u = Math.min(m.n - 1.001, Math.max(0, x - 0.5)), v = Math.min(m.n - 1.001, Math.max(0, y - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, f = m.field, k = j * m.n + i;
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + m.n] * (1 - a) + f[k + m.n + 1] * a) * b;
}

/** A logo as spans, bottom row first, `height` mm tall. Lines thinner than LINE are drawn bolder. */
export function rowsOf(m: Mark, height: number, rows = ROWS): { rows: Row[]; bolder: boolean } {
  // The mark sits in the middle of its square; `scale` is cells per mm.
  const box = markBox(m), scale = box.h / height, long = Math.max(box.w, box.h) / scale, grow = Math.max(0, (LINE / long - m.stroke) / 2);
  const half = box.w / 2 + 2 + grow * long * scale, steps = Math.ceil(half * 2);
  // The outline comes from pixels; without their steps the sides of the solid shine as one smooth face.
  const soft = { n: m.n, field: blur(m.field, m.n, m.n, 3) };
  const out = Array.from({ length: rows }, (_, r) => {
    const y = m.n / 2 + box.h / 2 - ((r + 0.5) / rows) * box.h, row: Row = [];
    let was = -1, from = 0;
    for (let s = 0; s <= steps; s++) {
      const x = -half + s, v = s === steps ? -1 : grow - sample(soft, m.n / 2 + x, y);
      if (v > 0 !== was > 0) {
        const at = (x - 1 + was / (was - v)) / scale;
        if (v > 0) from = at; else if (at - from > 0.1) row.push([from, at]);
      }
      was = v;
    }
    return row;
  });
  return { rows: out, bolder: grow * long > 0.05 };
}

/** The logo's own box in the mark's cells (lib/logo-mark draws the longer side over 80% of the square). */
const markBox = (m: Mark) => ({ w: m.w * m.n * 0.8, h: m.h * m.n * 0.8 });

const overlap = (a: Span, b: Span) => Math.min(a[1], b[1]) > Math.max(a[0], b[0]);

export function addSpan(row: Row, s: Span): Row {
  const near = row.filter((t) => t[0] <= s[1] && s[0] <= t[1]);
  return [...row.filter((t) => !near.includes(t)), [Math.min(s[0], ...near.map((t) => t[0])), Math.max(s[1], ...near.map((t) => t[1]))] as Span].sort((a, b) => a[0] - b[0]);
}

/** What one logo does between two heights: a span's outer edges lean to where they are next; an edge with nowhere to go, as where two spans meet, stands straight up. */
type Move = { lo: Span; hi: Span };
function moves(now: Row, next: Row): Move[] {
  return now.map((s) => {
    const to = next.filter((t) => overlap(s, t)), first = to[0], last = to.at(-1);
    if (!first || !last) return { lo: s, hi: s };
    return { lo: s, hi: [now.find((o) => overlap(o, first)) === s ? first[0] : s[0], now.findLast((o) => overlap(o, last)) === s ? last[1] : s[1]] };
  });
}
type Slab = { x: Move[]; y: Move[] };
const slabsOf = (a: Row[], b: Row[]): Slab[] => a.slice(0, -1).map((row, k) => ({ x: moves(row, a[k + 1]), y: moves(b[k], b[k + 1]) }));

type Block = { k: number; x: Span; y: Span };
/** The pieces no chain of touching blocks joins to the bottom row, each by its lowest and its highest block. */
function loose(slabs: Slab[]): { low: Block; high: Block }[] {
  const start: number[] = [];
  let n = 1;
  for (const s of slabs) { start.push(n); n += s.x.length * s.y.length; }
  // 0 is the ground.
  const up = Int32Array.from({ length: n }, (_, i) => i), find = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  // The lower number wins, so a piece is named after its lowest block.
  const join = (a: number, b: number) => { const p = find(a), q = find(b); up[Math.max(p, q)] = Math.min(p, q); };
  slabs.forEach((s, k) => s.x.forEach((x, i) => s.y.forEach((y, j) => {
    const me = start[k] + i * s.y.length + j;
    if (!k) return join(0, me);
    const under = slabs[k - 1];
    under.x.forEach((ux, ui) => { if (overlap(ux.hi, x.lo)) under.y.forEach((uy, uj) => { if (overlap(uy.hi, y.lo)) join(me, start[k - 1] + ui * under.y.length + uj); }); });
  })));
  const out = new Map<number, { low: Block; high: Block }>();
  slabs.forEach((s, k) => s.x.forEach((x, i) => s.y.forEach((y, j) => {
    const of = find(start[k] + i * s.y.length + j), low = out.get(of)?.low ?? { k, x: x.lo, y: y.lo };
    if (of) out.set(of, { low, high: { k: k + 1, x: x.hi, y: y.hi } });
  })));
  return [...out.values()];
}

const spots = ([a, b]: Span) => (b - a <= POST ? [(a + b) / 2] : Array.from({ length: 9 }, (_, i) => a + POST / 2 + ((b - a - POST) * i) / 8));
const has = (row: Row, x: number) => row.some((s) => s[0] <= x && x <= s[1]);

/** A post from every loose piece down or up to the next solid part, each where the two shadows show the least of it. */
export function hold(a: Row[], b: Row[]): { a: Row[]; b: Row[]; posts: number; loose: number } {
  a = a.slice(); b = b.slice();
  let posts = 0, left = loose(slabsOf(a, b));
  while (left.length && posts < 200) {
    let best = { cost: Infinity, x: 0, y: 0, from: 0, to: 0 };
    for (const [{ k, x, y }, step] of [[left[0].low, -1], [left[0].high, 1]] as const) for (const px of spots(x)) for (const py of spots(y)) {
      let cost = 0, r = k + step;
      for (; r >= 0 && r < a.length; r += step) { const inA = has(a[r], px), inB = has(b[r], py); if (inA && inB) break; cost += +!inA + +!inB; }
      // Down ends on the base; up has to end on something.
      if (r < a.length && cost < best.cost) best = { cost, x: px, y: py, from: Math.max(0, Math.min(r, k)), to: Math.max(r, k) };
    }
    for (let r = best.from; r <= best.to; r++) {
      if (!has(a[r], best.x)) a[r] = addSpan(a[r], [best.x - POST / 2, best.x + POST / 2]);
      if (!has(b[r], best.y)) b[r] = addSpan(b[r], [best.y - POST / 2, best.y + POST / 2]);
    }
    posts++;
    left = loose(slabsOf(a, b));
  }
  return { a, b, posts, loose: left.length };
}

const total = (row: Row) => row.reduce((s, [a, b]) => s + b - a, 0);
/** How much of a logo its shadow gets right, 0 to 1: what is missing and what is extra both count against it. */
export function match(want: Row[], got: Row[], other: Row[]): number {
  let off = 0, all = 0;
  want.forEach((w, r) => {
    const g = other[r].length ? got[r] : [], both = w.reduce((s, [a, b]) => s + g.reduce((t, [c, d]) => t + Math.max(0, Math.min(b, d) - Math.max(a, c)), 0), 0);
    all += total(w); off += total(w) + total(g) - 2 * both;
  });
  return all ? Math.max(0, 1 - off / all) : 0;
}

/** Two spans that meet corner to corner across a height would share one edge between four faces: pull them a hair apart. */
function apart(rows: Row[]): Row[] {
  const out = rows.map((r) => r.map((s) => [...s] as Span));
  for (let k = 1; k < out.length; k++) for (const s of out[k]) for (const t of out[k - 1]) { if (s[0] === t[1]) s[0] += 1e-3; if (s[1] === t[0]) s[1] -= 1e-3; }
  return out;
}

const uniq = (v: number[]) => [...new Set(v)].sort((a, b) => a - b);
const inside = (spans: Span[], v: number) => spans.some((s) => s[0] < v && v < s[1]);

/** The blocks as one surface. `z` has one more entry than there are slabs. */
function surface(slabs: Slab[], z: number[]): Mesh {
  const pos: number[] = [], tri: number[] = [], ids = new Map<string, number>(), none: Slab = { x: [], y: [] };
  const v = (l: number, x: number, y: number) => { const k = `${l},${x},${y}`; let n = ids.get(k); if (n === undefined) { n = pos.length / 3; pos.push(x, y, z[l]); ids.set(k, n); } return n; };
  const levels = z.map((_, l) => {
    const under = slabs[l - 1] ?? none, over = slabs[l] ?? none;
    const bx = under.x.map((m) => m.hi), by = under.y.map((m) => m.hi), ax = over.x.map((m) => m.lo), ay = over.y.map((m) => m.lo);
    return { bx, by, ax, ay, xs: uniq([...bx, ...ax].flat()), ys: uniq([...by, ...ay].flat()) };
  });
  // Floors and roofs: wherever only one side of a height is filled.
  levels.forEach(({ bx, by, ax, ay, xs, ys }, l) => {
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
      const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2, below = inside(bx, x) && inside(by, y), above = inside(ax, x) && inside(ay, y);
      if (below === above) continue;
      const [p, q, r, s] = [v(l, xs[i], ys[j]), v(l, xs[i + 1], ys[j]), v(l, xs[i + 1], ys[j + 1]), v(l, xs[i], ys[j + 1])];
      tri.push(...(below ? [p, q, r, p, r, s] : [p, r, q, p, s, r]));
    }
  });
  // A wall runs along x or y; its two edges also take the corners other blocks have on them.
  const wall = (lo: number[], hi: number[]) => {
    for (let i = 0, j = 0; i < lo.length - 1 || j < hi.length - 1;) {
      if (j === hi.length - 1 || (i < lo.length - 1 && (i + 1) * (hi.length - 1) <= (j + 1) * (lo.length - 1))) tri.push(lo[i], lo[++i], hi[j]);
      else tri.push(lo[i], hi[j + 1], hi[j++]);
    }
  };
  const along = (all: number[], [a, b]: Span) => all.filter((n) => n >= a && n <= b);
  slabs.forEach((s, l) => {
    const lo = levels[l], hi = levels[l + 1];
    for (const x of s.x) for (const y of s.y) {
      const x0 = along(lo.xs, x.lo), x1 = along(hi.xs, x.hi), y0 = along(lo.ys, y.lo), y1 = along(hi.ys, y.hi);
      wall(x0.map((n) => v(l, n, y.lo[0])), x1.map((n) => v(l + 1, n, y.hi[0])));
      wall(y0.map((n) => v(l, x.lo[1], n)), y1.map((n) => v(l + 1, x.hi[1], n)));
      wall(x0.map((n) => v(l, n, y.lo[1])).reverse(), x1.map((n) => v(l + 1, n, y.hi[1])).reverse());
      wall(y0.map((n) => v(l, x.lo[0], n)).reverse(), y1.map((n) => v(l + 1, x.hi[0], n)).reverse());
    }
  });
  return { pos, tri };
}

export type Sculpture = { mesh: Mesh; model: Model; size: [number, number, number]; posts: number; loose: number; bolder: boolean; match: { a: number; b: number } };

/** The solid for logo `a` (seen from the front) and logo `b` (seen from the right), on a small base. */
export function sculpt(a: Mark, b: Mark, height: number, rows = ROWS): Sculpture {
  const h = Math.min(HEIGHT.max, Math.max(HEIGHT.min, Number.isFinite(height) ? height : HEIGHT.start)), A = rowsOf(a, h, rows), B = rowsOf(b, h, rows), held = hold(A.rows, B.rows);
  const X = apart(held.a), Y = apart(held.b), wide = (r: Row[]) => Math.max(...r.flat(2).map(Math.abs)) + BASE.edge, w = wide(X), d = wide(Y);
  const box = (m: number): Move => ({ lo: [-m, m], hi: [-m, m] }), top = (m: number): Move => ({ lo: [-m, m], hi: [BASE.bevel - m, m - BASE.bevel] });
  const slabs = [{ x: [box(w)], y: [box(d)] }, { x: [top(w)], y: [top(d)] }, ...slabsOf(X, Y)];
  const z = [0, BASE.h - BASE.bevel, ...X.map((_, r) => BASE.h + (r * h) / (rows - 1))], mesh = surface(slabs, z), size: [number, number, number] = [w * 2, d * 2, BASE.h + h];
  return {
    mesh, size, posts: held.posts, loose: held.loose, bolder: A.bolder || B.bolder,
    model: { bodies: [{ part: "base", mesh }], size, triangles: mesh.tri.length / 3, checks: [], thin: null },
    match: { a: match(A.rows, held.a, held.b), b: match(B.rows, held.b, held.a) },
  };
}

// ---- the share link

type Kit = { id: string } | { packed: string };
/** Ready-made kits go by name, any other logo travels packed after the #, the two parted by a ~. */
export function shadowLink(origin: string, a: Kit, b: Kit, height: number): string {
  const q = new URLSearchParams({ ...("id" in a ? { a: a.id } : {}), ...("id" in b ? { b: b.id } : {}), h: String(Math.round(height)) }), pack = (k: Kit) => ("packed" in k ? k.packed : "");
  return `${origin}/shadow?${q}${"packed" in a || "packed" in b ? `#${pack(a)}~${pack(b)}` : ""}`;
}
export function readShadowLink(search: string, hash: string): { a: { kit: string | null; packed: string | null }; b: { kit: string | null; packed: string | null }; height: number } {
  const q = new URLSearchParams(search), [a = "", b = ""] = hash.replace(/^#/, "").split("~"), h = Number(q.get("h"));
  return { a: { kit: q.get("a"), packed: a || null }, b: { kit: q.get("b"), packed: b || null }, height: h >= HEIGHT.min && h <= HEIGHT.max ? Math.round(h) : HEIGHT.start };
}
