import { blend, hexToRgb, rgbToHex, type RGB } from "./color.ts";
import { lift, lightsOf, type Spot } from "./drones.ts";
import { cleanWords, decodeGame, encodeGame, from64, type Shared } from "./game/link.ts";

/**
 * A fireworks show of a brand (/fireworks). Pure, no browser: where every shell and star is at any moment, the clock to
 * midnight and the share link. Lengths are in picture heights with y up from the water, z toward the viewer, times in
 * seconds. Everything that flies has gravity and linear drag, which has an exact solution, so each place is a direct
 * function of time: the page, the video and the picture of a moment are always the same.
 */
export type V3 = [number, number, number];
export type Kind = "mark" | "peony" | "willow" | "ring";
/**
 * One star, from the burst at `b`: v is its speed there, k its drag, g the gravity left after its lift. From `hang`
 * seconds on the lift is gone and it falls with drag k2 and gravity g2, from where it then is (p) at the speed it then has (u).
 */
export type Star = {
  b: V3; v: V3; k: number; g: number; hang: number; p: V3; u: V3; k2: number; g2: number;
  /** When it catches fire and when it is out; how long its streak reaches back and how bright that is; how fast it sheds sparks (a second) and how long those last. */
  lit: number; life: number; tail: number; trace: number; shed: number; ember: number;
  size: number; light: number; rgb: V3; seed: number; crackle: boolean;
};
export type Shell = { kind: Kind; at: number; rise: number; from: V3; burst: V3; lift: V3; rgb: V3; stars: Star[]; size: number; seed: number };

const RISE = { k: 0.8, g: 0.5 }, frac = (v: number) => v - Math.floor(v), c01 = (v: number) => Math.min(1, Math.max(0, v));
const hash = (n: number) => frac(Math.sin(n * 127.1 + 3.7) * 43758.5453);
/** How far a speed of 1 has carried after t, and how far gravity has pulled, under drag k. */
const run = (k: number, t: number) => (1 - Math.exp(-k * t)) / k, sink = (k: number, g: number, t: number) => (g / k) * (t - run(k, t));
const linear = (hex: string): V3 => hexToRgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as V3;

/** Where a star is `t` seconds after the burst. `o`: a point to write it into, for the loops that ask thousands of times a frame. */
export function starAt(s: Star, t: number, o: V3 = [0, 0, 0]): V3 {
  const flies = t <= s.hang, f = flies ? t : t - s.hang, k = flies ? s.k : s.k2, b = flies ? s.b : s.p, v = flies ? s.v : s.u, r = run(k, f);
  o[0] = b[0] + v[0] * r; o[1] = b[1] + v[1] * r - ((flies ? s.g : s.g2) / k) * (f - r); o[2] = b[2] + v[2] * r;
  return o;
}
/** How bright a star burns, 0 to 1: full until the last part of its life. */
export const burnAt = (s: Star, t: number) => (t < s.lit || t >= s.life ? 0 : c01((1 - t / s.life) / 0.45) ** 1.3);
/** Where a shell is `t` seconds after it left its mortar, up to its burst. */
export function shellAt(s: Shell, t: number): V3 { const r = run(RISE.k, t); return [s.from[0] + s.lift[0] * r, s.from[1] + s.lift[1] * r - sink(RISE.k, RISE.g, t), 0]; }

function star(o: Omit<Star, "p" | "u" | "k2" | "g2" | "crackle"> & Partial<Pick<Star, "k2" | "g2" | "crackle">>): Star {
  const s: Star = { p: o.b, u: [0, 0, 0], k2: o.k, g2: o.g, crackle: false, ...o };
  if (s.hang < s.life) { const e = Math.exp(-s.k * s.hang); s.p = starAt({ ...s, hang: Infinity }, s.hang); s.u = [s.v[0] * e, s.v[1] * e - (s.g / s.k) * (1 - e), s.v[2] * e]; }
  return s;
}

