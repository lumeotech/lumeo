import { outlineField } from "./cast.ts";
import { blend, contrast, hexToRgb, hsl, rgbToHex } from "./color.ts";
import { smoothDistanceAt, labelAt, type Mark } from "./logo-mark.ts";
import { area, perimeter, resample, smooth, trace, type Loop } from "./morph.ts";

/**
 * Logo pinball (/pinball): a pinball table whose bumpers are the parts of a logo, and the game on it. The table is in
 * centimeters, x to the right and y down towards the player. The game runs in fixed steps from a list of key changes, so
 * the same list always gives the same game. Pure, no browser.
 */
export const SIZE = { w: 52, h: 100 }, BALL = 1.65, HZ = 120;
/** The arch over the table, the wall between the table and the shooter lane, and where the ball waits on the plunger. */
export const ARCH = { x: 26, y: 26, r: 26 }, LANE = { x: 47.8, half: 0.4, top: 22 }, REST = { x: 50.1, y: 86 };
/** The left flipper; the right one is its mirror image about MID. Angles are from the table's x axis, below zero is up. */
export const MID = 23.7, FLIP = { x: 13.3, y: 88.2, long: 8, r0: 1.25, r1: 0.75, down: 0.5, up: -0.52 };
/** The left slingshot and guide rail; the right ones mirror them. */
export const SLING = [[9.4, 69.2], [9.4, 77.4], [14.8, 81.9]] as const, RAIL = [[4.3, 70.6], [4.3, 79.4], [12.2, 86.6]] as const;
/** Bulges on both side walls: the upper one turns a launched ball into the logo, the lower one steers a falling ball away from the outer lane. */
export const WEDGES = [[[0, 24], [3.1, 30.5], [0, 37]], [[0, 55.5], [3.1, 63], [0, 66.5]]] as const;
/** The room the logo gets. The lanes on both sides stay open whatever its shape is. */
export const BOX = { x: MID, y: 43.5, w: 33, h: 34 };
export const KEYS = { left: 1, right: 2, plunger: 4 } as const, BALLS = 3, MOST = 6;

const G = 125, SUB = 10, H = 1 / (HZ * SUB), FAST = 330, CELL = 0.125, N = 400, OX = -1.3, OY = 18, WIDE = 0.25, MOST_PARTS = 14;

export type Part = { color: number; loops: Loop[]; x: number; y: number; area: number };
/** A wall with round ends. `part`: which bumper it belongs to, or one of WALL, POST, KICK. */
type Seg = { ax: number; ay: number; bx: number; by: number; t: number; part: number };
export const WALL = -1, POST = -2, KICK = -3;
export type Table = { parts: Part[]; /** Clear covers over gaps and cups where a ball would get stuck. */ covers: Loop[]; colors: string[]; segs: Seg[]; near: Int32Array[]; cols: number };

/** Splits a one-piece logo into three to five parts of about the same size, so there is something to collect. */
function cut(cells: number[], k: number): Map<number, number> {
  const mids = Array.from({ length: k }, (_, i) => { const c = cells[Math.floor(((i + 0.5) / k) * cells.length)]; return [c % N, (c / N) | 0]; }), of = new Map<number, number>();
  for (let pass = 0; pass < 24; pass++) {
    const sum = mids.map(() => [0, 0, 0]);
    for (const c of cells) {
      const x = c % N, y = (c / N) | 0;
      let best = 0, near = Infinity;
      mids.forEach(([a, b], i) => { const d = (a - x) ** 2 + (b - y) ** 2; if (d < near) { near = d; best = i; } });
      of.set(c, best); sum[best][0] += x; sum[best][1] += y; sum[best][2]++;
    }
    sum.forEach(([x, y, n], i) => { if (n) mids[i] = [x / n, y / n]; });
  }
  return of;
}

