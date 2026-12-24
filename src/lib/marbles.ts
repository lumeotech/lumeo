/**
 * /marbles: glossy marbles pour into a clear cabinet and settle into the logo. The marbles are never steered: the whole
 * drop is worked out first, each marble takes the color of the spot of the logo it comes to rest on, and the drop is
 * played back from the start. Same settings and seed, same drop. Pure, no browser.
 *
 * Lengths are in heights of the cabinet's window: x from 0 to `a` (its width), y from 0 (top of the window) down to 1
 * (its floor). The course the marbles run through first is above the window, from -COURSE to 0.
 */

import { contrast } from "./color.ts";
import { labelAt, type Mark } from "./logo-mark.ts";

export const SHAPES = {
  wide: { name: "Wide", w: 1920, h: 1080, a: 1.74 },
  square: { name: "Square", w: 1080, h: 1080, a: 0.98 },
  tall: { name: "Tall", w: 1080, h: 1920, a: 0.74 },
} as const;
export type ShapeId = keyof typeof SHAPES;
/** Marbles across the shorter side of the window. */
export const MARBLES = { small: { name: "Small", across: 52 }, medium: { name: "Medium", across: 44 }, large: { name: "Large", across: 32 } } as const;
export type MarbleSize = keyof typeof MARBLES;
export const COURSES = { pegs: { name: "Pegs" }, roofs: { name: "Roofs" } } as const;
export type CourseId = keyof typeof COURSES;

export type Look = { shape: ShapeId; size: MarbleSize; course: CourseId; seed: number };
export const START: Look = { shape: "wide", size: "medium", course: "pegs", seed: 1 };
export const MAX_SEED = 9999;

export const COURSE = 0.42, FPS = 60, POUR = 6;
/** A round-ended bar from one point to the other; a peg is a bar of no length. */
export type Bar = { x1: number; y1: number; x2: number; y2: number; r: number };

export const diameter = (look: Pick<Look, "shape" | "size">) => Math.min(1, SHAPES[look.shape].a) / MARBLES[look.size].across;

export function courseBars(course: CourseId, a: number): Bar[] {
  const out: Bar[] = [];
  if (course === "pegs") {
    const cols = Math.round(a / 0.16), gap = a / cols;
    for (let row = 0; row < 3; row++) for (let k = 0; k <= cols - (row % 2 ? 1 : 0); k++) {
      const x = (k + (row % 2 ? 0.5 : 0)) * gap;
      if (x > 0.03 && x < a - 0.03) out.push({ x1: x, y1: -0.32 + row * 0.11, x2: x, y2: -0.32 + row * 0.11, r: 0.017 });
    }
    return out;
  }
  // Two rows of little roofs, the lower ones under the gaps of the upper ones: each splits the stream it stands in.
  const cols = Math.round(a / 0.33), gap = a / cols, half = gap * 0.2;
  for (let row = 0; row < 2; row++) for (let k = row; k < cols; k++) {
    const x = (k + (row ? 0 : 0.5)) * gap, y = -0.33 + row * 0.15;
    for (const to of [-1, 1]) out.push({ x1: x, y1: y, x2: x + to * half, y2: y + 0.055, r: 0.009 });
  }
  return out;
}

