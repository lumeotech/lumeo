import { outlineField } from "./cast.ts";
import { cleanWords } from "./game/link.ts";
import type { Mark } from "./logo-mark.ts";

/**
 * A logo frozen in a block of clear ice that melts between two moments. Pure, no browser.
 * Every point of the block has one number, `lastsAt`: how far the melt has to go before that point is water. The ice at
 * any moment is every point whose number is still ahead, so it can only shrink. Lengths are in lengths of the logo's
 * longer side, y is up from the block's foot. components/ice/stage.ts draws the same field, line for line.
 */
export type Block = {
  /** The logo's outline as a distance, n × n over a square SPAN wide with the logo in its middle; below zero inside. */
  field: Float32Array;
  n: number;
  /** The logo's own width and height, and half its thickness. */
  w: number;
  h: number;
  deep: number;
  /** How high over the ground the logo is frozen. */
  foot: number;
  /** Half the block's width, its height, half its depth. */
  half: number;
  tall: number;
  thick: number;
  /** The melt's steps at even times: `level[i]` is the field value that is melting i/(STEPS-1) of the way through. */
  level: Float64Array;
  /** The share of the ice that is water when the field value i/(STEPS-1) melts. */
  melted: Float64Array;
  /** The ice there was at the start. */
  volume: number;
};
export const SPAN = 1.64, STEPS = 401;
/** Clear ice beside and above the logo, under it, and in front of and behind it. */
const SIDE = 0.17, FOOT = 0.13, FRONT = 0.16, DEEP = 0.1;
/** Flats cut off the block: a direction and how much of its corner goes. */
export const FLATS = [[0.72, 0.62, 0.31, 0.075], [-0.66, 0.7, -0.27, 0.06], [-0.71, 0.2, 0.68, 0.055], [0.62, -0.1, -0.78, 0.05]] as const;
/** Ice is lighter than its water. */
export const DENSITY = 0.917;
/** How deep the water lies. */
export const DEPTH = 0.05;

/** `n` cells a side for the outline, `points` for the measure: fewer make a rough block in a moment. */
export function blockOf(m: Mark, n = 512, points = 80000): Block {
  const mask = new Uint8Array(n * n), M = m.n, per = 0.8, from = n < M ? m.field : soften(soften(soften(m.field, M), M), M);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = ((x + 0.5) / n - 0.5) * SPAN * per * M + M / 2 - 0.5, v = ((y + 0.5) / n - 0.5) * SPAN * per * M + M / 2 - 0.5, a = Math.floor(u), b = Math.floor(v);
    if (a < 0 || b < 0 || a >= M - 1 || b >= M - 1) continue;
    const i = b * M + a, s = u - a, t = v - b;
    mask[y * n + x] = (from[i] * (1 - s) + from[i + 1] * s) * (1 - t) + (from[i + M] * (1 - s) + from[i + M + 1] * s) * t < 0 ? 1 : 0;
  }
  const field = soften(soften(outlineField(mask, n).map((d) => d * SPAN), n), n), b: Block = { field, n, w: m.w, h: m.h, deep: DEEP, foot: FOOT, half: m.w / 2 + SIDE, tall: m.h + SIDE + FOOT, thick: DEEP + FRONT, level: new Float64Array(STEPS), melted: new Float64Array(STEPS), volume: 0 };
  return melt(b, points);
}

/** A cell-sharp outline shows as steps on a wet edge: two passes of a small blur take them off. */
function soften(f: Float32Array, n: number): Float32Array {
  let a = f;
  for (const s of [1, n, 1, n]) { const o: Float32Array = a.slice(); for (let i = 2 * n; i < n * n - 2 * n; i++) o[i] = (a[i - 2 * s] + 4 * a[i - s] + 6 * a[i] + 4 * a[i + s] + a[i + 2 * s]) / 16; a = o; }
  return a;
}

