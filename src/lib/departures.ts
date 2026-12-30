import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { contrast, isHex } from "./color.ts";
import { cleanWords, decodeGame, from64, to64, type Shared } from "./game/link.ts";
import { labelAt, type Mark } from "./logo-mark.ts";

/**
 * An airport split-flap board. Every flap sits on a drum that only turns one way: the space, A to Z, 0 to 9, a few
 * signs, then the brand's color flaps. A color flap is printed in two halves, so a flap is two pixels of the logo. To
 * show something else a flap has to step through everything in between, one leaf at a time, and the board at any moment
 * is worked out from the time alone. Pure, no browser.
 */
export const CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:!?&+-/'";
/** Leaves a second each drum lets fall, and how far apart two drums can be. */
export const RATE = 26;
const UNEVEN = 0.035;

/** `cell`: how wide a flap is for its height. `pad`: columns left empty on both sides of the news. */
export type Board = { cols: number; rows: number; cell: number; pad?: number };
export type Line = { time: string; news: string; status: string };
/** The most lines a board takes, and the letters the editor lets into each column. A small board shows fewer. */
export const LINES = 6, LETTERS = { time: 5, news: 24, status: 9 } as const;
/** Three boards, each exactly 16 by 9. */
export type SizeId = "small" | "medium" | "large";
const wide = (cols: number, rows: number, pad: number): Board => ({ cols, rows, cell: (16 / 9) * (rows / cols), pad });
export const SIZES: Record<SizeId, Board> = { small: wide(30, 11, 1), medium: wide(40, 14, 2), large: wide(72, 26, 3) };

/** How many flaps a drum has when the logo has this many colors, the ground among them. */
export const drumSize = (colors: number) => CHARS.length + colors * colors;
/** The flap whose top half is color `a` and whose bottom half is color `b`. */
export const colorFlap = (a: number, b: number, colors: number) => CHARS.length + a * colors + b;

/** What the drum can show of a text: capitals without accents, and a space for what it does not have. */
export const flapText = (s: string) => [...s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u2010-\u2015]/g, "-")].map((c) => (CHARS.includes(c) ? c : " ")).join("");

function put(out: Uint8Array, b: Board, row: number, col: number, text: string, most: number) {
  [...flapText(text)].slice(0, most).forEach((c, i) => { if (row >= 0 && row < b.rows && col + i < b.cols) out[row * b.cols + col + i] = CHARS.indexOf(c); });
}
/** Words on the board, one string a row from `row` on. */
export function wordsOf(b: Board, words: string[], row = 0, col = 0): Uint8Array {
  const out = new Uint8Array(b.cols * b.rows);
  words.forEach((w, i) => put(out, b, row + i, col, w, b.cols - col));
  return out;
}
/** Where the three columns start and how long they can be. */
export function columns({ cols: all, pad = 0 }: Board) {
  const cols = all - 2 * pad, status = Math.max(8, Math.min(9, Math.round(cols * 0.27))), gap = cols >= 30 ? 2 : 1;
  return { time: { at: pad, long: 5 }, news: { at: pad + 5 + gap, long: cols - 5 - status - 2 * gap }, status: { at: pad + cols - status, long: status } };
}
/** The news in the middle of the board, with one or two empty rows between the lines where there is room. */
export function newsOf(b: Board, lines: Line[]): Uint8Array {
  const out = new Uint8Array(b.cols * b.rows), step = Math.max(1, Math.min(3, Math.floor((b.rows - 3) / Math.max(1, lines.length - 1)))), first = Math.floor((b.rows - ((lines.length - 1) * step + 1)) / 2), at = columns(b);
  lines.forEach((l, i) => (["time", "news", "status"] as const).forEach((k) => put(out, b, first + i * step, at[k].at, l[k], at[k].long)));
  return out;
}