const randomOf = (seed: number) => {
  let s = Math.imul(seed + 1, 0x9e3779b1) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

/** How many marbles fill the window to its top: settled equal discs cover about 88% of the area. */
export function marbleCount(look: Pick<Look, "shape" | "size">): number {
  const d = diameter(look);
  return Math.round((SHAPES[look.shape].a * 0.985 * 0.88) / ((Math.PI * d * d) / 4));
}

/**
 * The whole drop. `track` holds, frame after frame at FPS, x and y of every marble as (v + 1) * SCALE; a marble that has
 * not been let go yet is 0, 0.
 */
export type Drop = { n: number; d: number; frames: number; track: Uint16Array<ArrayBuffer> };
export const SCALE = 20000;
export const trackAt = (drop: Drop, frame: number, i: number, axis: 0 | 1) => drop.track[(frame * drop.n + i) * 2 + axis] / SCALE - 1;

const SUB = 6, G = 2.6, MAX_SECONDS = 14;

/** Works the drop out from start to rest. `tell` hears how far it is, 0 to 1. */
export function simulate(look: Look, tell?: (part: number) => void): Drop {
  const a = SHAPES[look.shape].a, d = diameter(look), r = d / 2, n = marbleCount(look), rnd = randomOf(look.seed), bars = courseBars(look.course, a), h = 1 / (FPS * SUB);
  const x = new Float64Array(n), y = new Float64Array(n), vx = new Float64Array(n), vy = new Float64Array(n), ox = new Float64Array(n), oy = new Float64Array(n);

  // Rows of marbles leave the hopper's mouths at an even pace, so the last one goes after POUR seconds.
  const bays = Math.max(1, Math.round(a / 0.85)), mouth = (a / bays) * 0.62, slots = Math.max(1, Math.floor(mouth / (d * 1.12))), perRow = slots * bays, rows = Math.ceil(n / perRow), every = POUR / rows, speed = Math.max(0.35, (d * 1.12) / every);
  // Each slot lets go a little later than the one before, in a shuffled order, so no straight rows fall.
  const from = new Float64Array(n), slotAt = Array.from({ length: perRow }, (_, k) => [rnd(), k]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / perRow), at = slotAt[i % perRow], bay = Math.floor(at / slots), slot = at % slots;
    from[i] = (row + (i % perRow) / perRow) * every;
    x[i] = ((bay + 0.5) * a) / bays + (slot - (slots - 1) / 2) * d * 1.12 + (rnd() - 0.5) * d * 0.1;
    y[i] = -COURSE - 0.06 - rnd() * d * 0.08; vx[i] = (rnd() - 0.5) * 0.12; vy[i] = speed;
  }

  const cell = d * 1.001, gx = Math.ceil(a / cell) + 1, y0 = -COURSE - 0.2, gy = Math.ceil((1 - y0) / cell) + 1, start = new Int32Array(gx * gy + 1), order = new Int32Array(n), home = new Int32Array(n);
  // This step's touches: who, along which line, and how fast they met.
  const ci = new Int32Array(n * 8), cj = new Int32Array(n * 8), cx = new Float64Array(n * 8), cy = new Float64Array(n * 8), cv = new Float64Array(n * 8);
  const most = MAX_SECONDS * FPS, track = new Uint16Array(n * 2 * most), last = rows * every;
  let live = 0, frames = 0, still = 0;

  for (let f = 0; f < most; f++) {
    for (let s = 0; s < SUB; s++) {
      const t = (f + s / SUB) / FPS;
      while (live < n && from[live] <= t) live++;
      for (let i = 0; i < live; i++) { ox[i] = x[i]; oy[i] = y[i]; vy[i] += G * h; x[i] += vx[i] * h; y[i] += vy[i] * h; }
      // Which marbles are near which: a grid of cells one marble wide.
      start.fill(0);
      for (let i = 0; i < live; i++) { const c = Math.min(gy - 1, Math.max(0, ((y[i] - y0) / cell) | 0)) * gx + Math.min(gx - 1, Math.max(0, (x[i] / cell) | 0)); home[i] = c; start[c + 1]++; }
      for (let c = 0; c < gx * gy; c++) start[c + 1] += start[c];
      for (let i = live - 1; i >= 0; i--) order[--start[home[i] + 1]] = i;
      // After this, cell c holds order[start[c + 1]] up to order[start[c + 2]] (or the end).
      let hits = 0;
      const wall = (i: number, nx: number, ny: number, deep: number) => {
        if (hits < ci.length) { ci[hits] = i; cj[hits] = -1; cx[hits] = nx; cy[hits] = ny; cv[hits++] = vx[i] * nx + vy[i] * ny; }
        x[i] += nx * deep; y[i] += ny * deep;
      };
      const touch = (i: number, j: number) => {
        let dx = x[i] - x[j], dy = y[i] - y[j];
        const q = dx * dx + dy * dy;
        if (q >= d * d) return;
        const l = Math.sqrt(q) || 1e-9;
        dx /= l; dy /= l;
        if (hits < ci.length) { ci[hits] = i; cj[hits] = j; cx[hits] = dx; cy[hits] = dy; cv[hits++] = (vx[i] - vx[j]) * dx + (vy[i] - vy[j]) * dy; }
        // The upper of the two gives way more, so the bottom of a deep pile is not pressed flat.
        const mine = (d - l) * (0.5 - dy * 0.2), other = d - l - mine;
        x[i] += dx * mine; y[i] += dy * mine; x[j] -= dx * other; y[j] -= dy * other;
      };
      const end = (c: number) => (c + 2 <= gx * gy ? start[c + 2] : live);
      // From the floor up, so a tall pile carries its own weight.
      for (let c = gx * gy - 1; c >= 0; c--) {
        const row = (c / gx) | 0, col = c % gx;
        for (let p = start[c + 1]; p < end(c); p++) {
          const i = order[p];
          for (let q = p + 1; q < end(c); q++) touch(i, order[q]);
          if (col + 1 < gx) for (let q = start[c + 2]; q < end(c + 1); q++) touch(i, order[q]);
          if (row > 0) for (let k = col ? c - gx - 1 : c - gx; k <= (col + 1 < gx ? c - gx + 1 : c - gx); k++) for (let q = start[k + 1]; q < end(k); q++) touch(i, order[q]);
        }
      }
      for (let i = 0; i < live; i++) {
        if (y[i] < r) for (const b of bars) {
          const bx = b.x2 - b.x1, by = b.y2 - b.y1, len = bx * bx + by * by, u = len ? Math.min(1, Math.max(0, ((x[i] - b.x1) * bx + (y[i] - b.y1) * by) / len)) : 0;
          const dx = x[i] - b.x1 - bx * u, dy = y[i] - b.y1 - by * u, q = dx * dx + dy * dy, reach = r + b.r;
          if (q < reach * reach) { const l = Math.sqrt(q) || 1e-9; wall(i, dx / l, dy / l, reach - l); }
        }
        if (x[i] < r) wall(i, 1, 0, r - x[i]); else if (x[i] > a - r) wall(i, -1, 0, x[i] - a + r);
        if (y[i] > 1 - r) wall(i, 0, -1, y[i] - 1 + r);
      }
      const drag = live === n && t > last + 0.6 ? 0.985 : 0.9995;
      for (let i = 0; i < live; i++) { vx[i] = ((x[i] - ox[i]) / h) * drag; vy[i] = ((y[i] - oy[i]) / h) * drag; }
      // A hard hit bounces, a soft one does not; and marbles that slide past each other drag a little.
      for (let k = 0; k < hits; k++) {
        const i = ci[k], j = cj[k], nx = cx[k], ny = cy[k], rx = j < 0 ? vx[i] : vx[i] - vx[j], ry = j < 0 ? vy[i] : vy[i] - vy[j], vn = rx * nx + ry * ny, vt = ry * nx - rx * ny;
        const want = cv[k] < -0.25 ? -cv[k] * 0.42 : Math.max(0, Math.min(vn, 0.02)), add = (want - vn) * (j < 0 ? 1 : 0.5), slip = -vt * 0.02 * (j < 0 ? 1 : 0.5);
        const ax = nx * add - ny * slip, ay = ny * add + nx * slip;
        vx[i] += ax; vy[i] += ay;
        if (j >= 0) { vx[j] -= ax; vy[j] -= ay; }
      }
    }
    let fast = 0, most2 = 0;
    const at = f * n * 2;
    for (let i = 0; i < live; i++) { const v = vx[i] * vx[i] + vy[i] * vy[i]; most2 = Math.max(most2, v); if (v > 0.0009) fast++; track[at + i * 2] = Math.max(1, Math.round((x[i] + 1) * SCALE)); track[at + i * 2 + 1] = Math.max(1, Math.round((y[i] + 1) * SCALE)); }
    frames = f + 1;
    if (f % 12 === 0) tell?.(Math.min(0.99, frames / ((last + 3) * FPS)));
    still = live === n && most2 < 0.006 && fast < n * 0.004 ? still + 1 : 0;
    if (still > 12) break;
    if (f > (last + 5) * FPS) break;
  }
  return { n, d, frames, track: track.slice(0, frames * n * 2) };
}

