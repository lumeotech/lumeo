import { hexToRgb, rgbToHex } from "./color.ts";
import { CURVE, GRIDS, MAX_CORNERS, MAX_LAYERS, MAX_SHAPES, MIN_CORNERS, type Shape, type TinyLogo } from "./tiny.ts";

/**
 * /chirp: a logo as sound. The small logo of /tiny is written as bytes that can be read from the front, so the drawing
 * grows while the sound plays. Every byte is four notes, one from each of four registers of a pentatonic scale. A rising
 * sweep says where a message begins, and Reed-Solomon check bytes repair notes that a noisy room swallowed. The ear is in
 * here too. What it hears can come from anyone: every count is bounded and only numbers, colors and plain letters come out.
 * Pure, no browser.
 */

// ---- bytes ------------------------------------------------------------------------------------------------------

export const NAME_MAX = 24, BYTES_MAX = 240;
type Model = number[];
const LEARN = 3, TOP = 2 ** 32, LOW = 2 ** 24;
interface Codec { flat(n: number, v: number): number; sym(m: Model, v: number): number }

/** A range coder. One very large number stands in for the usual carry handling. */
class Writer implements Codec {
  low = 0n; range = TOP; shifts = 0;
  private put(from: number, size: number, of: number) {
    const r = Math.floor(this.range / of);
    this.low += BigInt(r * from); this.range = r * size;
    while (this.range < LOW) { this.low <<= 8n; this.range *= 256; this.shifts++; }
  }
  flat(n: number, v: number) { if (!Number.isInteger(v) || v < 0 || v >= n) throw new Error("chirp: number out of range"); this.put(v, 1, n); return v; }
  sym(m: Model, v: number) {
    if (!(v in m)) throw new Error("chirp: symbol out of range");
    let from = 0, of = 0;
    m.forEach((c, i) => { if (i < v) from += c; of += c; });
    this.put(from, m[v], of); m[v] += LEARN;
    return v;
  }
  /** The shortest bytes that still land inside the last range; the reader takes zeros for what follows. */
  done(): Uint8Array<ArrayBuffer> {
    const n = this.shifts + 4;
    let v = this.low;
    for (let cut = BigInt(n * 8 - 8); cut >= 0n; cut -= 8n) { const up = ((this.low + (1n << cut) - 1n) >> cut) << cut; if (up < this.low + BigInt(this.range)) { v = up; break; } }
    const out = new Uint8Array(n);
    for (let i = n - 1; i >= 0; i--) { out[i] = Number(v & 255n); v >>= 8n; }
    let end = n;
    while (end > 1 && !out[end - 1]) end--;
    return out.slice(0, end);
  }
}

const BAD = new Error("chirp: not a logo"), SHORT = new Error("chirp: more to come");
class Reader implements Codec {
  code = 0; range = TOP; at = 0; bytes: Uint8Array; pad: number; whole: boolean;
  constructor(bytes: Uint8Array, pad: number, whole: boolean) { this.bytes = bytes; this.pad = pad; this.whole = whole; for (let i = 0; i < 4; i++) this.next(); }
  private next() {
    if (this.at >= this.bytes.length + 4) throw this.whole ? BAD : SHORT;
    this.code = this.code * 256 + (this.bytes[this.at] ?? this.pad); this.at++;
  }
  private take(from: number, size: number, r: number) { this.code -= r * from; this.range = r * size; while (this.range < LOW) { this.next(); this.range *= 256; } }
  flat(n: number) { const r = Math.floor(this.range / n), v = Math.min(n - 1, Math.floor(this.code / r)); this.take(v, 1, r); return v; }
  sym(m: Model) {
    const of = m.reduce((a, b) => a + b, 0), r = Math.floor(this.range / of), at = Math.min(of - 1, Math.floor(this.code / r));
    let v = 0, from = 0;
    while (from + m[v] <= at) from += m[v++];
    const size = m[v]; m[v] += LEARN; this.take(from, size, r);
    return v;
  }
}

