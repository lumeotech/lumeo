import { contrast, hexToRgb, rgbToHex, type RGB } from "./color.ts";
import { labelAt, smoothDistanceAt, type Mark } from "./logo-mark.ts";

/**
 * A logo made of cells that mends itself. The cells sit on a six-sided lattice. Each one carries two things: a copy of the
 * plan (the logo) and where in the plan it believes it sits. `decide` is the whole rule book, and it is only ever shown the
 * six cells around one place: a neighbor that believes it sits at P says "then you are the one next to P". From that the
 * place learns whether a cell is missing there, which one, and so its color. Nothing counts cells, looks at the picture as
 * a whole or tells a cell where it is. Lengths are in the logo's longer side, x right and y down.
 */
export type Plan = {
  /** Slots in a row of the lattice, and rows. Rows lean: going down a row moves half a cell right. */
  W: number; H: number;
  /** From one cell's center to the next. */
  pitch: number;
  /** Which color belongs at each place, or -1 where the logo has none. `colors.length` is a joining cell. */
  at: Int8Array;
  colors: string[];
  /** The places that belong to the logo, their middles, and the six corners each tile is cut to. */
  places: Int32Array; mid: Float32Array; corners: Float32Array;
  /** Loose parts the logo came in, and the joining cells that hold them together. */
  parts: number; joins: number;
};
/** One body: per slot what its cell believes (a place in the plan, plus 1) or 0 for no cell. The rest is only for drawing: when a cell came, from which side, and when it was cut away. */
export type Body = { cells: Int32Array; born: Float32Array; from: Int8Array; died: Float32Array; live: number; tick: number; /** Goes up with every change. */ rev: number; /** Something can still grow. */ awake: boolean };

const ROW = Math.sqrt(3) / 2, WANT = 2400, MOST = 5200, NEVER = -1e3;
/** Chance that a gap is filled in one step by the cells around it. No cell waits for a clock, so the edge stays uneven. */
export const GROW = 0.55;
/** The six steps on the lattice: right, down right, down left, left, up left, up right. */
export const steps = (W: number) => [1, W, W - 1, -1, -W, 1 - W];

/**
 * What an empty slot does next: the place in the plan (plus 1) of the cell that grows there, or 0 to stay empty. It is told
 * what the six cells around it believe (`near`, 0 where there is none), the six steps of the lattice `D`, its own copy of the
 * plan and a number from 0 to 1. Neighbors that contradict each other leave the slot empty, so two bodies never grow into one.
 */
export function decide(near: ArrayLike<number>, D: readonly number[], plan: Int8Array, dice: number): number {
  let place = 0;
  for (let d = 0; d < 6; d++) {
    if (!near[d]) continue;
    const says = near[d] - D[d];
    if (place && says !== place) return 0;
    place = says;
  }
  return place && plan[place - 1] >= 0 && dice < GROW ? place : 0;
}