/** Null when the logo has nothing to bounce off. */
export function tableOf(mark: Mark): Table | null {
  const k = Math.min(BOX.w / mark.w, BOX.h / mark.h), grow = Math.min(0.4, Math.max(0, (0.9 - mark.stroke * k) / 2)), far = new Float32Array(N * N), owner = new Int16Array(N * N).fill(-1), color = new Int8Array(N * N).fill(-1);
  // A flat wordmark hangs higher, where the upper bulges send the ball onto it and not past its ends.
  const mid0 = BOX.y - 7 * Math.min(1, Math.max(0, (20 - mark.h * k) / 6));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (OX + (x + 0.5) * CELL - BOX.x) / k, v = (OY + (y + 0.5) * CELL - mid0) / k, i = y * N + x;
    far[i] = smoothDistanceAt(mark, u, v) * k - grow;
    if (far[i] < 0) color[i] = labelAt(mark, u, v, grow / k);
  }
  // The parts: every patch of one color. Crumbs join the patch beside them.
  let groups: number[][] = [];
  for (let s = 0; s < N * N; s++) {
    if (color[s] < 0 || owner[s] >= 0) continue;
    const cells = [s], id = groups.length;
    owner[s] = id;
    for (let q = 0; q < cells.length; q++) for (const d of [1, -1, N, -N]) { const j = cells[q] + d; if (j >= 0 && j < N * N && owner[j] < 0 && color[j] === color[s]) { owner[j] = id; cells.push(j); } }
    groups.push(cells);
  }
  const all = groups.reduce((a, g) => a + g.length, 0), mid = (g: number[]) => [g.reduce((a, c) => a + (c % N), 0) / g.length, g.reduce((a, c) => a + ((c / N) | 0), 0) / g.length];
  groups.sort((a, b) => b.length - a.length);
  const big = groups.filter((g, i) => i < MOST_PARTS && g.length > all * 0.012);
  if (!big.length || all * CELL * CELL < 6) return null;
  const mids = big.map(mid);
  for (const g of groups.slice(big.length)) { const [x, y] = mid(g); let best = 0; mids.forEach(([a, b], i) => { if ((a - x) ** 2 + (b - y) ** 2 < (mids[best][0] - x) ** 2 + (mids[best][1] - y) ** 2) best = i; }); big[best].push(...g); }
  groups = big;
  if (groups.length < 3) groups = groups.flatMap((g) => { const n = Math.max(1, Math.round((4 * g.length) / all)), of = cut(g, n); return Array.from({ length: n }, (_, i) => g.filter((c) => of.get(c) === i)).filter((c) => c.length); });
  owner.fill(-1);
  groups.forEach((g, i) => g.forEach((c) => { owner[c] = i; }));
  // Each cell just outside the logo belongs to the part beside it.
  let edge = groups.flat();
  for (let ring = 0; ring < 8; ring++) { const next: number[] = []; for (const c of edge) for (const d of [1, -1, N, -N]) { const j = c + d; if (j >= 0 && j < N * N && owner[j] < 0) { owner[j] = owner[c]; next.push(j); } } edge = next; }
  const at = (l: Loop): Loop => l.map(([x, y]) => [OX + (x + 0.5) * CELL, OY + (y + 0.5) * CELL]), outlines = (f: Float32Array, step: number, passes: number) => trace(f, N, N, 10).map(at).filter((l) => Math.abs(area(l)) > 0.35).map((l) => smooth(resample(l, Math.max(12, Math.round(perimeter(l) / step))), passes));
  const parts = groups.map((g, i): Part => {
    const own = outlines(far.map((d, c) => (owner[c] === i ? 10 - Math.max(-1, Math.min(1, d / CELL)) * 0.5 : 9.5)), 0.22, 2), [x, y] = mid(g), n = new Map<number, number>();
    for (const c of g) n.set(color[c], (n.get(color[c]) ?? 0) + 1);
    return { color: Math.max(0, [...n].sort((a, b) => b[1] - a[1])[0][0]), loops: own, x: OX + (x + 0.5) * CELL, y: OY + (y + 0.5) * CELL, area: g.length * CELL * CELL };
  });
  // Where the middle of a ball can be and still roll down and out: it falls, and slides along slopes of 10 degrees or more.
  const R = BALL + WIDE, out = new Uint8Array(N * N), slide = 6;
  for (let y = N - 1; y >= 0; y--) {
    const row = y * N, base: number[] = [];
    for (let x = 0; x < N; x++) if (far[row + x] > R && (y === N - 1 || out[row + N + x] || (x && out[row + N + x - 1]) || (x < N - 1 && out[row + N + x + 1]))) base.push(x);
    for (const x of base) for (const d of [1, -1]) for (let s = 0, a = x; s <= slide && a >= 0 && a < N && far[row + a] > R; s++, a += d) out[row + a] = 1;
  }
  const away = outlineField(out, N).map((d) => d * N * CELL), solid = Float32Array.from(far, (d, i) => 10 + Math.max(-d, away[i] - R - 0.12)), covered = Float32Array.from(far, (d, i) => 10 + Math.min(d - 0.05, away[i] - R - 0.12));
  const segs: Seg[] = [], add = (l: readonly (readonly [number, number])[], t: number, part: number, closed = false) => l.forEach(([ax, ay], i) => { const to = l[(i + 1) % l.length]; if (closed || i < l.length - 1) segs.push({ ax, ay, bx: to[0], by: to[1], t, part }); });
  for (const l of outlines(solid, 0.45, 1)) l.forEach(([ax, ay], i) => {
    const [bx, by] = l[(i + 1) % l.length], x = Math.round(((ax + bx) / 2 - OX) / CELL - 0.5), y = Math.round(((ay + by) / 2 - OY) / CELL - 0.5), c = y * N + x;
    segs.push({ ax, ay, bx, by, t: 0, part: far[c] < 0.3 && owner[c] >= 0 ? owner[c] : WALL });
  });
  const both = (l: readonly (readonly [number, number])[]) => [l, l.map(([x, y]) => [2 * MID - x, y] as const)];
  add([[0, 0], [0, SIZE.h + 8]], 0, WALL); add([[SIZE.w, 0], [SIZE.w, SIZE.h + 8]], 0, WALL);
  add([[LANE.x, LANE.top], [LANE.x, SIZE.h + 8]], LANE.half, WALL);
  for (const l of both(RAIL)) add(l, 0.3, WALL);
  for (const w of WEDGES) for (const l of both(w)) add(l, 0.25, WALL);
  for (const [a, b, c] of both(SLING)) { add([c, a], 0.45, KICK); add([a, b, c], 0.45, POST); }
  // Which walls a ball could touch, by the 2 cm square its middle is in.
  const cols = 27, rows = 56, near = Array.from({ length: cols * rows }, () => [] as number[]);
  segs.forEach((s, i) => { const m = BALL + s.t + 0.4; for (let y = Math.max(0, Math.floor((Math.min(s.ay, s.by) - m) / 2)); y <= Math.min(rows - 1, Math.floor((Math.max(s.ay, s.by) + m) / 2)); y++) for (let x = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - m) / 2)); x <= Math.min(cols - 1, Math.floor((Math.max(s.ax, s.bx) + m) / 2)); x++) near[y * cols + x].push(i); });
  return { parts, covers: outlines(covered, 0.3, 2).filter((l) => Math.abs(area(l)) > 0.8), colors: mark.colors, segs, near: near.map((l) => Int32Array.from(l)), cols };
}