/** A shell that bursts at `burst` at the moment `burstAt`, at the top of its flight. */
function shell(kind: Kind, burstAt: number, burst: V3, rgb: V3, stars: Star[], seed: number, from = burst[0] * 0.8, size = 1): Shell {
  // The speed that reaches this height just as it comes to rest, found by halving.
  let lo = 0.05, hi = 6;
  for (let i = 0; i < 40; i++) { const t = (lo + hi) / 2, up = (RISE.g / RISE.k) * (Math.exp(RISE.k * t) - 1); if (up * run(RISE.k, t) - sink(RISE.k, RISE.g, t) < burst[1]) lo = t; else hi = t; }
  const rise = lo, r = run(RISE.k, rise);
  return { kind, at: burstAt - rise, rise, from: [from, 0, 0], burst, lift: [(burst[0] - from) / r, (RISE.g / RISE.k) * (Math.exp(RISE.k * rise) - 1), 0], rgb, stars, size, seed };
}

/** The light for a pixel of the logo: its own color, bright enough for a night sky. Black and gray burn white, as no star burns gray. */
const inkOf = (c: RGB): V3 => linear(Math.max(...c) - Math.min(...c) < 28 ? rgbToHex(blend([255, 250, 240], hexToRgb(lift(rgbToHex(c))), 0.7)) : lift(rgbToHex(c)));

/** Seconds from the burst until a star of the logo is on its spot, on average; each one a little apart. */
export const LAND = 0.95;
const MARK = { k: 4.2, g: 0.09 };
export type Mark = { spots: Spot[]; colors: string[] };
/**
 * The logo (or a line of words) as shells: every star flies out of a burst and is slowed by the air until it reaches its
 * spot at `land` seconds, then the whole picture sinks slowly at the one speed drag allows, and at `hold` lets go.
 * A wide picture opens out of several shells side by side. `width`: the longer side.
 */
export function markShells(burstAt: number, mark: Mark, center: [number, number], width: number, opts: { hold?: number; land?: number; seed?: number; shells?: number; size?: number; tail?: number } = {}): Shell[] {
  const { hold = 2.6, land = LAND, seed = 1, size = 1, tail = 0.8 } = opts, lights = lightsOf(mark.colors), xs = mark.spots.map((s) => s.x), ys = mark.spots.map((s) => s.y);
  if (!xs.length) return [];
  const x0 = Math.min(...xs), wide = Math.max(...xs) - x0 || 1, high = Math.max(...ys) - Math.min(...ys) || 0.1, n = opts.shells ?? Math.min(5, Math.max(1, Math.round(wide / high / 1.3)));
  const inks = new Map<string, V3>(), ink = (c: RGB) => { const key = c.join(); let v = inks.get(key); if (!v) inks.set(key, (v = inkOf(c))); return v; };
  return Array.from({ length: n }, (_, i) => {
    const b: V3 = [center[0] + (x0 + (wide * (i + 0.5)) / n) * width, center[1], 0], mine = mark.spots.filter((s) => Math.min(n - 1, Math.floor(((s.x - x0) / wide) * n)) === i);
    const stars = mine.map((s, j) => {
      const q = seed * 97 + i * 31 + j, on = land * (0.9 + hash(q) * 0.2) + (s.edge ? 0 : land * 0.14), r = run(MARK.k, on), tx = center[0] + s.x * width, ty = center[1] + s.y * width;
      return star({ b, v: [(tx - b[0]) / r, (ty - b[1] + sink(MARK.k, MARK.g, on)) / r, 0], ...MARK, hang: hold + hash(q + 0.4) * 0.45, k2: 1.1 + hash(q + 0.7) * 1.3, g2: 0.42, lit: hash(q + 0.6) ** 1.5 * land * 0.75, life: hold + 1.1 + hash(q + 0.2) * 0.9, tail, trace: 0.34, shed: 7, ember: 1.25, size: size * (s.edge ? 1.12 : 0.95), light: s.edge ? 2.4 : 2, rgb: ink(s.rgb), seed: q });
    });
    return shell("mark", burstAt + (n > 1 ? i * 0.06 : 0), b, stars[0]?.rgb ?? linear(lights[0]), stars, seed + i, b[0] * 0.55, 1.4);
  }).filter((s) => s.stars.length);
}