// ---- the logo in marbles ---------------------------------------------------------------------------------------

/** Where the logo goes in the window: its center, and the length of its longer side (`aspect` is width over height). */
export function logoBox(shape: ShapeId, aspect: number) {
  const a = SHAPES[shape].a, w = Math.min(a * 0.86, 0.83 * aspect);
  return { x: a / 2, y: 0.53, long: Math.max(w, w / aspect) };
}

/** The background marbles: the first plain color that stands clear of every logo color, or else the clearest. */
export function neutralFor(colors: string[]): string {
  const clear = NEUTRALS.map((n) => Math.min(...colors.map((c) => contrast(n, c))));
  const first = clear.findIndex((v) => v >= 2);
  return NEUTRALS[first >= 0 ? first : clear.indexOf(Math.max(...clear))];
}
const NEUTRALS = ["#EDEAE2", "#343941", "#9AA0A6"];

/**
 * Each marble's color once the drop is over: a number into the mark's colors, or -1 for a background marble. A line of
 * the logo thinner than a marble would leave gaps, so a thin logo is drawn a little bolder; `bolder` says so.
 */
export function colorMarbles(drop: Drop, mark: Mark, shape: ShapeId): { color: Int8Array; bolder: boolean } {
  const box = logoBox(shape, mark.w / mark.h), last = drop.frames - 1, grow = Math.max(0, ((1.15 * drop.d) / box.long - mark.stroke) / 2);
  const color = Int8Array.from({ length: drop.n }, (_, i) => labelAt(mark, (trackAt(drop, last, i, 0) - box.x) / box.long, (trackAt(drop, last, i, 1) - box.y) / box.long, grow));
  return { color, bolder: grow > 0.002 };
}

// ---- the share link --------------------------------------------------------------------------------------------

export function marblesLink(origin: string, look: Look, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), shape: look.shape, size: look.size, course: look.course, seed: String(look.seed) });
  return `${origin}/marbles?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}

/** What a /marbles address asks for; `shape` is null when it does not say, and anything unknown falls back to the defaults. */
export function readMarblesLink(search: string, hash: string): { look: Look; shape: ShapeId | null; kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), pick = <T extends string>(k: string, from: Record<T, unknown>) => { const v = q.get(k); return v && Object.hasOwn(from, v) ? (v as T) : null; };
  const shape = pick("shape", SHAPES), seed = Number(q.get("seed")), packed = hash.replace(/^#/, "");
  return {
    look: { shape: shape ?? START.shape, size: pick("size", MARBLES) ?? START.size, course: pick("course", COURSES) ?? START.course, seed: Number.isInteger(seed) && seed >= 1 && seed <= MAX_SEED ? seed : START.seed },
    shape, kit: q.get("kit") || null, packed: packed.length > 1 ? packed : null,
  };
}