/** A number from 0 to 1 for this slot in this step, the same on every machine. */
export function diceAt(tick: number, slot: number, seed = 0): number {
  let h = Math.imul(slot + 1, 0x9e3779b1) ^ Math.imul(tick + 1, 0x85ebca6b) ^ Math.imul(seed + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** One step for every slot at once: each goes by what its neighbors held before the step. Gives the number of new cells. */
export function step(b: Body, p: Plan, now = 0, seed = 0): number {
  const { W, H, at } = p, D = steps(W), was = b.cells, near = new Int32Array(6), grown: number[] = [];
  let open = false;
  for (let i = W + 1, end = W * (H - 1) - 1; i < end; i++) {
    if (was[i]) continue;
    let any = 0;
    for (let d = 0; d < 6; d++) any |= near[d] = was[i + D[d]];
    if (!any) continue;
    const place = decide(near, D, at, diceAt(b.tick, i, seed));
    if (!place) { open ||= decide(near, D, at, 0) > 0; continue; }
    grown.push(i, place);
    let d = Math.floor(diceAt(b.tick, i, seed + 7) * 6); while (!near[d]) d = (d + 1) % 6;
    b.born[i] = now; b.from[i] = d;
  }
  for (let k = 0; k < grown.length; k += 2) b.cells[grown[k]] = grown[k + 1];
  b.live += grown.length / 2; b.tick++; b.awake = open || grown.length > 0;
  if (grown.length) b.rev++;
  return grown.length / 2;
}

const bare = (n: number): Body => ({ cells: new Int32Array(n), born: new Float32Array(n).fill(NEVER), from: new Int8Array(n), died: new Float32Array(n).fill(NEVER), live: 0, tick: 0, rev: 0, awake: true });
/** The whole logo. */
export function whole(p: Plan): Body {
  const b = bare(p.W * p.H);
  for (const i of p.places) b.cells[i] = i + 1;
  b.live = p.places.length; b.awake = false;
  return b;
}
/** The share of the logo's places that hold the right cell. */
export function rightShare(b: Body, p: Plan): number { let n = 0; for (const i of p.places) if (b.cells[i] === i + 1) n++; return n / p.places.length; }

/** Takes away every cell a brush of radius `r` passes over from one point to another. */
export function wipe(b: Body, p: Plan, x0: number, y0: number, x1: number, y1: number, r: number, now = 0): number {
  const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1e-12;
  let gone = 0;
  for (let k = 0; k < p.places.length; k++) {
    const i = p.places[k];
    if (!b.cells[i]) continue;
    const x = p.mid[k * 2] - x0, y = p.mid[k * 2 + 1] - y0, t = Math.min(1, Math.max(0, (x * dx + y * dy) / l));
    if ((x - t * dx) ** 2 + (y - t * dy) ** 2 < r * r) { b.cells[i] = 0; b.died[i] = now; b.live--; gone++; }
  }
  if (gone) { b.awake = true; b.rev++; }
  return gone;
}

/** The pieces a body has come apart into, largest first, each a body of its own that keeps what its cells believed. */
export function pieces(b: Body, W: number): Body[] {
  const D = steps(W), seen = new Uint8Array(b.cells.length), out: Body[] = [];
  for (let s = 0; s < b.cells.length; s++) {
    if (!b.cells[s] || seen[s]) continue;
    const q = [s], one = bare(b.cells.length); seen[s] = 1; one.tick = b.tick;
    for (let k = 0; k < q.length; k++) {
      const i = q[k]; one.cells[i] = b.cells[i]; one.born[i] = b.born[i]; one.from[i] = b.from[i];
      for (const d of D) if (b.cells[i + d] && !seen[i + d]) { seen[i + d] = 1; q.push(i + d); }
    }
    one.live = q.length; out.push(one);
  }
  return out.sort((a, c) => c.live - a.live);
}

/** The smallest piece that stays when others are around: less is a crumb and falls off. */
export const CRUMB = 12;
/** A straight cut that leaves two pieces of a fair size and, wherever the logo allows it, no third one, from one end to the other. `turn` picks where to start looking, so that the next cut runs another way. Null when there is nothing to cut. */
export function halve(b: Body, p: Plan, turn = 0): [number, number, number, number] | null {
  let line: [number, number, number, number] | null = null, most = 0;
  for (let k = 0; k < 60; k++) {
    const a = -0.24 + (turn * 5 + k) * (Math.PI / 12), off = [0, 0.07, -0.07, 0.15, -0.15][Math.floor(k / 12)], c = Math.cos(a), s = Math.sin(a), at: [number, number, number, number] = [-c - s * off, -s + c * off, c - s * off, s + c * off];
    const t = { ...b, cells: b.cells.slice(), died: b.died.slice() }; wipe(t, p, ...at, 0.8 * p.pitch);
    const [, two, ...rest] = pieces(t, p.W).map((q) => q.live), extra = rest.reduce((n, q) => n + q, 0), worth = ((two ?? 0) - 2 * extra) * (rest[0] >= CRUMB ? 0.1 : 1);
    if (worth > most) { most = worth; line = at; }
    if (worth > 0.3 * b.live) break;
  }
  return line;
}

/** Cuts the logo into cells. Null for a logo with no clear shape. `want` is about how many cells it should get. */
export function planOf(m: Mark, want = WANT): Plan | null {
  let area = 0;
  for (const d of m.field) if (d < 0) area++;
  area /= (0.8 * m.n) ** 2;
  if (area < 0.004) return null;
  // Thin lines need smaller cells, or a line would be one cell wide and full of holes.
  const pitch = Math.max(Math.sqrt(area / (MOST * ROW)), Math.min(Math.sqrt(area / (want * ROW)), m.stroke / 2.6));
  const H = 2 * Math.ceil((m.h / 2 + 0.03) / (pitch * ROW)) + 7, cols = 2 * Math.ceil((m.w / 2 + 0.03) / pitch) + 7, W = cols + (H >> 1) + 1, D = steps(W);
  const X = (i: number) => ((i % W) - (H >> 1) - (cols - 1) / 2 + ((i / W) | 0) / 2) * pitch, Y = (i: number) => (((i / W) | 0) - (H - 1) / 2) * pitch * ROW;
  const at = new Int8Array(W * H).fill(-1), inner = (i: number) => { const q = i % W, r = (i / W) | 0; return r > 1 && r < H - 2 && q > 1 && q < W - 2; };
  for (let i = 0; i < at.length; i++) if (inner(i) && smoothDistanceAt(m, X(i), Y(i)) < 0) at[i] = Math.max(0, labelAt(m, X(i), Y(i), pitch));

  // Cells only talk to the ones they touch, so a logo in loose parts is held together by pale cells, two wide.
  const JOIN = m.colors.length, part = new Int32Array(at.length);
  let parts = 0, joins = 0;
  for (let s = 0; s < at.length; s++) {
    if (at[s] < 0 || part[s]) continue;
    const q = [s]; part[s] = ++parts;
    for (let k = 0; k < q.length; k++) for (const d of D) if (at[q[k] + d] >= 0 && !part[q[k] + d]) { part[q[k] + d] = parts; q.push(q[k] + d); }
    if (q.length < 4) { for (const i of q) { at[i] = -1; part[i] = 0; } parts--; }
  }
  /** The shortest ways through empty slots from one part to each part it can see. */
  type Way = { a: number; b: number; path: number[] };
  const ways: Way[] = [];
  for (let a = 1; a <= parts && parts > 1; a++) {
    const back = new Int32Array(at.length).fill(-1), q: number[] = [], met = new Set<number>();
    for (let i = 0; i < part.length; i++) if (part[i] === a) { back[i] = i; q.push(i); }
    for (let k = 0; k < q.length; k++) for (const d of D) {
      const j = q[k] + d;
      if (back[j] >= 0 || !inner(j)) continue;
      if (part[j]) { if (part[j] > a && !met.has(part[j])) { met.add(part[j]); const path: number[] = []; for (let i = q[k]; back[i] !== i; i = back[i]) path.push(i); ways.push({ a, b: part[j], path }); } continue; }
      back[j] = q[k]; q.push(j);
    }
  }
  ways.sort((x, y) => x.path.length - y.path.length);
  const group = Array.from({ length: parts + 1 }, (_, i) => i), top = (i: number): number => (group[i] === i ? i : top(group[i])), longest = new Array<number>(parts + 1).fill(0);
  const join = (w: Way) => { for (const i of w.path) for (const j of [i, i + 1]) if (inner(j) && at[j] < 0) { at[j] = JOIN; joins++; } };
  const spare: Way[] = [];
  for (const w of ways) if (top(w.a) === top(w.b)) spare.push(w); else { group[top(w.a)] = top(w.b); join(w); for (const e of [w.a, w.b]) longest[e] = Math.max(longest[e], w.path.length); }
  // A ring of rays is joined all the way round, not all but one.
  for (const w of spare) if (w.path.length <= 1.15 * Math.min(longest[w.a], longest[w.b]) + 1) join(w);

  const places = Int32Array.from([...at.keys()].filter((i) => at[i] >= 0));
  if (places.length < 60) return null;
  /** The corner at the top (0) or the bottom (1) of a slot, which three cells share: moved a little so that no two tiles are alike, and onto the logo's own outline at its edge. */
  const known = new Map<number, [number, number]>();
  const corner = (i: number, low: number): [number, number] => {
    const key = i * 2 + low, had = known.get(key);
    if (had) return had;
    const a = diceAt(1, key) * Math.PI * 2, three = low ? [i, i + W, i + W - 1] : [i, i - W, i - W + 1], by = three.every((j) => at[j] === at[i]) ? pitch * 0.2 * Math.sqrt(diceAt(2, key)) : 0;
    let x = X(i) + Math.cos(a) * by, y = Y(i) + (low ? 1 : -1) * pitch / Math.sqrt(3) + Math.sin(a) * by;
    const real = three.filter((j) => at[j] >= 0 && at[j] < JOIN).length;
    if (real && real < 3 && !three.some((j) => at[j] === JOIN)) for (let k = 0; k < 2; k++) {
      const e = 0.004, d = smoothDistanceAt(m, x, y), gx = (smoothDistanceAt(m, x + e, y) - smoothDistanceAt(m, x - e, y)) / (2 * e), gy = (smoothDistanceAt(m, x, y + e) - smoothDistanceAt(m, x, y - e)) / (2 * e), g = Math.hypot(gx, gy) || 1, to = Math.max(-0.62 * pitch, Math.min(0.62 * pitch, d));
      x -= (gx / g) * to; y -= (gy / g) * to;
    }
    // Where two colors meet, onto the line between them: letters inside a logo keep straight edges.
    const one = at[three[0]], x0 = x, y0 = y;
    if (real === 3 && three.some((j) => at[j] !== one)) for (let k = 0; k < 4; k++) {
      let n = 0, ox = 0, oy = 0;
      for (let j = 0; j < 60; j++) { const r = 0.8 * pitch * Math.sqrt((j + 0.5) / 60), t = j * 2.39996, u = r * Math.cos(t), v = r * Math.sin(t); if (labelAt(m, x + u, y + v) === one) { n++; ox += u; oy += v; } }
      const l = Math.hypot(ox, oy), by = (0.5 - n / 60) * 1.3 * pitch; if (!l) break;
      x += (ox / l) * by; y += (oy / l) * by;
      const far = Math.hypot(x - x0, y - y0) / (0.6 * pitch); if (far > 1) { x = x0 + (x - x0) / far; y = y0 + (y - y0) / far; }
    }
    known.set(key, [x, y]);
    return [x, y];
  };
  const mid: Float32Array = new Float32Array(places.length * 2), corners: Float32Array = new Float32Array(places.length * 12);
  places.forEach((i, k) => {
    mid[k * 2] = X(i); mid[k * 2 + 1] = Y(i);
    [corner(i + W, 0), corner(i, 1), corner(i + W - 1, 0), corner(i - W, 1), corner(i, 0), corner(i - W + 1, 1)].forEach((c, j) => corners.set(c, k * 12 + j * 2));
  });
  return { W, H, pitch, at, colors: m.colors, places, mid, corners, parts, joins };
}

export const BRUSHES = { thin: 5, medium: 16, wide: 34 } as const;
export type Brush = keyof typeof BRUSHES;
export const SPEEDS = { slow: 0.4, normal: 1, fast: 2.2 } as const;
export type Speed = keyof typeof SPEEDS;
/** Steps a second at normal speed: about three seconds for half a logo, however many cells away its far end is. */
export function paceOf(p: Plan): number {
  const b = whole(p), line = halve(b, p); if (!line) return 24;
  wipe(b, p, ...line, 0.8 * p.pitch);
  const half = pieces(b, p.W)[0]; let n = 0;
  while (half.awake && n < 1500) { step(half, p); n++; }
  return Math.min(110, Math.max(22, n / 2.4));
}

export type Setup = { brush: Brush; speed: Speed };
export function healLink(origin: string, kit: { id: string } | { packed: string }, s: Setup): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), ...(s.brush === "thin" ? {} : { brush: s.brush }), ...(s.speed === "normal" ? {} : { speed: s.speed }) }).toString();
  return `${origin}/heal${q ? `?${q}` : ""}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readHealLink(search: string, hash: string): Setup & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), brush = q.get("brush") as Brush, speed = q.get("speed") as Speed;
  return { kit: q.get("kit"), packed: hash.replace(/^#/, "") || null, brush: Object.hasOwn(BRUSHES, brush) ? brush : "thin", speed: Object.hasOwn(SPEEDS, speed) ? speed : "normal" };
}

const toward = (hex: string, to: RGB, k: number) => { const c = hexToRgb(hex); return rgbToHex(c.map((v, i) => Math.round(v + (to[i] - v) * k)) as RGB); };
const apart = (a: string, b: string) => { const x = hexToRgb(a), y = hexToRgb(b), m = (x[0] + y[0]) / 512; return Math.sqrt((2 + m) * (x[0] - y[0]) ** 2 + 4 * (x[1] - y[1]) ** 2 + (3 - m) * (x[2] - y[2]) ** 2); };
const vivid = (hex: string) => { const c = hexToRgb(hex); return (Math.max(...c) - Math.min(...c)) / 255; };
/** The ground every color of the logo stands out from, out of the brand's own colors and their deep and pale versions; what new cells shine in; and the joining cells, a pale version of the logo's strongest color. */
export function colorsOf(tiles: string[], brand: string[]): { ground: string; glow: string; join: string } {
  const own = [...new Set([...brand, ...tiles])], from = [...own, ...own.map((c) => toward(c, [12, 8, 26], 0.5)), ...own.map((c) => toward(c, [255, 255, 255], 0.86)), "#F2F0EA", "#17181D"];
  const worth = (g: string) => { const near = Math.min(...tiles.map((t) => contrast(g, t))); return (near < 1.6 ? 4 * near - 8 : 0) + Math.min(near, 2.2) + 0.8 * vivid(g) * (Math.max(...hexToRgb(g)) / 255) ** 2 - (contrast(g, "#000000") < 2.2 ? 0.7 : 0) + Math.min(...tiles.map((t) => apart(g, t))) / 900; };
  const ground = from.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  const glow = ["#FFF23A", "#FF3E86", "#2EE6A6", "#35C8FF", "#FFFFFF"].reduce((a, b) => { const w = (c: string) => Math.min(apart(c, ground), ...tiles.map((t) => apart(c, t))) * (c === "#FFF23A" ? 1.25 : 1); return w(b) > w(a) ? b : a; });
  return { ground, glow, join: toward(ground, hexToRgb(tiles.reduce((a, b) => (vivid(b) > vivid(a) ? b : a), tiles[0] ?? "#FFFFFF")), 0.4) };
}