// ---- the game --------------------------------------------------------------------------------------------------

export type Hit = { kind: "part" | "full" | "sling" | "wall" | "post" | "flip" | "launch" | "drain" | "nudge" | "over"; at?: number; hard: number; x: number; y: number };
export type Game = {
  tick: number; phase: "ready" | "play" | "lost" | "over"; ball: number; score: number; mult: number; lit: boolean[];
  x: number; y: number; vx: number; vy: number;
  /** 0 is down, 1 is up. */
  left: number; right: number;
  /** How long the plunger has been held, 0 to 1. */
  pull: number;
  /** Kicks since a flipper last touched the ball. The bumpers tire, so no ball goes round between them for good. */
  kicks: number;
  open: boolean; wait: number; keys: number;
  still: { x: number; y: number; since: number; side: number };
  /** What happened in the last tick, for the lamps and the sounds. */
  hits: Hit[];
};
export const newGame = (t: Table): Game => ({ tick: 0, phase: "ready", ball: 1, score: 0, mult: 1, lit: t.parts.map(() => false), x: REST.x, y: REST.y, vx: 0, vy: 0, left: 0, right: 0, pull: 0, kicks: 0, open: true, wait: 0, keys: 0, still: { x: 0, y: 0, since: 0, side: 1 }, hits: [] });
export const SCORE = { part: 100, sling: 10, full: 5000 };
export const flipAngle = (k: number) => FLIP.down + (FLIP.up - FLIP.down) * k;
const RISE = 21, FALL = 11, SPAN = FLIP.down - FLIP.up;