const outline = (b: Block, x: number, y: number) => {
  const at = (v: number) => Math.min(b.n - 1, Math.max(0, Math.floor((v / SPAN + 0.5) * b.n)));
  return b.field[at(-(y - FOOT - b.h / 2)) * b.n + at(x)];
};
/** Distance to the logo inside the ice. */
export function toLogo(b: Block, x: number, y: number, z: number): number {
  const u = outline(b, x, y), v = Math.abs(z) - b.deep;
  return Math.min(Math.max(u, v), 0) + Math.sqrt(Math.max(u, 0) ** 2 + Math.max(v, 0) ** 2);
}
/** Distance to the air: each side counts, so where two or three meet, warmth comes from all of them and the ice goes first. */
export function toAir(b: Block, x: number, y: number, z: number): number {
  // Asked for half a million times a block, so nothing is allocated here.
  let least = Infinity, sum = 0;
  const side = (d: number) => { if (d < least) least = d; sum += 1 / (d * d); };
  side(b.half - x); side(b.half + x); side(b.tall - y); side(b.thick - z); side(b.thick + z);
  for (let i = 0; i < FLATS.length; i++) { const f = FLATS[i]; side(Math.abs(f[0]) * b.half + Math.max(0, f[1]) * b.tall + Math.abs(f[2]) * b.thick - f[3] - (f[0] * x + f[1] * y + f[2] * z)); }
  return least <= 0 ? least : 1 / Math.sqrt(sum);
}
/** 0 at the block's skin, 1 at the logo. The foot melts evenly, so what is left always stands flat and the logo comes down to the ground. */
export function lastsAt(b: Block, x: number, y: number, z: number): number {
  const air = toAir(b, x, y, z);
  return air <= 0 ? 0 : Math.min(air / (air + Math.max(0, toLogo(b, x, y, z))), y / FOOT);
}

/**
 * The melt law: warmth comes in through the surface, so the ice lost in a moment goes with the surface there is. The
 * block is measured once (how much ice lies under each value, and how big the surface is there); dividing the one by the
 * other gives how long each layer takes.
 */
function melt(b: Block, N: number): Block {
  const bins = STEPS - 1, ice = new Float64Array(bins), skin = new Float64Array(bins), e = 0.006, each = (4 * b.half * b.tall * b.thick) / N;
  // Points spread evenly but on no grid (the R3 sequence): a grid would count the flat foot in lumps.
  for (let i = 1; i <= N; i++) {
    const x = (2 * ((i * 0.8191725134) % 1) - 1) * b.half, y = ((i * 0.6710436067) % 1) * b.tall, z = (2 * ((i * 0.5497004779) % 1) - 1) * b.thick;
    if (toLogo(b, x, y, z) <= 0) continue;
    const v = lastsAt(b, x, y, z);
    if (v <= 0) continue;
    const k = Math.min(bins - 1, Math.floor(v * bins)), g = Math.hypot(lastsAt(b, x + e, y, z) - v, lastsAt(b, x, y + e, z) - v, lastsAt(b, x, y, z + e) - v) / e;
    ice[k] += each; skin[k] += g * each * bins;
  }
  // The measure is a count of points: neighbors even it out.
  const even = (a: Float64Array) => a.map((_, i) => { let s = 0, w = 0; for (let k = -4; k <= 4; k++) if (i + k >= 0 && i + k < bins) { s += a[i + k]; w++; } return s / w; });
  const I = even(ice), S = even(skin), time = new Float64Array(STEPS);
  b.volume = I.reduce((p, v) => p + v, 0);
  for (let i = 0, v = 0; i < bins; i++) { v += I[i]; b.melted[i + 1] = Math.min(1, v / b.volume); time[i + 1] = time[i] + I[i] / Math.max(S[i], 1e-9); }
  b.melted[bins] = 1;
  for (let i = 0, k = 0; i < STEPS; i++) {
    const t = (i / bins) * time[bins];
    while (k < bins - 1 && time[k + 1] < t) k++;
    b.level[i] = (k + Math.min(1, Math.max(0, (t - time[k]) / Math.max(time[k + 1] - time[k], 1e-12)))) / bins;
  }
  b.level[0] = 0; b.level[bins] = 1;
  return b;
}

const read = (a: Float64Array, v: number) => { const x = Math.min(1, Math.max(0, v)) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(x)); return a[i] + (a[i + 1] - a[i]) * (x - i); };
/** How much of the time has gone at `now`: the same number for everyone, whatever their clock's time zone. All in ms since 1970, UTC. */
export const gone = (start: number, end: number, now: number) => (now >= end ? 1 : now <= start ? 0 : (now - start) / (end - start));
export type Moment = {
  /** The field value melting now, 0 to 1. */
  level: number;
  /** The share of the ice that is water, 0 to 1. */
  melted: number;
  /** How far the foot has melted: the logo stands this much lower. */
  sunk: number;
  /** How far the puddle has spread, for `puddleEdge`. */
  puddle: number;
};
export function momentAt(b: Block, part: number): Moment {
  const level = read(b.level, part), melted = read(b.melted, level);
  return { level, melted, sunk: level * FOOT, puddle: Math.sqrt((waterOf(b, melted) / DEPTH) / ROUND) };
}
export const waterOf = (b: Block, melted: number) => b.volume * melted * DENSITY;