/** A number from 0 up: how many bits it has, then the bits under its first. */
function num(c: Codec, m: Model, v: number): number {
  const k = c.sym(m, v ? 32 - Math.clz32(v) : 0);
  return k ? (1 << (k - 1)) + c.flat(1 << (k - 1), v - (1 << (k - 1))) : 0;
}
/** The same starting counts as /tiny's text. */
const start = () => ({
  shapes: [12, 3, 1, 1, 1, 1, 1], corners: [7, 8, 8, 12, 6, 2, 1, 1], kind: [[16, 1, 15, 7], [4, 1, 7, 7], [6, 1, 18, 14], [4, 3, 12, 10]] as Model[],
  turn: [[5, 22, 5, 4], [17, 11, 5, 7]] as Model[], far: [4, 2, 4, 8, 9, 8, 7, 4, 1, 1], aside: [[16, 3, 3, 5, 5, 4, 2, 1, 1, 1], [8, 3, 3, 6, 6, 5, 5, 1, 1, 1]] as Model[],
});

/** What came in so far. `shapes` of the last layer may end in one that is still being drawn; `closed` counts the finished ones. */
export type Part = { logo: TinyLogo; closed: number; points: number; name: string };

/** The message, once for both directions. `out` is filled as it goes, so a reader that runs out of bytes keeps what it had. */
function walk(c: Codec, v: TinyLogo | null, name: string, out: Part): void {
  const m = start(), tall = v ? +(v.h > v.w) : 0, g = c.flat(GRIDS.length, v ? GRIDS.indexOf(Math.max(v.w, v.h) as (typeof GRIDS)[number]) : 0), side = GRIDS[g], up = c.flat(2, tall), less = c.flat(side, v ? side - Math.min(v.w, v.h) : 0);
  const w = up ? side - less : side, h = up ? side : side - less;
  out.logo.w = w; out.logo.h = h;
  const layers = c.flat(MAX_LAYERS, v ? v.layers.length - 1 : 0) + 1;
  for (let l = 0; l < layers; l++) {
    const from = v?.layers[l], rgb = from ? hexToRgb(from.color) : [0, 0, 0], color = rgbToHex([c.flat(256, rgb[0]), c.flat(256, rgb[1]), c.flat(256, rgb[2])]).toUpperCase();
    const count = num(c, m.shapes, from ? from.shapes.length - 1 : 0) + 1, shapes: Shape[] = [];
    if (count > MAX_SHAPES) throw BAD;
    out.logo.layers.push({ color, shapes });
    for (let s = 0; s < count; s++) {
      const src = from?.shapes[s], n = num(c, m.corners, src ? src.length - MIN_CORNERS : 0) + MIN_CORNERS, shape: Shape = [];
      if (n > MAX_CORNERS) throw BAD;
      let way = 0, level = 0;
      for (let i = 0; i < n; i++) {
        const p = src?.[i], last = shape[i - 1];
        let x: number, y: number;
        if (!last) { x = c.flat(w + 1, p ? p.x : 0); y = c.flat(h + 1, p ? p.y : 0); }
        else {
          const dx = p ? p.x - last.x : 0, dy = p ? p.y - last.y : 0, q = dx > 0 && dy >= 0 ? 0 : dx <= 0 && dy > 0 ? 1 : dx < 0 && dy <= 0 ? 2 : 3;
          const [fwd, off] = q === 0 ? [dx, dy] : q === 1 ? [dy, -dx] : q === 2 ? [-dx, -dy] : [-dy, dx];
          if (p && fwd < 1) throw new Error("chirp: two corners in one place");
          const turned = i === 1 ? c.flat(4, q) : (way + c.sym(m.turn[+(last.r >= CURVE)], (q - way + 4) % 4)) % 4, a = num(c, m.far, p ? fwd - 1 : 0) + 1, b = num(c, m.aside[level], p ? off : 0);
          way = turned; level = +(b > 0);
          x = last.x + [a, -b, -a, b][way]; y = last.y + [b, a, -b, -a][way];
          if (x < 0 || y < 0 || x > w || y > h) throw BAD;
        }
        const r = c.sym(m.kind[last ? last.r : 0], p ? p.r : 0);
        if (!i) shapes.push(shape);
        shape.push({ x, y, r }); out.points++;
      }
      out.closed++;
    }
  }
  const text = new TextEncoder().encode(name), size = c.flat(NAME_MAX + 1, text.length), raw = new Uint8Array(size);
  for (let i = 0; i < size; i++) raw[i] = c.flat(256, text[i] ?? 0);
  out.name = cleanName(new TextDecoder().decode(raw));
}
const nothing = (): Part => ({ logo: { w: 1, h: 1, layers: [] }, closed: 0, points: 0, name: "" });