/** One tick, 1/120 s, with `keys` held down. */
export function step(t: Table, g: Game, keys: number): void {
  const was = g.keys;
  g.tick++; g.hits = []; g.keys = keys;
  if (g.phase === "over") return;
  for (const k of [KEYS.left, KEYS.right]) if (keys & k && !(was & k)) g.hits.push({ kind: "flip", at: k, hard: 1, x: k === KEYS.left ? FLIP.x : 2 * MID - FLIP.x, y: FLIP.y });
  if (g.phase === "lost" && --g.wait <= 0) Object.assign(g, { phase: "ready", x: REST.x, y: REST.y, vx: 0, vy: 0, open: true, pull: 0, kicks: 0 });
  if (g.phase === "ready") {
    if (keys & KEYS.plunger) g.pull = Math.min(1, g.pull + 1 / (0.9 * HZ));
    else if (g.pull > 0) { g.phase = "play"; g.vy = -(222 + 78 * g.pull); g.pull = 0; g.still = { ...g.still, x: g.x, y: g.y, since: g.tick }; g.hits.push({ kind: "launch", hard: 1, x: g.x, y: g.y }); }
  }
  for (let s = 0; s < SUB; s++) {
    const dl = keys & KEYS.left ? RISE : -FALL, dr = keys & KEYS.right ? RISE : -FALL, l = Math.min(1, Math.max(0, g.left + (dl * H) / SPAN)), r = Math.min(1, Math.max(0, g.right + (dr * H) / SPAN));
    const wl = (l - g.left) * SPAN / H, wr = (r - g.right) * SPAN / H;
    g.left = l; g.right = r;
    if (g.phase === "play") move(t, g, wl, wr);
  }
  if (g.phase !== "play") return;
  if (g.y > SIZE.h) {
    g.hits.push({ kind: "drain", hard: 1, x: g.x, y: g.y });
    if (g.ball >= BALLS) { g.phase = "over"; g.hits.push({ kind: "over", hard: 1, x: g.x, y: g.y }); }
    else { g.ball++; g.mult = 1; g.phase = "lost"; g.wait = HZ * 0.8; }
    return;
  }
  if (g.x > LANE.x && g.y >= REST.y && Math.abs(g.vy) < 12) { Object.assign(g, { phase: "ready", x: REST.x, y: REST.y, vx: 0, vy: 0, pull: 0 }); return; }
  // A ball that has not gone anywhere for a while gets a shove, to one side and then the other. Holding it on a flipper is fine.
  const st = g.still, dx = g.x - st.x, dy = g.y - st.y;
  if (dx * dx + dy * dy > 2.2 || (g.y > 78 && keys & 3)) { st.x = g.x; st.y = g.y; st.since = g.tick; }
  else if (g.tick - st.since > HZ) { g.vx = 70 * st.side; g.vy = -80; st.side = -st.side; st.since = g.tick; g.hits.push({ kind: "nudge", hard: 1, x: g.x, y: g.y }); }
}