/** The logo in flaps, two pixels to a flap (0 is the ground, `i + 1` the logo's color `i`), and how much of it the board gets right, 0 to 1: what the two have in common over everything either of them covers. */
export function logoOf(b: Board, m: Mark): { flaps: Uint8Array; likeness: number } {
  const S = 7, n = m.colors.length + 1, rows = b.rows * 2, pw = b.cell, ph = 0.5, room = Math.max(1, Math.round(rows * 0.09)), size = Math.min(((rows - 2 * room) * ph) / m.h, ((b.cols - 2) * pw) / m.w), votes = new Int32Array(n);
  const print = (x0: number, y0: number) => {
    const px = new Uint8Array(b.cols * rows);
    let same = 0, all = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < b.cols; c++) {
      votes.fill(0);
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) votes[labelAt(m, ((c + (i + 0.5) / S) * pw - x0) / size - m.w / 2, ((r + (j + 0.5) / S) * ph - y0) / size - m.h / 2) + 1]++;
      let best = 0;
      for (let k = 1; k < n; k++) if (votes[k] > votes[best]) best = k;
      px[r * b.cols + c] = best;
      if (best) { same += votes[best]; all += S * S; } else all += S * S - votes[0];
    }
    return { px, likeness: all ? same / all : 0 };
  };
  // In the exact middle an even logo stays even; with its edge on the edge of a pixel a straight one stays straight. Whichever shows more of it.
  const x = (b.cols * pw - m.w * size) / 2, y = (rows * ph - m.h * size) / 2, mid = print(x, y), edge = print(Math.round(x / pw) * pw, Math.round(y / ph) * ph), { px, likeness } = edge.likeness > mid.likeness + 0.04 ? edge : mid;
  return { flaps: Uint8Array.from({ length: b.cols * b.rows }, (_, i) => { const c = i % b.cols, r = (i / b.cols) | 0; return colorFlap(px[2 * r * b.cols + c], px[(2 * r + 1) * b.cols + c], n); }), likeness };
}
/** Under this a logo has lost its lines or its counters. */
export const ENOUGH = 0.66;

export const BLACK = "#121317", WHITE = "#F4F2EC";
/** The colors the board can turn into behind the logo, the best one first: one of the brand's own when the whole logo stands out on it. */
export function groundsOf(brand: string[], logo: string[]): string[] {
  const apart = (g: string) => Math.min(...logo.map((c) => contrast(c, g))), own = [...new Set(brand.map((c) => c.toUpperCase()))].filter((c) => isHex(c) && apart(c) >= 2.2 && contrast(c, BLACK) >= 1.25 && contrast(c, WHITE) >= 1.25).sort((a, b) => apart(b) - apart(a)).slice(0, 3);
  return [...own, ...[BLACK, WHITE].sort((a, b) => apart(b) - apart(a))];
}

/** One change of the board: when each drum starts, how fast it is and how many leaves it lets fall. */
export type Run = { from: Uint8Array; size: number; start: Float32Array; rate: Float32Array; steps: Uint16Array; end: number };
/** `sweep`: seconds the start takes to run across the board from left to right. */
export function runOf(b: Board, from: Uint8Array, to: Uint8Array, size: number, { sweep = 0.25, rate = RATE, seed = 1 } = {}): Run {
  const n = b.cols * b.rows, start = new Float32Array(n), rates = new Float32Array(n), steps = new Uint16Array(n), rnd = (i: number, k: number) => { const v = Math.sin((i + 1) * 12.9898 + (k + seed) * 78.233) * 43758.5453; return v - Math.floor(v); };
  let end = 0;
  for (let i = 0; i < n; i++) {
    start[i] = ((i % b.cols) / Math.max(1, b.cols - 1)) * sweep + rnd(i, 0) * (3 / rate);
    rates[i] = rate * (1 + (rnd(i, 1) * 2 - 1) * UNEVEN);
    steps[i] = (to[i] - from[i] + size) % size;
    if (steps[i]) end = Math.max(end, start[i] + steps[i] / rates[i]);
  }
  return { from, size, start, rate: rates, steps, end };
}
/** What each flap shows at `t`: the flap that is up, the one behind it, and how far the leaf between them has fallen (0 to 1). Four numbers a flap; the last is the time since its last leaf landed, or -1. */
export function boardAt(r: Run, t: number, out: Float32Array = new Float32Array(r.from.length * 4)): Float32Array {
  for (let i = 0; i < r.from.length; i++) {
    const p = Math.min(r.steps[i], Math.max(0, (t - r.start[i]) * r.rate[i])), k = Math.floor(p), up = (r.from[i] + k) % r.size, done = p >= r.steps[i];
    out[i * 4] = up;
    out[i * 4 + 1] = done ? up : (up + 1) % r.size;
    // A leaf falls: slow off the top, fast onto the stack.
    out[i * 4 + 2] = done ? 0 : (p - k) ** 1.7;
    out[i * 4 + 3] = done && r.steps[i] ? t - r.start[i] - r.steps[i] / r.rate[i] : -1;
  }
  return out;
}
/** Every leaf that lands between two moments, as [seconds, flap], in no order. */
export function landings(r: Run, a: number, b: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < r.from.length; i++) for (let k = Math.max(1, Math.ceil((a - r.start[i]) * r.rate[i])); k <= r.steps[i]; k++) { const t = r.start[i] + k / r.rate[i]; if (t >= b) break; if (t >= a) out.push([t, i]); }
  return out;
}