/** One line of plain letters that fits: no control marks, nothing that turns the reading direction. */
export function cleanName(v: string): string {
  const s = [...v.replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\u2028\u2029\ufffd]/gu, " ").replace(/\s+/g, " ").trim()];
  while (new TextEncoder().encode(s.join("")).length > NAME_MAX) s.pop();
  return s.join("").trim();
}

const spread = (s: Shape) => (Math.max(...s.map((p) => p.x)) - Math.min(...s.map((p) => p.x))) * (Math.max(...s.map((p) => p.y)) - Math.min(...s.map((p) => p.y)));
/** Each shape started after its longest side: the side that closes it is never written. The biggest shapes of a color go first, so the logo can be told early. */
const trimmed = (l: TinyLogo): TinyLogo => ({
  ...l, layers: l.layers.map((y) => ({ ...y, shapes: [...y.shapes].sort((a, b) => spread(b) - spread(a)).map((s) => {
    let at = 0, far = -1;
    s.forEach((p, i) => { const q = s[(i + s.length - 1) % s.length], d = Math.log2(1 + Math.abs(p.x - q.x)) + Math.log2(1 + Math.abs(p.y - q.y)); if (d > far) { far = d; at = i; } });
    return [...s.slice(at), ...s.slice(0, at)];
  }) })),
});

export function encodeLogo(logo: TinyLogo, name = ""): Uint8Array<ArrayBuffer> {
  if (!logo.layers.length || !logo.layers.every((l) => l.shapes.length)) throw new Error("chirp: nothing to send");
  const w = new Writer();
  walk(w, trimmed(logo), cleanName(name), nothing());
  return w.done();
}
/** The whole message, or null when it is not one. */
export function decodeLogo(bytes: Uint8Array): Part | null {
  const out = nothing();
  try { walk(new Reader(bytes, 0, true), null, "", out); } catch { return null; }
  // Exactly these bytes, not just some that happen to parse.
  const back = encodeLogo(out.logo, out.name);
  return out.logo.w > 0 && out.logo.h > 0 && back.length === bytes.length && back.every((b, i) => b === bytes[i]) ? out : null;
}
/** What the first bytes of a message already say for certain: read twice, with the lowest and the highest bytes behind them, and kept as far as both agree. */
export function readPart(bytes: Uint8Array): Part {
  const [a, b] = [0, 255].map((pad) => { const p = nothing(); try { walk(new Reader(bytes, pad, false), null, "", p); } catch { /* ran out, or the guess behind it made no sense */ } return p; });
  const out = nothing();
  if (a.logo.w !== b.logo.w || a.logo.h !== b.logo.h) return out;
  out.logo.w = a.logo.w; out.logo.h = a.logo.h;
  for (const [l, layer] of a.logo.layers.entries()) {
    const other = b.logo.layers[l];
    if (other?.color !== layer.color) return out;
    const shapes: Shape[] = [];
    out.logo.layers.push({ color: layer.color, shapes });
    for (const [s, shape] of layer.shapes.entries()) {
      const twin = other.shapes[s]; if (!twin) return out;
      let same = 0;
      while (same < shape.length && same < twin.length && shape[same].x === twin[same].x && shape[same].y === twin[same].y && shape[same].r === twin[same].r) same++;
      if (same) { shapes.push(shape.slice(0, same)); out.points += same; }
      if (same < shape.length || same < twin.length || out.closed >= Math.min(a.closed, b.closed)) return out;
      out.closed++;
    }
  }
  if (a.name === b.name) out.name = a.name;
  return out;
}

// ---- check bytes ------------------------------------------------------------------------------------------------

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0), inv = (a: number) => EXP[255 - LOG[a]];
const makers = new Map<number, number[]>();
function maker(n: number): number[] { const was = makers.get(n); if (was) return was; let g: number[] = [1]; for (let i = 0; i < n; i++) { const next: number[] = [...g, 0]; g.forEach((c, j) => { next[j + 1] ^= mul(c, EXP[i]); }); g = next; } makers.set(n, g); return g; }