/** An ordinary shell for the rhythm around the logo. `size`: how far its stars get. */
export function plainShell(kind: Exclude<Kind, "mark">, burstAt: number, at: [number, number], size: number, color: string, seed: number, count = kind === "willow" ? 110 : kind === "ring" ? 64 : 170): Shell {
  const b: V3 = [at[0], at[1], 0], rgb = linear(lightsOf([color])[0]), pale = rgb.map((v) => v * 0.45 + 0.55) as V3, tip = hash(seed) * 2.2, lean = 0.5 + hash(seed + 5) * 0.4;
  const how = { peony: { k: 2.5, g: 0.2, life: 1.75, tail: 0.34, trace: 0.62, shed: 0, ember: 0 }, willow: { k: 1.9, g: 0.34, life: 3.1, tail: 0.8, trace: 0.62, shed: 14, ember: 0.9 }, ring: { k: 2.8, g: 0.16, life: 1.45, tail: 0.24, trace: 0.4, shed: 0, ember: 0 } }[kind];
  const stars = Array.from({ length: count }, (_, j) => {
    const q = seed * 113 + j, u = (j + 0.5) / count, a = kind === "ring" ? u * Math.PI * 2 : j * 2.399963, up = 1 - 2 * u, r = Math.sqrt(1 - up * up);
    // Evenly over a ball, or around a hoop that leans away.
    let d: V3 = [Math.cos(a) * r, up, Math.sin(a) * r];
    if (kind === "ring") { const x = Math.cos(a), y = Math.sin(a) * lean, z = Math.sin(a) * Math.sqrt(1 - lean * lean); d = [x * Math.cos(tip) - y * Math.sin(tip), x * Math.sin(tip) + y * Math.cos(tip), z]; }
    const speed = size * how.k * (0.93 + hash(q) * 0.1);
    return star({ b, v: [d[0] * speed, d[1] * speed, d[2] * speed], k: how.k, g: how.g, hang: Infinity, lit: 0, life: how.life * (0.82 + hash(q + 0.3) * 0.3), tail: how.tail, trace: how.trace, shed: how.shed, ember: how.ember, size: kind === "willow" ? 0.66 : 0.92, light: kind === "willow" ? 1 : 1.5, rgb: kind === "peony" && j % 5 === 0 ? pale : rgb, seed: q, crackle: kind === "ring" || (kind === "peony" && j % 3 === 0) });
  });
  return shell(kind, burstAt, b, rgb, stars, seed, undefined, size / 0.3);
}

// ---- drawing it

/** `x`, `y`: the point in the middle of the picture; `far`: how far the lens is from the burst, so a near star grows as it passes. */
export type View = { x: number; y: number; zoom: number; far: number; aspect: number };
/** Numbers a streak: x0 y0 width0 light0, x1 y1 width1 light1, red green blue. In picture heights from the middle; a streak of no length is a point. */
export const STREAK = 11, MOST = 90000;
const DOT = 0.0021, STEPS = 7;

/** The sparks a star sheds: where and how bright each one is born never changes, so it is worked out once. */
type Ember = { born: number; p: V3; burn: number; h: number; q: number; long: number };
const shed = new WeakMap<Star, Ember[]>();
function embersOf(a: Star): Ember[] {
  let all = shed.get(a);
  if (all) return all;
  const off = hash(a.seed + 0.9);
  all = [];
  for (let j = 0; (j + off) / a.shed < a.life * 0.9; j++) { const born = (j + off) / a.shed, q = a.seed * 11 + j; all.push({ born, p: starAt(a, born), burn: burnAt(a, born), h: hash(q), q, long: a.ember * (0.6 + 0.4 * hash(q + 2)) }); }
  shed.set(a, all);
  return all;
}