/** Several changes, one after the other, with `hold` seconds between them. */
export type Show = { runs: { run: Run; at: number }[]; end: number };
export function showOf(b: Board, from: Uint8Array, stops: { to: Uint8Array; sweep: number }[], size: number, hold = 2.6, first = 0): Show {
  const runs: Show["runs"] = [];
  let at = first, now = from;
  stops.forEach(({ to, sweep }, i) => { const run = runOf(b, now, to, size, { sweep, seed: i + 1 }); runs.push({ run, at }); at += run.end + hold; now = to; });
  return { runs, end: Math.max(0, at - hold) };
}
export function showAt(s: Show, t: number, out?: Float32Array): Float32Array {
  let i = 0;
  while (i + 1 < s.runs.length && t >= s.runs[i + 1].at) i++;
  return boardAt(s.runs[i].run, t - s.runs[i].at, out);
}

/** The sound of a show: one dry tick for every leaf that lands, on the side of the board where it lands. Where many land at once each is quieter, so the board gets louder by the root of their number. */
export function clicksOf(s: Show, cols: number, seconds: number, rate: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.ceil(seconds * rate), L = new Float32Array(n), R = new Float32Array(n), KINDS = 12, long = Math.round(rate * 0.024);
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
  const ticks = Array.from({ length: KINDS }, () => { const f = 1500 + 700 * rnd(), out = new Float32Array(long); let was = 0; for (let i = 0; i < long; i++) { const x = i / rate, w = rnd(); out[i] = (w - was * 0.72) * Math.exp(-x * 420) + Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 260) * 0.8; was = w; } return out; });
  for (const { run, at } of s.runs) {
    const all = landings(run, 0, run.end + 1), busy = new Uint16Array(Math.ceil((run.end + 1) * 25) + 1);
    for (const [t] of all) busy[Math.floor(t * 25)]++;
    for (const [t, i] of all) {
      const tick = ticks[Math.floor((rnd() * 0.5 + 0.5) * (KINDS - 0.001))], v = 0.34 / Math.max(1, busy[Math.floor(t * 25)]) ** 0.5, pan = ((i % cols) / Math.max(1, cols - 1)) * 1.2 - 0.6, k = Math.round((at + t) * rate);
      for (let j = 0; j < long && k + j < n; j++) { L[k + j] += tick[j] * v * (1 - pan); R[k + j] += tick[j] * v * (1 + pan); }
    }
  }
  for (const c of [L, R]) for (let i = 0; i < n; i++) c[i] = Math.tanh(c[i]);
  return [L, R];
}

// ---- the link

export type Setup = { size: SizeId; ground: string; lines: Line[] };
const IDS = Object.keys(SIZES) as SizeId[], MOST = 1200;
export const cleanLine = (l: Partial<Record<keyof Line, unknown>>): Line => ({ time: cleanWords(l.time, LETTERS.time), news: cleanWords(l.news, LETTERS.news), status: cleanWords(l.status, LETTERS.status) });
export const filled = (lines: Line[]) => lines.map(cleanLine).filter((l) => flapText(l.time + l.news + l.status).trim());
/** `packed` is the logo, the brand's name and colors as every other Lumeo link carries them (lib/game/link). The board and its lines go after a ~. Nothing after the # is sent to a server. */
export function departuresLink(origin: string, packed: string, s: Setup): string {
  const words = JSON.stringify([IDS.indexOf(s.size), s.ground.slice(1), ...filled(s.lines).slice(0, LINES).map((l) => [l.time, l.news, l.status])]);
  return `${origin}/departures#${packed}~${to64(deflateSync(strToU8(words), { level: 9 }))}`;
}
/** The board a link carries, null when there is none, "broken" when anything about it is off. */
export function readDepartures(hash: string): (Setup & { packed: string; brand: Shared["game"] }) | "broken" | null {
  const h = hash.replace(/^#/, "");
  if (!h) return null;
  const [packed, words = "", more] = h.split("~"), made = decodeGame(packed);
  if (!made || more !== undefined || !words || words.length > MOST || !/^[\w-]+$/.test(words)) return "broken";
  try {
    const v: unknown = JSON.parse(strFromU8(inflateSync(from64(words), { out: new Uint8Array(4096) })));
    if (!Array.isArray(v)) return "broken";
    const size = IDS[v[0]], ground = `#${v[1]}`, lines = filled(v.slice(2, 2 + LINES).map((l) => (Array.isArray(l) ? cleanLine({ time: l[0], news: l[1], status: l[2] }) : cleanLine({}))));
    return size && isHex(ground) && lines.length ? { packed, brand: made.game, size, ground, lines } : "broken";
  } catch { return "broken"; }
}