/** The data with `n` Reed-Solomon check bytes behind it. */
export function protect(data: Uint8Array, n: number): Uint8Array {
  const g = maker(n), out = new Uint8Array(data.length + n), rest = new Uint8Array(data.length + n);
  out.set(data); rest.set(data);
  for (let i = 0; i < data.length; i++) { const c = rest[i]; if (c) for (let j = 1; j <= n; j++) rest[i + j] ^= mul(g[j], c); }
  out.set(rest.subarray(data.length), data.length);
  return out;
}
/** Repairs `word` in place given the places known to be doubtful. How many bytes it changed, or -1 when it cannot. */
export function repair(word: Uint8Array, n: number, lost: number[] = []): number {
  const size = word.length, syn = Array.from({ length: n }, (_, i) => word.reduce((s, b) => mul(s, EXP[i]) ^ b, 0));
  if (syn.every((s) => !s)) return 0;
  const where = (i: number) => EXP[(size - 1 - i) % 255];
  // Berlekamp and Massey, started from the doubtful places. Lowest power first.
  let loc = [1];
  for (const i of lost) { const x = where(i), next = [...loc, 0]; loc.forEach((c, j) => { next[j + 1] ^= mul(c, x); }); loc = next; }
  let old = loc, len = lost.length, gap = 1, was = 1;
  for (let r = lost.length; r < n; r++) {
    let d = 0;
    for (let j = 0; j < loc.length && j <= r; j++) d ^= mul(loc[j], syn[r - j]);
    if (!d) { gap++; continue; }
    const next = [...loc, ...Array(Math.max(0, old.length + gap - loc.length)).fill(0)], k = mul(d, inv(was));
    old.forEach((c, j) => { next[j + gap] ^= mul(c, k); });
    if (2 * len <= r + lost.length) { len = r + 1 + lost.length - len; old = loc; was = d; gap = 1; } else gap++;
    loc = next;
  }
  while (loc.length && !loc.at(-1)) loc.pop();
  const count = loc.length - 1;
  if (count < 1 || 2 * (count - lost.length) + lost.length > n) return -1;
  const at = (p: number[], x: number) => { let s = 0; for (let i = p.length - 1; i >= 0; i--) s = mul(s, x) ^ p[i]; return s; };
  const omega = Array.from({ length: n }, (_, i) => { let s = 0; for (let j = 0; j <= i && j < loc.length; j++) s ^= mul(loc[j], syn[i - j]); return s; });
  const slope = loc.map((c, i) => (i % 2 ? c : 0)).slice(1), fixed: [number, number][] = [];
  for (let i = 0; i < size; i++) {
    const x = where(i), back = inv(x);
    if (at(loc, back)) continue;
    const under = at(slope, back);
    if (!under) return -1;
    fixed.push([i, mul(x, mul(at(omega, back), inv(under)))]);
  }
  if (fixed.length !== count) return -1;
  for (const [i, e] of fixed) word[i] ^= e;
  return fixed.filter(([, e]) => e).length;
}
function crc16(b: Uint8Array): number { let c = 0xffff; for (const v of b) { c ^= v << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c; }

// ---- the message ------------------------------------------------------------------------------------------------

/** First byte of a message: what it is and which version. */
const MAGIC = 0xc1;
const HEAD = 4, HEAD_CHECK = 8, HEAD_ALL = HEAD + HEAD_CHECK;
/** The most bytes of the logo in a block, and check bytes behind them: up to six wrong bytes in a block are put right, more when the ear knows which ones it doubts. */
export const BLOCK = 24, CHECK = 12;
/** Keeps a run of equal bytes from being one note held on. */
const mix = (i: number) => (Math.imul(i + 11, 0x9e3779b1) >>> 13) & 255;
/** Blocks of nearly the same size. */
const blocksOf = (n: number) => { const k = Math.ceil(n / BLOCK), at = (i: number) => Math.round((i * n) / k); return Array.from({ length: k }, (_, i) => ({ from: at(i), size: at(i + 1) - at(i) })); };

/** Every byte that is played, in order: the head, then the blocks. */
export function frame(bytes: Uint8Array): Uint8Array {
  if (!bytes.length || bytes.length > BYTES_MAX) throw new Error("chirp: too long");
  const crc = crc16(bytes), parts = [protect(Uint8Array.of(MAGIC, bytes.length, crc >> 8, crc & 255), HEAD_CHECK), ...blocksOf(bytes.length).map((b) => protect(bytes.subarray(b.from, b.from + b.size), CHECK))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) { p.forEach((v, i) => { out[at + i] = v ^ mix(i); }); at += p.length; }
  return out;
}

// ---- the sound --------------------------------------------------------------------------------------------------

/** Four registers of four notes, C major pentatonic from A5 up to A8: where the speaker of a phone is loud and its microphone hears well. */
const MIDI = [81, 84, 86, 88, 91, 93, 96, 98, 100, 103, 105, 108, 110, 112, 115, 117];
export const NOTES = MIDI.map((m) => 440 * 2 ** ((m - 69) / 12));
export const VOICES = 4;
/** Seconds: one byte, the step from one register to the next inside it, and the sweep in front. */
export const SYM = 0.05, STEP = SYM / 4, SWEEP = 0.2;
const LOW_HZ = NOTES[0], HIGH_HZ = NOTES[15];
/** The sweep's turns so far, `t` seconds in. */
const swept = (t: number) => { const k = Math.log(HIGH_HZ / LOW_HZ) / SWEEP; return (LOW_HZ * (Math.exp(k * t) - 1)) / k; };
export const secondsOf = (played: number) => SWEEP + played * SYM + 3 * STEP;
export type Tone = "clear" | "gentle";

/** The notes of a message: for each byte four of them, low to high. `n` is the note's place in NOTES. */
export const notesOf = (played: Uint8Array) => [...played].flatMap((b, i) => Array.from({ length: VOICES }, (_, v) => ({ byte: i, voice: v, n: v * 4 + ((b >> (6 - v * 2)) & 3), at: SWEEP + i * SYM + v * STEP })));

/** The message as sound, one channel, between -1 and 1. */
export function sing(bytes: Uint8Array, rate: number, tone: Tone = "clear"): Float32Array<ArrayBuffer> {
  const played = frame(bytes), out = new Float32Array(Math.ceil(secondsOf(played.length) * rate) + 1), soft = tone === "gentle", loud = soft ? 0.09 : 0.23;
  for (let i = 0; i < SWEEP * rate; i++) { const t = i / rate, edge = Math.min(1, t / 0.008, (SWEEP - t) / 0.008); out[i] = Math.sin(2 * Math.PI * swept(t)) * Math.sin((Math.PI / 2) * Math.max(0, edge)) ** 2 * loud * (soft ? 2 : 2.6); }
  const rise = soft ? 0.012 : 0.004, fade = 0.012, fall = soft ? 0.05 : 0.035;
  for (const { n, at } of notesOf(played)) {
    const from = Math.ceil(at * rate), w = 2 * Math.PI * NOTES[n];
    for (let i = from; i < (at + SYM) * rate && i < out.length; i++) { const t = i / rate - at; out[i] += Math.sin(w * t) * Math.sin((Math.PI / 2) * Math.min(1, t / rise)) * Math.sin((Math.PI / 2) * Math.min(1, (SYM - t) / fade)) * Math.exp(-t / fall) * loud; }
  }
  return out;
}

// ---- the ear ----------------------------------------------------------------------------------------------------

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, cos = new Float64Array(half), sin = new Float64Array(half);
    for (let k = 0; k < half; k++) { cos[k] = Math.cos((-2 * Math.PI * k) / len); sin[k] = Math.sin((-2 * Math.PI * k) / len); }
    for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) { const a = i + k, b = a + half, x = re[b] * cos[k] - im[b] * sin[k], y = re[b] * sin[k] + im[b] * cos[k]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; }
  }
}