/** Everything that glows at time t, as streaks into `out`. Gives how many. */
export function streaks(shells: Shell[], t: number, view: View, out: Float32Array): number {
  const { zoom, far, aspect } = view, room = Math.floor(out.length / STREAK), edge = aspect / 2 + 0.3;
  let n = 0;
  // Past the lens a spark is wide and faint, as an eye that looks at the burst sees it.
  const dim = (p: V3) => c01((far - p[2] - 0.03) / (far * 0.3));
  const wide = zoom ** 0.6, near = far - 0.03;
  /** From the point x0 y0 z0 to x1 y1 z1. No arrays are made here: this runs tens of thousands of times a frame. */
  const put = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, wa: number, wb: number, la: number, lb: number, c: V3) => {
    if (z0 > near || z1 > near || n >= room || (la <= 0.002 && lb <= 0.002)) return;
    const sa = far / (far - z0), sb = far / (far - z1), ax = (x0 - view.x) * zoom * sa, ay = (y0 - view.y) * zoom * sa, bx = (x1 - view.x) * zoom * sb, by = (y1 - view.y) * zoom * sb;
    if (Math.min(ax, bx) > edge || Math.max(ax, bx) < -edge || Math.min(ay, by) > 0.8 || Math.max(ay, by) < -0.8) return;
    const o = n++ * STREAK;
    out[o] = ax; out[o + 1] = ay; out[o + 2] = wa * wide * sa; out[o + 3] = la; out[o + 4] = bx; out[o + 5] = by; out[o + 6] = wb * wide * sb; out[o + 7] = lb; out[o + 8] = c[0]; out[o + 9] = c[1]; out[o + 10] = c[2];
  };
  const dot = (p: V3, w: number, l: number, c: V3) => { const v = l * dim(p); put(p[0], p[1], p[2], p[0], p[1], p[2], w, w, v, v, c); };
  /** The streak a flying thing leaves: where it was, back to `long` seconds ago. Slow parts lie on top of each other, so they shine less. */
  let p: V3 = [0, 0, 0], was: V3 = [0, 0, 0];
  const trail = (at: (t: number, o: V3) => V3, now: number, long: number, w: number, l: number, c: V3) => {
    const back = Math.min(long, now); at(now, p);
    for (let i = 1; i <= STEPS && back > 0; i++) {
      const u0 = (i - 1) / STEPS, u1 = i / STEPS, s = far / (far - p[2]), fade = (u: number) => (1 - u * (back / long)) ** 2;
      at(now - back * u1, was);
      const sb = far / (far - was[2]), dx = (p[0] - view.x) * s - (was[0] - view.x) * sb, dy = (p[1] - view.y) * s - (was[1] - view.y) * sb, k = Math.min(1, (Math.sqrt(dx * dx + dy * dy) * zoom) / (w * wide * s * 2));
      if (k > 0.04) put(p[0], p[1], p[2], was[0], was[1], was[2], w * (1 - 0.7 * u0), w * (1 - 0.7 * u1), l * fade(u0) * k * dim(p), l * fade(u1) * k * dim(was), c);
      const q = p; p = was; was = q;
    }
  };
  const WARM: V3 = [1, 0.72, 0.38], sparkOf = (c: V3): V3 => [c[0] * 0.72 + WARM[0] * 0.28, c[1] * 0.72 + WARM[1] * 0.28, c[2] * 0.72 + WARM[2] * 0.28];
  for (const s of shells) {
    const up = t - s.at, age = up - s.rise;
    if (up < 0 || age > 8) continue;
    if (age < 0.7) {
      // The rising shell: a gold tail that sheds sparks, which outlive the burst.
      if (age < 0) { trail((v, o) => { const q = shellAt(s, v); o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; return o; }, up, 0.5, DOT * 1.5, 1.3, WARM); dot(shellAt(s, up), DOT * 1.7, 2.4, [1, 0.88, 0.66]); }
      for (let j = Math.max(0, Math.floor((up - 0.75) * 70)); j / 70 < Math.min(up, s.rise); j++) {
        const born = j / 70, e = up - born, q = s.seed * 53 + j; if (e > 0.7) continue;
        const p = shellAt(s, born); dot([p[0] + (hash(q) - 0.5) * 0.07 * e, p[1] - 0.06 * e - 0.1 * e * e, 0], DOT * 0.62, (1 - e / 0.7) ** 1.5 * (0.5 + hash(q + Math.floor(t * 24)) * 1.4), WARM);
      }
      if (age < 0 && up < 0.12) dot([s.from[0], 0.004, 0], DOT * 5 * (1 - up / 0.12), 1.4, WARM);
    }
    if (age < 0) continue;
    // The burst itself: one small white point for a blink, never more.
    if (age < 0.12) dot(s.burst, DOT * 3.4 * (1 - age / 0.12), 1.8 * (1 - age / 0.12), [1, 0.95, 0.88]);
    for (const a of s.stars) {
      const burn = burnAt(a, age), w = DOT * a.size;
      if (burn > 0) {
        const flick = 0.86 + 0.14 * Math.sin(t * 23 + a.seed * 2.1), l = burn * a.light * flick, at = starAt(a, age);
        dot(at, w * 1.2, l * 1.2, a.rgb);
        trail((v, o) => starAt(a, v, o), age, Math.min(a.tail, age - a.lit + 0.02), w * 0.82, l * a.trace, a.rgb);
      }
      if (a.crackle && age > a.life && age < a.life + 0.3) {
        const e = (age - a.life) / 0.3, p = starAt(a, a.life);
        for (let j = 0; j < 5; j++) { const q = a.seed * 7 + j, d = 0.026 * (1 - (1 - e) ** 3), r = hash(q) * 6.283; dot([p[0] + Math.cos(r) * d * (0.5 + hash(q + 1)), p[1] + Math.sin(r) * d * (0.5 + hash(q + 1)) - 0.012 * e * e, p[2]], w * 0.62, (1 - e) * 1.5 * (hash(q + Math.floor(t * 30)) > 0.4 ? 1 : 0.15), [1, 0.9, 0.74]); }
      }
      if (a.shed) {
        const glow = sparkOf(a.rgb), all = embersOf(a), off = all.length ? all[0].born * a.shed : 0;
        for (let j = Math.max(0, Math.ceil(Math.max(a.lit, age - a.ember) * a.shed - off)); j < all.length && all[j].born < age; j++) {
          const { born, p, burn, h, q, long } = all[j], e = age - born, k = 1 - e / long;
          if (k <= 0) continue;
          // It falls faster and faster, so its own short streak grows as it goes.
          const e0 = Math.max(0, e - 0.07), side = (h - 0.5) * 0.04, l = burn * k * 0.85 * dim(p) * (hash(q + Math.floor(t * 20 + h * 9)) > 0.35 ? 1 : 0.25);
          put(p[0] + side * e, p[1] - 0.03 * e - 0.13 * e * e, p[2], p[0] + side * e0, p[1] - 0.03 * e0 - 0.13 * e0 * e0, p[2], w * 0.5, w * 0.3, l, l * 0.2, glow);
        }
      }
    }
  }
  return n;
}

