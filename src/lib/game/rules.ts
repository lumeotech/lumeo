/**
 * The brand game's rules, without a browser. The logo glides from side to side in front of a wall; a tap sends it
 * forward. Only the opening cut in the logo's own shape lets it through: the others are the same logo turned, squeezed or
 * too small. 40 seconds, as many walls as you can. The clock runs in fixed ticks and the course comes from a seed, so
 * everyone with the same link plays the same course, and a run is its list of taps: played again, it ends the same.
 */

/** Ticks a second: more than any screen shows, so no frame is off by a visible step. */
export const TICK = 240;
export const RUN = 40 * TICK;
/** How long a dash to the next wall takes, and how long a crash holds the logo back. */
export const DASH = TICK / 3, BUMP = 0.7 * TICK;
/** How far the logo swings to each side; the logo's longer side is 1.5. */
export const SWING = 2.1;
/** Off by no more than this is a perfect fit. */
export const PERFECT = 0.115;
/** Clean walls in a row for each step of the multiplier, and its top. */
export const STEP = 5, MOST = 5;

export type Spot = { x: number; /** 0: the logo as it is. From 1: the wrong shapes, in the order shape.ts gives them. */ shape: number };
export type Wall = { spots: Spot[]; tol: number; period: number; slide: number; slidePeriod: number; slideAt: number };

export type Fit = "perfect" | "clean" | "shape" | "edge";
export type Hit = { fit: Fit; dx: number; points: number; wall: number; tick: number; /** Where the logo was, and the middle of the opening it met. */ x: number; hole: number; shift: number };
export type Run = {
  seed: number; wrong: number; tick: number; wall: number; phase: number; mode: "aim" | "dash" | "bump" | "over"; since: number;
  score: number; streak: number; perfect: number; passed: number; crashes: number; hit: Hit | null;
};

/** The same text gives the same course and the same world. */
export const seedOf = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.codePointAt(0)!, 16777619), 2166136261) >>> 0;
export function dice(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Wall number `k` of a course. `wrong`: how many wrong shapes this logo has. It gets quicker and tighter until wall 24. */
export function wallAt(seed: number, k: number, wrong: number): Wall {
  const roll = dice(Math.imul(seed ^ 0x9e3779b9, k * 2 + 1) + k), hard = Math.min(1, k / 24);
  for (let i = 0; i < 3; i++) roll();
  const count = wrong < 1 || k < 3 ? 1 : k < 8 ? 2 : roll() < 0.35 ? 2 : 3;
  const at = count === 1 ? [mix(-1.5, 1.5, roll())] : count === 2 ? [mix(-1.75, -1.05, roll()), mix(1.05, 1.75, roll())] : [-1.9, 0, 1.9];
  const real = Math.floor(roll() * count), left = Array.from({ length: wrong }, (_, i) => i + 1);
  const spots = at.map((x, i): Spot => ({ x, shape: i === real ? 0 : left.splice(Math.floor(roll() * left.length), 1)[0] ?? 0 })).filter((s, i) => i === real || s.shape > 0);
  // From wall 6 some walls slide too. With three openings they slide less, or the outer ones would leave the logo's reach.
  const slides = k >= 6 && roll() < mix(0.35, 0.75, hard);
  return { spots, tol: mix(0.4, 0.3, hard), period: mix(4.6, 3.3, hard), slide: slides ? (count === 3 ? 0.3 : 0.55) : 0, slidePeriod: mix(4.2, 3.1, hard), slideAt: roll() * Math.PI * 2 };
}

export const swingAt = (phase: number) => SWING * Math.sin(phase);
/** How far a sliding wall has moved. */
export const shiftAt = (w: Wall, tick: number) => (w.slide ? w.slide * Math.sin((tick / TICK / w.slidePeriod) * Math.PI * 2 + w.slideAt) : 0);
export const multiplier = (streak: number) => Math.min(MOST, 1 + Math.floor(streak / STEP));

export const newRun = (seed: number, wrong: number): Run => ({ seed, wrong, tick: 0, wall: 0, phase: 0, mode: "aim", since: 0, score: 0, streak: 0, perfect: 0, passed: 0, crashes: 0, hit: null });

/** What a tap would do now: which opening the logo is at, and how well it fits. */
export function judge(r: Run, w = wallAt(r.seed, r.wall, r.wrong)): Omit<Hit, "points" | "wall" | "tick"> {
  const x = swingAt(r.phase), shift = shiftAt(w, r.tick);
  const spot = w.spots.reduce((a, b) => (Math.abs(b.x + shift - x) < Math.abs(a.x + shift - x) ? b : a));
  const hole = spot.x + shift, dx = x - hole, off = Math.abs(dx);
  return { fit: off > w.tol ? "edge" : spot.shape ? "shape" : off <= PERFECT ? "perfect" : "clean", dx, x, hole, shift };
}

/** One tick on. A tap counts only while the logo is waiting before a wall, at the moment the player sees. */
export function step(r: Run, tap: boolean): Run {
  if (r.mode === "over") return r;
  let n = { ...r };
  if (tap && r.mode === "aim") {
    const j = judge(r), ok = j.fit === "perfect" || j.fit === "clean", points = ok ? (j.fit === "perfect" ? 200 : 100) * multiplier(r.streak) : 0;
    n = { ...n, mode: ok ? "dash" : "bump", since: r.tick, hit: { ...j, points, wall: r.wall, tick: r.tick }, score: r.score + points, streak: ok ? r.streak + 1 : 0,
      perfect: r.perfect + (j.fit === "perfect" ? 1 : 0), passed: r.passed + (ok ? 1 : 0), crashes: r.crashes + (ok ? 0 : 1), wall: r.wall + (ok ? 1 : 0) };
  }
  n.tick++;
  if (n.mode === "dash" && n.tick - n.since >= DASH) n.mode = "aim";
  if (n.mode === "bump" && n.tick - n.since >= BUMP) n.mode = "aim";
  // The clock stops the run between walls, never in the middle of a dash.
  if (n.mode === "aim") { if (n.tick >= RUN) n.mode = "over"; else n.phase += (Math.PI * 2) / (wallAt(n.seed, n.wall, n.wrong).period * TICK); }
  return n;
}

/** A finished run played again from its taps. */
export function replay(seed: number, wrong: number, taps: number[], to = Infinity): Run {
  const at = new Set(taps);
  let r = newRun(seed, wrong);
  while (r.mode !== "over" && r.tick < to) r = step(r, at.has(r.tick));
  return r;
}

/** Plays by itself, for the picture behind the title: taps when the right opening is there. */
export const wouldTap = (r: Run) => r.mode === "aim" && judge(r).fit === "perfect" && Math.abs(judge(r).dx) < 0.05;

/** The tick where the best `length` ticks of a run begin: the stretch with the most points. `scores`: the points and tick of each hit. */
export function bestStretch(hits: { tick: number; points: number }[], end: number, length: number): number {
  let best = Math.max(0, end - length), top = -1;
  for (const h of hits) {
    const from = Math.max(0, Math.min(h.tick - TICK, end - length)), sum = hits.reduce((s, x) => s + (x.tick >= from && x.tick < from + length ? x.points : 0), 0);
    if (sum > top) { top = sum; best = from; }
  }
  return best;
}