/** What the ear makes of it so far. `solid` bytes are checked, up to `heard` they are only what it sounded like. */
export type Heard = { state: "listening" | "receiving" | "done" | "missed"; total: number; heard: number; solid: number; part: Part | null; fixed: number };
type Take = { at: number; head: { n: number; crc: number } | null; read: number; energy: Float64Array[]; blocks: (Uint8Array | null)[]; from: number[]; guess: Uint8Array; fixed: number };

/** How clearly a sweep has to stand out: the share of the sound in the sweep's place that is the sweep. */
const SURE = 0.13;

/** Give it sound as it comes, in pieces of any size, at 16000 samples a second or more. */
export class Ear {
  now: Heard = { state: "listening", total: 0, heard: 0, solid: 0, part: null, fixed: 0 };
  readonly rate: number;
  private buf: Float32Array<ArrayBuffer>; private size = 0; private dropped = 0; private looked = 0;
  private win: { re: Float32Array; im: Float32Array }[]; private n: number; private sweepN: number; private sweepFft: { re: Float64Array; im: Float64Array }; private fftN: number;
  private takes: Take[] = [];
  /** Blocks of an earlier playing of the same message, and how its notes measured, so a repeat fills the holes. */
  private kept: { key: string; blocks: (Uint8Array | null)[]; soft: (Float64Array | null)[]; fixed: number } | null = null;