// ---- the show

/** The whole show in seconds, and its two still pictures: every star of the logo is on its spot, and every star of the words. */
export const SHOW = 18.5, STILL_AT = 4.35, WORDS_STILL = 11.7;
const OPENS = 2.6, WORDS_AT = 9;

/** The logo, then the words, with ordinary shells in the brand's colors around them. `lines`: one or two lines of words, each a picture cut into spots. */
export function newShow(logo: Mark, lines: Mark[]): Shell[] {
  const lights = [...lightsOf(logo.colors), "#FFF6E6"].slice(0, Math.max(2, lightsOf(logo.colors).length)), of = (i: number) => lights[i % lights.length], xs = logo.spots.map((s) => s.x), ys = logo.spots.map((s) => s.y);
  const wide = Math.max(...xs) - Math.min(...xs), high = Math.max(...ys) - Math.min(...ys), size = Math.min(0.44 / high, 1.05 / wide), rows = lines.filter((l) => l.spots.length);
  const words = rows.flatMap((l, i) => {
    const h = Math.max(...l.spots.map((s) => s.y)) - Math.min(...l.spots.map((s) => s.y)), two = rows.length > 1;
    return markShells(WORDS_AT + i * 0.7, l, [0, two ? 0.52 - i * 0.22 : 0.42], Math.min((two ? 0.17 : 0.26) / h, 1.15), { hold: 4.6 - i * 0.7, seed: 40 + i * 9, size: 0.95 });
  });
  // Never more than two bursts within a second of each other's, and none near the middle while the logo or the words hang there.
  const around: Shell[] = ([
    ["peony", 1.5, -0.5, 0.36, 0.2, 1], ["peony", 1.95, 0.5, 0.4, 0.2, 2], ["willow", 3.5, -0.66, 0.46, 0.24, 0], ["willow", 3.9, 0.66, 0.46, 0.24, 0], ["ring", 4.7, 0.62, 0.22, 0.13, 1], ["peony", 5.3, -0.62, 0.22, 0.15, 2],
    ["peony", 6.6, 0, 0.5, 0.27, 1], ["ring", 7.1, 0, 0.5, 0.36, 0], ["willow", 7.7, 0.4, 0.42, 0.25, 2], ["willow", 8, -0.4, 0.42, 0.25, 2],
    ["peony", 10.4, -0.7, 0.24, 0.15, 0], ["peony", 11, 0.7, 0.24, 0.15, 1], ["ring", 11.8, -0.72, 0.5, 0.13, 2], ["ring", 12.4, 0.72, 0.5, 0.13, 0],
    ["willow", 14, 0, 0.5, 0.36, 0], ["willow", 14.4, -0.45, 0.42, 0.3, 1], ["willow", 14.8, 0.45, 0.42, 0.3, 1], ["peony", 15.2, -0.2, 0.3, 0.18, 2], ["ring", 15.6, 0.22, 0.34, 0.2, 2],
  ] as const).map(([kind, t, x, y, r, c], i) => plainShell(kind, t, [x, y], r, of(c), 80 + i));
  return [...around, ...markShells(OPENS, logo, [0, 0.42], size, { hold: 2.9, seed: 3 }), ...words].sort((a, b) => a.at - b.at);
}