/** The puddle's outline in a direction, for a spread of 1: a few tongues, wider than deep. */
export const puddleEdge = (a: number) => 1.1 + 0.13 * Math.sin(3 * a + 0.7) + 0.08 * Math.sin(5 * a + 2.1) + 0.24 * Math.cos(2 * a);
/** Its area at a spread of 1, the integral of half the outline squared. */
const ROUND = Math.PI * (1.1 ** 2 + (0.13 ** 2 + 0.08 ** 2 + 0.24 ** 2) / 2);

/** "2d 04h", then "3h 09m", then "2m 05s": two units, the ones that move. */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, two = (v: number) => String(v).padStart(2, "0");
  return d ? `${d}d ${two(h)}h` : h ? `${h}h ${two(m)}m` : `${m}m ${two(s % 60)}s`;
}

/** The melt is drawn in this many steps: one moves the ice's edge by less than a pixel or so. */
export const SHOWN = 600;
/** What there is to see at `now`, as a key that changes only when the picture does. */
export const sight = (f: { start: number; end: number }, now: number) => `${countdown(f.end - now)}|${Math.floor(gone(f.start, f.end, now) * SHOWN)}`;
/** How long until `sight` changes, in ms: the clock's next tick, the ice's next step or the end, whichever is first. Infinity once it is gone. */
export function untilNext(f: { start: number; end: number }, now: number): number {
  const left = f.end - now, s = Math.ceil(left / 1000), unit = s >= 86400 ? 3600 : s >= 3600 ? 60 : 1, long = f.end - f.start;
  if (left <= 0) return Infinity;
  const tick = left - (Math.floor(s / unit) * unit - 1) * 1000, step = now < f.start ? f.start - now : f.start + ((Math.floor(gone(f.start, f.end, now) * SHOWN) + 1) / SHOWN) * long - now;
  return Math.min(left, Math.max(1, Math.min(tick, step)));
}

/** What a link carries besides the logo: the moment it was frozen, the moment it is gone, and the words for then. */
export type Freeze = { start: number; end: number; words: string };
export const WORDS = 24, SHORTEST = 60e3, LONGEST = 366 * 864e5;
const seconds = (ms: number) => Math.round(ms / 1000).toString(36);
/** A freeze the page can show, or null: a link may be cut short or made up. */
export function cleanFreeze(v: { start: number; end: number; words: string }): Freeze | null {
  const { start, end } = v;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < Date.UTC(2020, 0) || end > Date.UTC(2100, 0) || end - start < SHORTEST || end - start > LONGEST) return null;
  return { start, end, words: cleanWords(v.words, WORDS) || "Out now." };
}
export function iceLink(origin: string, f: Freeze, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams({ from: seconds(f.start), to: seconds(f.end), say: f.words, ...("id" in kit ? { kit: kit.id } : {}) });
  return `${origin}/ice?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readIceLink(search: string, hash: string): { freeze: Freeze | null; kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), ms = (k: string) => (/^[0-9a-z]{1,8}$/.test(q.get(k) ?? "") ? parseInt(q.get(k)!, 36) * 1000 : NaN);
  return { freeze: cleanFreeze({ start: ms("from"), end: ms("to"), words: q.get("say") ?? "" }), kit: q.get("kit"), packed: hash.replace(/^#/, "") || null };
}

/** What a date and a time field mean in a time zone, as ms since 1970. An hour the clocks skip lands after the jump. */
export function momentIn(date: string, time: string, zone: string): number {
  const wall = Date.parse(`${date}T${time}Z`);
  if (Number.isNaN(wall)) return NaN;
  const off = (t: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(t).map((v) => [v.type, v.value])); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000; };
  const first = wall - off(wall), again = wall - off(first);
  return first === again ? first : Math.max(first, again);
}
/** "Fri, Jan 1, 2027, 9:00 AM EST": the same moment, said in the reader's own time zone. */
export const sayMoment = (t: number, zone?: string) => new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(t).replace(/\u202f/g, " ");