  constructor(rate: number) {
    if (!(rate >= 16000)) throw new Error("chirp: this microphone is too coarse");
    this.rate = rate; this.n = Math.round(SYM * rate); this.sweepN = Math.round(SWEEP * rate);
    this.buf = new Float32Array(Math.ceil(rate * 30));
    this.win = NOTES.map((hz) => { const re = new Float32Array(this.n), im = new Float32Array(this.n); for (let i = 0; i < this.n; i++) { const t = (i + 0.5) / this.n, w = Math.sin(Math.PI * t) ** 1.5 * Math.exp(-t * 0.8); re[i] = w * Math.cos((2 * Math.PI * hz * i) / rate); im[i] = w * Math.sin((2 * Math.PI * hz * i) / rate); } return { re, im }; });
    this.fftN = 2 ** Math.ceil(Math.log2(this.sweepN * 3));
    const re = new Float64Array(this.fftN), im = new Float64Array(this.fftN);
    for (let i = 0; i < this.sweepN; i++) { const a = 2 * Math.PI * swept(i / rate); re[i] = Math.cos(a); im[i] = Math.sin(a); }
    fft(re, im);
    this.sweepFft = { re, im };
  }

  push(x: ArrayLike<number>): Heard {
    if (x.length > this.buf.length / 3) { let h = this.now; for (let i = 0; i < x.length; i += this.n) { h = this.push(Array.prototype.slice.call(x, i, i + this.n)); if (h.state === "done") break; } return h; }
    if (this.size + x.length > this.buf.length) { const cut = Math.floor(this.buf.length / 3); this.buf.copyWithin(0, cut, this.size); this.size -= cut; this.dropped += cut; }
    this.buf.set(x, this.size); this.size += x.length;
    this.search();
    for (const t of this.takes) this.follow(t);
    this.takes = this.takes.filter((t) => t.read >= 0);
    return this.now;
  }

  /** How strong each of the sixteen notes is right now, 0 to 1 on a scale of loudness. */
  levels(): Float32Array {
    const out = new Float32Array(16), from = this.size - this.n;
    if (from >= 0) this.win.forEach(({ re, im }, k) => { let a = 0, b = 0; for (let i = 0; i < this.n; i++) { const s = this.buf[from + i]; a += s * re[i]; b += s * im[i]; } out[k] = Math.min(1, Math.max(0, 1 + Math.log10(Math.hypot(a, b) / this.n + 1e-9) / 4)); });
    return out;
  }