// ---- the clock

/** The year a show made now is for: the coming one, or in January the one that has just begun. */
export const yearFor = (now: Date) => now.getFullYear() + (now.getMonth() === 0 ? 0 : 1);
/** The first moment of that year where this clock is, or null once it has passed. */
export function untilYear(year: number, now: Date): { days: number; hours: number; minutes: number; seconds: number; ms: number } | null {
  const ms = new Date(year, 0, 1).getTime() - now.getTime(), s = Math.ceil(ms / 1000);
  return ms <= 0 ? null : { ms, days: Math.floor(s / 86400), hours: Math.floor(s / 3600) % 24, minutes: Math.floor(s / 60) % 60, seconds: s % 60 };
}

// ---- the link

/** `year`: midnight at the start of this year, or null to play when they tap. */
export type Words = { first: string; second: string; year: number | null };
export const LONG = { first: 18, second: 18 } as const;

/** `packed` is the logo, name, colors and font as every other Lumeo link carries them (lib/game/link). The words go in with them, the year after a ~. */
export function showLink(origin: string, packed: string, w: Words): string | null {
  const s = decodeGame(packed), first = cleanWords(w.first, LONG.first);
  if (!s || !first) return null;
  return `${origin}/fireworks#${encodeGame({ ...s.game, title: first, message: cleanWords(w.second, LONG.second) }, from64(packed.split(".")[2]))}~${w.year ?? 0}`;
}
/** The show a link carries, null when there is none, "broken" when anything about it is off. */
export function readShow(hash: string): { words: Words; packed: string; brand: Shared["game"] } | "broken" | null {
  const s = hash.replace(/^#/, "");
  if (!s) return null;
  const [packed, year = "", more] = s.split("~"), made = decodeGame(packed);
  if (!made || more !== undefined || !/^(0|2\d{3})$/.test(year)) return "broken";
  return { packed, brand: made.game, words: { first: [...made.game.title].slice(0, LONG.first).join(""), second: [...made.game.message].slice(0, LONG.second).join(""), year: Number(year) || null } };
}