function move(t: Table, g: Game, wl: number, wr: number) {
  const energy = (g.vx * g.vx + g.vy * g.vy) / 2 - G * g.y;
  let kicked = false;
  g.x += g.vx * H; g.y += g.vy * H + (G * H * H) / 2; g.vy += G * H;
  g.vx *= 1 - 0.1 * H; g.vy *= 1 - 0.1 * H;
  if (g.open && g.x < LANE.x - 1.6) g.open = false;
  const bounce = (nx: number, ny: number, deep: number, e: number) => { g.x += nx * deep; g.y += ny * deep; const n = g.vx * nx + g.vy * ny; if (n < 0) { g.vx -= (1 + (n < -9 ? e : 0)) * n * nx; g.vy -= (1 + (n < -9 ? e : 0)) * n * ny; } return -n; };
  const round = (ax: number, ay: number, bx: number, by: number) => { const dx = bx - ax, dy = by - ay, k = Math.min(1, Math.max(0, ((g.x - ax) * dx + (g.y - ay) * dy) / (dx * dx + dy * dy || 1))), nx = g.x - ax - dx * k, ny = g.y - ay - dy * k, d = Math.sqrt(nx * nx + ny * ny) || 1e-9; return { k, d, nx: nx / d, ny: ny / d }; };
  const tell = (kind: Hit["kind"], hard: number, at?: number) => { if (hard > 14) g.hits.push({ kind, hard: Math.min(1, hard / 160), x: g.x, y: g.y, at }); };
  const push = Math.max(0, 1 - Math.max(0, g.kicks - 12) / 14);
  for (let pass = 0; pass < 3; pass++) {
    // The one it is deepest in first; a corner takes a second pass.
    let best: Seg | null = null, deep = 0, nx = 0, ny = 0;
    for (const i of t.near[Math.max(0, Math.min(55, Math.floor(g.y / 2))) * t.cols + Math.max(0, Math.min(26, Math.floor(g.x / 2)))]) {
      const s = t.segs[i], c = round(s.ax, s.ay, s.bx, s.by), in_ = BALL + s.t - c.d;
      if (in_ > deep) { best = s; deep = in_; nx = c.nx; ny = c.ny; }
    }
    if (!best) break;
    const hard = bounce(nx, ny, deep, best.part >= 0 ? 0.55 : best.part === POST ? 0.7 : best.part === KICK ? 0.6 : 0.42);
    if (best.part >= 0 && hard > 18) {
      kicked = true; g.kicks++;
      const up = 0.55 * hard + push * Math.min(130, 86 + 0.05 * hard), have = g.vx * nx + g.vy * ny;
      g.vx += (up - have) * nx; g.vy += (up - have) * ny;
      g.score += SCORE.part * g.mult;
      tell("part", hard, best.part);
      g.lit[best.part] = true;
      if (g.lit.every(Boolean)) { g.score += SCORE.full * g.mult; g.mult = Math.min(MOST, g.mult + 1); g.lit.fill(false); g.hits.push({ kind: "full", hard: 1, x: g.x, y: g.y }); }
    } else if (best.part === KICK && hard > 24) {
      kicked = true; g.kicks++;
      const up = 0.5 * hard + push * 80, have = g.vx * nx + g.vy * ny;
      g.vx += (up - have) * nx; g.vy += (up - have) * ny; g.score += SCORE.sling * g.mult; tell("sling", hard, g.x < MID ? 0 : 1);
    } else tell(best.part === WALL ? "wall" : "post", hard);
  }
  if (g.y < ARCH.y) { const dx = ARCH.x - g.x, dy = ARCH.y - g.y, d = Math.sqrt(dx * dx + dy * dy); if (d > ARCH.r - BALL) tell("wall", bounce(dx / d, dy / d, d - ARCH.r + BALL, 0.3)); }
  if (!g.open) { const c = round(LANE.x, LANE.top, 50.7, 18); if (c.d < BALL + 0.25) tell("wall", bounce(c.nx, c.ny, BALL + 0.25 - c.d, 0.35)); }
  // On the plunger: the way down the shooter lane ends there.
  if (g.x > LANE.x && g.y > REST.y) bounce(0, -1, g.y - REST.y, 0.2);
  if (g.y > 78) for (const [side, up, w] of [[1, g.left, wl], [-1, g.right, wr]] as const) {
    const px = side > 0 ? FLIP.x : 2 * MID - FLIP.x, a = flipAngle(up), ex = Math.cos(a) * FLIP.long * side, ey = Math.sin(a) * FLIP.long, c = round(px, FLIP.y, px + ex, FLIP.y + ey), r = FLIP.r0 + (FLIP.r1 - FLIP.r0) * c.k;
    if (c.d >= BALL + r) continue;
    // `w` turns it up. The surface's own speed where they touch counts, so a late flip sends the ball further round.
    const sx = Math.sin(a) * w * c.k * FLIP.long * side, sy = -Math.cos(a) * w * c.k * FLIP.long;
    g.x += c.nx * (BALL + r - c.d); g.y += c.ny * (BALL + r - c.d);
    const n = (g.vx - sx) * c.nx + (g.vy - sy) * c.ny;
    if (w) { kicked = true; if (w > 0) g.kicks = 0; }
    if (n < 0) { const e = w > 0 ? 0.42 : 0.28; g.vx -= (1 + e) * n * c.nx; g.vy -= (1 + e) * n * c.ny; }
  }
  let v2 = g.vx * g.vx + g.vy * g.vy;
  // Being pushed out of a wall lifts the ball a hair; without a kick it must not end up with more than it had.
  const most = kicked ? FAST * FAST : Math.min(FAST * FAST, Math.max(0, 2 * (energy + G * g.y)));
  if (v2 > most) { const k = Math.sqrt(most / v2); g.vx *= k; g.vy *= k; v2 = most; }
}

/** What the ball has, moving and by its height, for the tests. */
export const energyOf = (g: Game) => (g.vx * g.vx + g.vy * g.vy) / 2 - G * g.y;