  /** Looks for the sweep in the sound that is new since the last look. */
  private search(): void {
    const N = this.fftN, S = this.sweepN, step = N - S, { rate } = this;
    while (this.size + this.dropped - this.looked >= N) {
      const at = this.looked - this.dropped;
      if (at < 0) { this.looked = this.dropped; continue; }
      const re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < N; i++) re[i] = this.buf[at + i];
      fft(re, im);
      // Only the sweep's own band counts, and each part of it the same: a hum or a loud bass has no say.
      const lo = Math.floor((LOW_HZ * 0.95 * N) / rate), hi = Math.min(N / 2 - 1, Math.ceil((HIGH_HZ * 1.03 * N) / rate)), mag = new Float64Array(hi + 1), WIDE = Math.round((160 * N) / rate);
      for (let i = lo; i <= hi; i++) mag[i] = re[i] * re[i] + im[i] * im[i];
      const run = new Float64Array(hi + 2);
      for (let i = lo; i <= hi; i++) run[i + 1] = run[i] + mag[i];
      const br = new Float64Array(N), bi = new Float64Array(N), cr = new Float64Array(N), ci = new Float64Array(N);
      for (let i = lo; i <= hi; i++) {
        const a = Math.max(lo, i - WIDE), b = Math.min(hi, i + WIDE), g = 1 / Math.sqrt((run[b + 1] - run[a]) / (b - a + 1) + 1e-12), x = re[i] * g, y = im[i] * g, p = this.sweepFft.re[i], q = this.sweepFft.im[i], len = Math.hypot(p, q) || 1;
        br[i] = x; bi[i] = y;
        // Matched against the sweep, flattened too. Conjugated, because the transform runs forward again to come back.
        cr[i] = (x * p + y * q) / len; ci[i] = -(y * p - x * q) / len;
      }
      for (let i = lo; i <= hi; i++) bi[i] = -bi[i];
      fft(cr, ci); fft(br, bi);
      const energy = new Float64Array(N + 1);
      for (let i = 0; i < N; i++) energy[i + 1] = energy[i] + br[i] * br[i] + bi[i] * bi[i];
      const bins = hi - lo + 1, clear = (i: number) => ((cr[i] * cr[i] + ci[i] * ci[i]) * N) / ((energy[i + S] - energy[i]) * bins + 1e-9);
      const near = Math.round(0.02 * rate);
      for (let i = 0; i < step; i++) {
        const v = clear(i);
        if (v < SURE * SURE) continue;
        let top = true;
        for (let j = Math.max(0, i - near); j <= Math.min(step - 1, i + near); j++) if (j !== i && clear(j) > v) { top = false; break; }
        if (!top) continue;
        const from = i + at + this.dropped;
        if (this.takes.some((t) => Math.abs(t.at - from) < near) || this.takes.length > 24) continue;
        this.takes.push({ at: from, head: null, read: 0, energy: [], blocks: [], from: [], guess: new Uint8Array(0), fixed: 0 });
      }
      this.looked += step - near;
    }
  }

  /** The strength of a byte's sixteen notes. */
  private measure(t: Take, byte: number): Float64Array | null {
    const out = new Float64Array(16);
    for (let v = 0; v < VOICES; v++) {
      const from = Math.round(t.at + (SWEEP + byte * SYM + v * STEP) * this.rate) - this.dropped;
      if (from < 0 || from + this.n > this.size) return null;
      for (let k = v * 4; k < v * 4 + 4; k++) { const { re, im } = this.win[k]; let a = 0, b = 0; for (let i = 0; i < this.n; i++) { const s = this.buf[from + i]; a += s * re[i]; b += s * im[i]; } out[k] = a * a + b * b; }
    }
    return out;
  }
  /** Each note against what that same note measures when it is not played, so a loud resonance or a hum does not win every time. The likelier, the larger. */
  private soft(t: Take, from: number, to: number): Float64Array {
    const seen = t.energy.slice(Math.max(0, to - 44)), quiet = new Float64Array(16), out = new Float64Array((to - from) * 16);
    for (let k = 0; k < 16; k++) { const s = seen.map((e) => e[k]).sort((a, b) => a - b), n = Math.max(1, Math.ceil(s.length * 0.55)); for (let i = 0; i < n; i++) quiet[k] += s[i] / n; }
    for (let v = 0; v < 4; v++) { let all = 0; for (const e of seen) for (let k = v * 4; k < v * 4 + 4; k++) all += e[k]; all /= seen.length * 4; for (let k = v * 4; k < v * 4 + 4; k++) quiet[k] += all * 0.04 + 1e-12; }
    // The room still rings with the notes before: how much of a note is left one byte later, when another one has taken over.
    const loudest = (e: Float64Array, v: number) => { let b = v * 4; for (let k = b + 1; k < v * 4 + 4; k++) if (e[k] > e[b]) b = k; return b; }, left: number[] = [];
    for (let i = 1; i < seen.length; i++) for (let v = 0; v < 4; v++) { const a = loudest(seen[i - 1], v); if (loudest(seen[i], v) !== a) left.push(seen[i][a] / (seen[i - 1][a] + 1e-15)); }
    left.sort((a, b) => a - b);
    const ring = left.length > 7 ? Math.min(0.5, left[Math.floor(left.length * 0.6)]) : 0.05, tail = new Float64Array(16);
    for (let i = Math.max(0, from - 6); i < to; i++) for (let k = 0; k < 16; k++) { const e = t.energy[i][k]; if (i >= from) out[(i - from) * 16 + k] = Math.sqrt(e / (quiet[k] + tail[k])); tail[k] = ring * Math.max(e, tail[k]); }
    return out;
  }
  private hard(soft: Float64Array): { bytes: Uint8Array; sure: Float64Array } {
    const n = soft.length / 16, bytes = new Uint8Array(n), sure = new Float64Array(n).fill(Infinity);
    for (let i = 0; i < n; i++) for (let v = 0; v < 4; v++) {
      let best = 0, top = -1, next = -1;
      for (let k = 0; k < 4; k++) { const s = soft[i * 16 + v * 4 + k]; if (s > top) { next = top; top = s; best = k; } else if (s > next) next = s; }
      bytes[i] |= best << (6 - v * 2); sure[i] = Math.min(sure[i], top - next);
    }
    for (let i = 0; i < n; i++) bytes[i] ^= mix(i);
    return { bytes, sure };
  }
  /** Repairs a block with ever more of its least sure bytes thrown out, and takes the answer that fits the sound best. */
  private solve(soft: Float64Array, check: number, spare: number): { word: Uint8Array; fixed: number } | null {
    const { bytes, sure } = this.hard(soft), order = [...sure.keys()].sort((a, b) => sure[a] - sure[b]);
    let best: { word: Uint8Array; fixed: number } | null = null, score = -1;
    for (let out = 0; out <= check - spare; out++) {
      const word = bytes.slice(), n = repair(word, check, order.slice(0, out));
      if (n < 0 || 2 * Math.max(0, n - out) + out > check - (out ? spare : 0)) continue;
      let s = 0;
      word.forEach((b, i) => { const p = b ^ mix(i); for (let v = 0; v < 4; v++) s += soft[i * 16 + v * 4 + ((p >> (6 - v * 2)) & 3)]; });
      if (s > score) { score = s; best = { word, fixed: n }; }
      if (!n) break;
    }
    return best;
  }

  private follow(t: Take): void {
    for (;;) { const e = this.measure(t, t.energy.length); if (!e) break; if (t.head && t.energy.length >= t.from.at(-1)!) break; t.energy.push(e); if (!t.head && t.energy.length >= HEAD_ALL) break; }
    if (!t.head) {
      if (t.energy.length < HEAD_ALL) return;
      const got = this.solve(this.soft(t, 0, HEAD_ALL), HEAD_CHECK, 3), w = got?.word;
      if (!w || w[0] !== MAGIC || !w[1] || w[1] > BYTES_MAX) { t.read = -1; return; }
      t.head = { n: w[1], crc: (w[2] << 8) | w[3] };
      const blocks = blocksOf(w[1]), key = `${w[1]}.${t.head.crc}`;
      if (this.kept?.key !== key) this.kept = { key, blocks: blocks.map(() => null), soft: blocks.map(() => null), fixed: 0 };
      t.blocks = this.kept.blocks; t.guess = new Uint8Array(w[1]);
      let at = HEAD_ALL;
      t.from = [at, ...blocks.map((b) => (at += b.size + CHECK))];
      this.now = { state: "receiving", total: w[1], heard: 0, solid: 0, part: null, fixed: 0 };
      return this.follow(t);
    }
    const kept = this.kept!, blocks = blocksOf(t.head.n), had = t.energy.length;
    if (had === t.read) return;
    let heard = 0;
    blocks.forEach((b, i) => {
      const from = t.from[i], to = t.from[i + 1];
      if (had < to) { const n = Math.min(b.size, had - from); if (n > 0) { t.guess.set(this.hard(this.soft(t, from, from + n)).bytes, b.from); heard = b.from + n; } return; }
      heard = b.from + b.size;
      if (t.blocks[i] || t.read >= to) return;
      const soft = this.soft(t, from, to), before = kept.soft[i];
      // Heard once before, but not well enough: both hearings together say more than either.
      if (before) soft.forEach((v, k) => { soft[k] = v + before[k]; });
      const got = this.solve(soft, CHECK, 2);
      if (got) { t.blocks[i] = got.word.slice(0, b.size); kept.fixed += got.fixed; } else kept.soft[i] = soft;
    });
    t.read = had;
    let solid = 0;
    blocks.forEach((b, i) => { const d = t.blocks[i]; if (d) { t.guess.set(d, b.from); if (solid === b.from) solid += b.size; } });
    heard = Math.max(heard, solid);
    const over = had >= t.from.at(-1)!;
    if (solid === t.head.n) {
      const whole = crc16(t.guess) === t.head.crc ? decodeLogo(t.guess) : null;
      this.now = { state: whole ? "done" : "missed", total: t.head.n, heard, solid: whole ? solid : 0, part: whole, fixed: kept.fixed };
      if (!whole) this.kept = null;
      t.read = -1;
      return;
    }
    this.now = { state: over ? "missed" : "receiving", total: t.head.n, heard, solid, part: readPart(t.guess.subarray(0, Math.max(solid, heard))), fixed: kept.fixed };
    if (over) t.read = -1;
  }
}

/** One channel as a 16 bit WAV file. */
export function wav(x: Float32Array, rate: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(44 + x.length * 2), v = new DataView(out.buffer), text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i); };
  text(0, "RIFF"); v.setUint32(4, 36 + x.length * 2, true); text(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, "data"); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), true);
  return out;
}