/** A game as the list of its key changes: from `tick` on, `keys` are held. */
export type Input = [tick: number, keys: number];
export function play(t: Table, inputs: Input[], ticks: number, see?: (g: Game) => void): Game {
  const g = newGame(t);
  for (let i = 0, keys = 0; g.tick < ticks && g.phase !== "over"; ) { while (i < inputs.length && inputs[i][0] <= g.tick) keys = inputs[i++][1]; step(t, g, keys); see?.(g); }
  return g;
}
/** A plain player: pulls the plunger by `pull`, and flips when the ball comes near a flipper. `late` moves the flips, in centimeters. */
export function botKeys(g: Game, pull = 0.5, late = 0): number {
  if (g.phase === "ready") return g.pull < pull ? KEYS.plunger : 0;
  if (g.phase !== "play" || g.vy < -20 || g.y < 82 + late || g.tick % 60 > 44) return 0;
  const d = g.x - MID;
  return Math.abs(d) > 8.5 ? 0 : d < -0.8 ? KEYS.left : d > 0.8 ? KEYS.right : KEYS.left | KEYS.right;
}

// ---- the paint ---

/** `ground`: the playfield. `a`, `b`: the two stripe colors. `light` and `ink`: the pale and the dark one. `floor`: the stripes the machine stands on. */
export type Dress = { ground: string; a: string; b: string; light: string; ink: string; floor: string[] };
/** The machine in the brand's own colors: a playfield every part of the logo stands out from, and stripes that stand out from the playfield. */
export function dressOf(brand: string[], parts: string[]): Dress {
  const mix = (a: string, b: string, k: number) => rgbToHex(blend(hexToRgb(a), hexToRgb(b), k)), vivid = (c: string) => { const [, s, l] = hsl(hexToRgb(c)); return s * (1 - Math.abs(2 * l - 1)); };
  const own = [...new Set([...brand, ...parts])], lead = [...own].sort((p, q) => vivid(q) - vivid(p))[0] ?? "#FF6B35", ink = mix(lead, "#0E1018", 0.13), light = mix(lead, "#FFFBF2", 0.06);
  const stand = (c: string, from: string[]) => Math.min(...from.map((p) => contrast(c, p)));
  // A brand color the logo does not use comes first, then deep and pale versions of its colors, then the pale and the dark one.
  const grounds = [...own.map((c) => ({ c, like: vivid(c) + 0.5 })), // A deep yellow is olive, so that one comes last.
    ...own.map((c) => { const [h] = hsl(hexToRgb(c)); return { c: mix(c, ink, 0.55), like: h > 30 && h < 80 ? 0 : vivid(c) * 0.35 }; }), ...own.map((c) => ({ c: mix(c, light, 0.38), like: vivid(c) * 0.9 })), { c: light, like: 0.55 }, { c: ink, like: 0.05 }];
  const ground = grounds.map((g) => ({ ...g, at: stand(g.c, parts) })).sort((p, q) => (q.at >= 1.55 ? 10 + q.like : q.at) - (p.at >= 1.55 ? 10 + p.like : p.at))[0].c;
  const lines = [...own, mix(lead, light, 0.6), mix(lead, ink, 0.6)].filter((c) => contrast(c, ground) >= 1.35 && contrast(c, light) >= 1.15).sort((p, q) => vivid(q) - vivid(p));
  const a = lines[0] ?? mix(lead, contrast(ground, ink) > contrast(ground, light) ? ink : light, 0.4), b = lines.find((c) => contrast(c, a) >= 1.2) ?? mix(a, light, 0.5);
  return { ground, a, b, light, ink, floor: [a, a, a, a, b, light, ground, a] };
}

// ---- the link --------------------------------------------------------------------------------------------------

/** The most a link may say, so a typed one cannot push the numbers off the glass. */
export const MOST_SCORE = 99_999_990;
/** The table and a score to beat. Nothing proves the score: it is only what the link says. */
export function pinballLink(origin: string, kit: { id: string } | { packed: string }, score = 0): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), ...(score > 0 ? { beat: String(score) } : {}) }).toString();
  return `${origin}/pinball${q ? `?${q}` : ""}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readPinballLink(search: string, hash: string): { kit: string | null; packed: string | null; beat: number } {
  const q = new URLSearchParams(search), said = q.get("beat") ?? "", packed = hash.replace(/^#/, "");
  return { kit: q.get("kit"), packed: packed.length > 1 ? packed : null, beat: /^\d{1,8}$/.test(said) ? Math.min(MOST_SCORE, Math.floor(+said / 10) * 10) : 0 };
}
