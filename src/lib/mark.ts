/**
 * /mark: a short text hidden in a picture's brightness, read back later from any copy of it, without the original.
 *
 * The mark is one square tile of smooth noise, repeated over the whole picture. The tile is written as a ring of middle
 * frequencies: a few of them are the same in every mark (they tell the reader where the tile starts), the rest carry the
 * text, its checksum and an error-correcting code, each bit many times over. The tile's size is a fixed share of the
 * picture's long side, so shrinking the whole picture changes nothing; after a crop the reader tries other sizes.
 * Busy parts of the picture carry more of it, flat ones at most one step of 255. Pure, no browser.
 */

/** RGBA pixels, as a canvas gives them. */
export type Pixels = { data: Uint8ClampedArray | Uint8Array; width: number; height: number };

// ---- The text -------------------------------------------------------------------------------------------------------

/** What a mark can hold: small letters, digits and three signs. An X handle is at most 15 of them. */
const CHARS = "\0abcdefghijklmnopqrstuvwxyz0123456789_.-";
export const MARK_MAX = 15;

/** What the visitor typed, as the mark can hold it: no @ in front, small letters, nothing else. */
export const cleanMark = (s: string) => [...s.trim().replace(/^@+/, "").toLowerCase()].filter((c) => c !== "\0" && CHARS.includes(c)).slice(0, MARK_MAX).join("");

const TEXT_BITS = 80, CRC_BITS = 24, TAIL = 6, BITS = TEXT_BITS + CRC_BITS;

/** CRC-24 (OpenPGP's polynomial) over bits. */
function crc24(bits: ArrayLike<number>, n: number): number {
  let c = 0xb704ce;
  for (let i = 0; i < n; i++) { const top = ((c >> 23) & 1) ^ bits[i]; c = (c << 1) & 0xffffff; if (top) c ^= 0x864cfb; }
  return c;
}

/** Three characters fit 16 bits (40³ < 2¹⁶), so 15 of them take 80, and the checksum 24 more. */
export function toBits(text: string): Uint8Array {
  const out = new Uint8Array(BITS), v = Array.from({ length: MARK_MAX }, (_, i) => Math.max(0, CHARS.indexOf(text[i] ?? "\0")));
  for (let g = 0; g < 5; g++) { const n = v[g * 3] * 1600 + v[g * 3 + 1] * 40 + v[g * 3 + 2]; for (let b = 0; b < 16; b++) out[g * 16 + b] = (n >> (15 - b)) & 1; }
  const crc = crc24(out, TEXT_BITS);
  for (let b = 0; b < CRC_BITS; b++) out[TEXT_BITS + b] = (crc >> (CRC_BITS - 1 - b)) & 1;
  return out;
}

/** The text back, or null when the checksum is wrong or the bits are not a text this page writes. */
export function fromBits(bits: ArrayLike<number>): string | null {
  let crc = 0;
  for (let b = 0; b < CRC_BITS; b++) crc = (crc << 1) | bits[TEXT_BITS + b];
  if (crc !== crc24(bits, TEXT_BITS)) return null;
  let s = "";
  for (let g = 0; g < 5; g++) {
    let n = 0;
    for (let b = 0; b < 16; b++) n = (n << 1) | bits[g * 16 + b];
    if (n >= 64000) return null;
    s += CHARS[Math.floor(n / 1600)] + CHARS[Math.floor(n / 40) % 40] + CHARS[n % 40];
  }
  const text = s.replace(/\0+$/, "");
  return text && !text.includes("\0") ? text : null;
}

// ---- The error-correcting code: rate 1/3, 64 states, read with soft values ------------------------------------------

const GEN = [0o133, 0o171, 0o165], CODED = (BITS + TAIL) * 3;
const parity = (n: number) => { let p = 0; for (; n; n >>= 1) p ^= n & 1; return p; };
/** For state·2 + bit: the three coded bits as ±1. */
const OUT = Array.from({ length: 128 }, (_, r) => GEN.map((g) => (parity(r & g) ? -1 : 1)));

/** Coded bits as ±1. */
export function encodeBits(bits: Uint8Array): Int8Array {
  const out = new Int8Array(CODED);
  let s = 0;
  for (let i = 0; i < BITS + TAIL; i++) { const r = (s << 1) | (i < BITS ? bits[i] : 0); out.set(OUT[r], i * 3); s = r & 63; }
  return out;
}

/** The likeliest message for soft coded values (positive leans to a 0 bit), by the Viterbi algorithm. */
export function decodeBits(soft: ArrayLike<number>): Uint8Array {
  const steps = BITS + TAIL, from = new Uint8Array(steps * 64);
  let score = new Float64Array(64).fill(-Infinity);
  score[0] = 0;
  for (let i = 0; i < steps; i++) {
    const next = new Float64Array(64).fill(-Infinity), a = soft[i * 3], b = soft[i * 3 + 1], c = soft[i * 3 + 2];
    for (let s = 0; s < 64; s++) {
      if (score[s] === -Infinity) continue;
      for (let bit = 0; bit < (i < BITS ? 2 : 1); bit++) {
        const r = (s << 1) | bit, o = OUT[r], v = score[s] + a * o[0] + b * o[1] + c * o[2], t = r & 63;
        if (v > next[t]) { next[t] = v; from[i * 64 + t] = s; }
      }
    }
    score = next;
  }
  const out = new Uint8Array(BITS);
  for (let i = steps - 1, s = 0; i >= 0; i--) { if (i < BITS) out[i] = s & 1; s = from[i * 64 + s]; }
  return out;
}

// ---- The tile -------------------------------------------------------------------------------------------------------

/** The long side of a picture counts as this many units, and the tile repeats every TILE of them. */
const LONG = 1024, TILE = 128;
/** The ring of frequencies used, in waves per tile: 6 to 21 units per wave. */
const LOW = 6, HIGH = 20;

/** In-place FFT of a complex signal whose length is a power of 2; `inv` leaves out the 1/n. */
function fft(re: Float64Array, im: Float64Array, inv: boolean) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inv ? 2 : -2) * Math.PI) / len, half = len >> 1;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(ang * k), s = Math.sin(ang * k);
      for (let i = k; i < n; i += len) {
        const x = re[i + half] * c - im[i + half] * s, y = re[i + half] * s + im[i + half] * c;
        re[i + half] = re[i] - x; im[i + half] = im[i] - y; re[i] += x; im[i] += y;
      }
    }
  }
}
function fft2(re: Float64Array, im: Float64Array, n: number, inv = false) {
  const a = new Float64Array(n), b = new Float64Array(n);
  for (let y = 0; y < n; y++) fft(re.subarray(y * n, y * n + n), im.subarray(y * n, y * n + n), inv);
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) { a[y] = re[y * n + x]; b[y] = im[y * n + x]; }
    fft(a, b, inv);
    for (let y = 0; y < n; y++) { re[y * n + x] = a[y]; im[y * n + x] = b[y]; }
  }
}

/** A small seeded generator: the same numbers everywhere, forever, or old marks could not be read. */
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

type Bin = { u: number; v: number };
/** Which frequencies hold the sync pattern and which the text: half the ring, since a real tile mirrors the other half. */
const PLAN = (() => {
  const rnd = rng(0x4c756d65), bins: Bin[] = [];
  for (let v = 0; v <= HIGH; v++) for (let u = -HIGH; u <= HIGH; u++) {
    const r = Math.hypot(u, v);
    if (r >= LOW && r <= HIGH && (v > 0 || u > 0)) bins.push({ u, v });
  }
  for (let i = bins.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [bins[i], bins[j]] = [bins[j], bins[i]]; }
  const nSync = Math.round(bins.length * 0.3);
  const sync = bins.slice(0, nSync).map((b) => ({ ...b, re: rnd() < 0.5 ? -1 : 1, im: rnd() < 0.5 ? -1 : 1 }));
  // Two values per bin (real and imaginary); the coded bits go round them in a shuffled order, each with its own sign flip.
  const order = Array.from({ length: CODED }, (_, i) => i);
  for (let i = CODED - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  let k = 0;
  const chip = () => ({ bit: order[k++ % CODED], sign: rnd() < 0.5 ? -1 : 1 });
  const data = bins.slice(nSync).map((b) => ({ ...b, re: chip(), im: chip() }));
  return { bins, sync, data };
})();

const FINE = 4; // the tile is drawn four times finer than the units, so it can be sampled between them
/** The tile for a text, FINE·TILE square, with a mean square of 1. */
export function markTile(text: string): Float32Array {
  const n = TILE * FINE, coded = encodeBits(toBits(text)), re = new Float64Array(n * n), im = new Float64Array(n * n);
  const put = (b: Bin, x: number, y: number) => {
    const at = (u: number, v: number) => ((v + n) % n) * n + ((u + n) % n);
    re[at(b.u, b.v)] = x; im[at(b.u, b.v)] = y; re[at(-b.u, -b.v)] = x; im[at(-b.u, -b.v)] = -y;
  };
  for (const b of PLAN.sync) put(b, b.re, b.im);
  for (const b of PLAN.data) put(b, coded[b.re.bit] * b.re.sign, coded[b.im.bit] * b.im.sign);
  fft2(re, im, n, true);
  const k = 1 / Math.sqrt(PLAN.bins.length * 4), out = new Float32Array(n * n); // each bin and its mirror carry |±1±i|² = 2
  for (let i = 0; i < out.length; i++) out[i] = re[i] * k;
  return out;
}

// ---- Looking at a picture -------------------------------------------------------------------------------------------

const luma = (p: Pixels) => {
  const out = new Float32Array(p.width * p.height), d = p.data;
  for (let i = 0, k = 0; i < out.length; i++, k += 4) {
    const a = d[k + 3] / 255; // see-through parts read as on black, as a JPEG of them would
    out[i] = (0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2]) * a;
  }
  return out;
};

/** The mean over a (2r + 1) square around each pixel, cut off at the edges. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    let sum = 0, n = 0;
    const row = y * w;
    for (let x = 0; x < Math.min(r, w); x++) { sum += src[row + x]; n++; }
    for (let x = 0; x < w; x++) {
      if (x + r < w) { sum += src[row + x + r]; n++; }
      if (x - r - 1 >= 0) { sum -= src[row + x - r - 1]; n--; }
      tmp[row + x] = sum / n;
    }
  }
  const sum = new Float64Array(w);
  let n = 0;
  for (let y = 0; y < Math.min(r, h); y++) { n++; for (let x = 0; x < w; x++) sum[x] += tmp[y * w + x]; }
  for (let y = 0; y < h; y++) {
    if (y + r < h) { n++; for (let x = 0; x < w; x++) sum[x] += tmp[(y + r) * w + x]; }
    if (y - r - 1 >= 0) { n--; for (let x = 0; x < w; x++) sum[x] -= tmp[(y - r - 1) * w + x]; }
    for (let x = 0; x < w; x++) out[y * w + x] = sum[x] / n;
  }
  return out;
}

/** Fine detail (the picture less a blur of it) and how strong it is around each pixel. */
function detail(y: Float32Array, w: number, h: number, unit: number) {
  const soft = blur(blur(y, w, h, Math.max(1, Math.round(unit * 3))), w, h, Math.max(1, Math.round(unit * 3)));
  const d = new Float32Array(y.length), sq = new Float32Array(y.length);
  for (let i = 0; i < d.length; i++) { d[i] = y[i] - soft[i]; sq[i] = d[i] * d[i]; }
  return { d, sq };
}

/** The picture `scale` times as big (scale ≤ 1), each new pixel the mean of the area it covers. */
function shrink(y: Float32Array, w: number, h: number, W: number, H: number): Float32Array {
  const across = new Float32Array(W * h), out = new Float32Array(W * H);
  const run = (n: number, N: number, put: (i: number, j: number, k: number) => void) => {
    const f = n / N;
    for (let i = 0; i < N; i++) { const a = i * f, b = a + f; for (let j = Math.floor(a); j < Math.min(n, Math.ceil(b - 1e-9)); j++) put(i, j, (Math.min(b, j + 1) - Math.max(a, j)) / f); }
  };
  run(w, W, (i, j, k) => { for (let r = 0; r < h; r++) across[r * W + i] += y[r * w + j] * k; });
  run(h, H, (i, j, k) => { for (let c = 0; c < W; c++) out[i * W + c] += across[j * W + c] * k; });
  return out;
}

// ---- Writing --------------------------------------------------------------------------------------------------------

/** How loud the tile is in flat parts, in steps of 255 before rounding: no pixel there moves more than one step, and a
 *  louder tile moves more of them. */
export const LOUD = [0.5, 0.7, 0.9] as const;
/** In busy parts: a share of how busy a spot is, up to MOST (the tile's mean; its peaks reach about four times that). */
const SHARE = 0.6, MOST = 2.5;

export type Marked = { data: Uint8ClampedArray<ArrayBuffer>; psnr: number; /** The largest step any pixel moved. */ most: number; /** The share of the picture busy enough to carry more than one step. */ busy: number };

/** Writes `text` into the picture. The original is left as it is. */
export function embedMark(p: Pixels, text: string, loud: number = LOUD[0]): Marked {
  const { width: w, height: h } = p, unit = Math.max(w, h) / LONG, tile = markTile(text), N = TILE * FINE;
  // How busy each spot is: the geometric mean of the fine detail over a small square, so a few sharp edges on a flat
  // ground (a letter, a line) hardly count, then the least of nine squares around it, so the ground beside them does not.
  const y = luma(p), soft = blur(y, w, h, Math.max(1, Math.round(unit))), log = new Float32Array(y.length);
  for (let i = 0; i < log.length; i++) log[i] = Math.log(Math.abs(y[i] - soft[i]) + 0.5);
  const r = Math.max(1, Math.round(unit * 4)), local = blur(log, w, h, r), q = new Float32Array(y.length), step = r * 2;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let m = Infinity;
    for (let b = -1; b <= 1; b++) { const jj = j + b * step; if (jj < 0 || jj >= h) continue; for (let a = -1; a <= 1; a++) { const ii = i + a * step; if (ii < 0 || ii >= w) continue; const v = local[jj * w + ii]; if (v < m) m = v; } }
    q[j * w + i] = Math.exp(m) - 0.5;
  }
  const amp = blur(q, w, h, r);
  const out = new Uint8ClampedArray(p.data.length), src = p.data;
  let err = 0, most = 0, busy = 0;
  for (let j = 0; j < h; j++) {
    const ty = Math.floor(((j + 0.5) / unit) * FINE) % N;
    for (let i = 0; i < w; i++) {
      const k = (j * w + i) * 4, tx = Math.floor(((i + 0.5) / unit) * FINE) % N, t = tile[ty * N + tx];
      const a = Math.min(MOST, amp[j * w + i] * SHARE), more = a > 1;
      const v = more ? t * a : Math.max(-1, Math.min(1, t * loud));
      if (more) busy++;
      const d = Math.round(v);
      for (let c = 0; c < 3; c++) { out[k + c] = src[k + c] + d; const e = out[k + c] - src[k + c]; err += e * e; if (Math.abs(e) > most) most = Math.abs(e); }
      out[k + 3] = src[k + 3];
    }
  }
  const mse = err / (w * h * 3);
  return { data: out, psnr: mse ? 10 * Math.log10((255 * 255) / mse) : Infinity, most, busy: busy / (w * h) };
}

/** What a site may do to a picture: shrink it to `size` of its width, then save it again at `quality`, `times` times. */
export type Trial = { name: string; size: number; type: "jpeg" | "webp"; quality: number; times?: number };
/** The trials a new mark is put through on the visitor's own picture, hardest last. */
export const TRIALS: Trial[] = [
  { name: "JPEG at 80", size: 1, type: "jpeg", quality: 80 },
  { name: "WebP at 80", size: 1, type: "webp", quality: 80 },
  { name: "75% size, then JPEG at 75", size: 0.75, type: "jpeg", quality: 75 },
  { name: "Saved twice as JPEG at 75", size: 1, type: "jpeg", quality: 75, times: 2 },
  { name: "JPEG at 60", size: 1, type: "jpeg", quality: 60 },
  { name: "Half size, then JPEG at 75", size: 0.5, type: "jpeg", quality: 75 },
];

/** Marks the picture as quietly as it can: the first loudness whose mark lives through every trial, or else the loudest. */
export async function markQuietly(p: Pixels, text: string, send: (p: Pixels, t: Trial) => Promise<Pixels | null>): Promise<Marked & { kept: { name: string; ok: boolean }[] }> {
  let best: (Marked & { kept: { name: string; ok: boolean }[] }) | null = null;
  for (const loud of LOUD) {
    const m = embedMark(p, text, loud), kept: { name: string; ok: boolean }[] = [];
    for (const t of TRIALS) { const back = await send({ data: m.data, width: p.width, height: p.height }, t); if (back) kept.push({ name: t.name, ok: readMark(back, false)?.text === text }); }
    best = { ...m, kept };
    if (kept.length && kept.every((k) => k.ok)) break; // with no way to test, the loudest
  }
  return best!;
}

// ---- Reading --------------------------------------------------------------------------------------------------------

export type Reading = { text: string; /** How far the sync pattern stood out from chance. */ sync: number; /** The long side the picture had before it was cut, over what it has now; 1 when nothing was cut off. */ cut: number };

type Prepared = { r: Float32Array; w: number; h: number };
/** The picture as the reader wants it: at most LONG on its long side, only fine detail, every part equally loud. */
function prepare(p: Pixels): Prepared {
  let y: Float32Array = luma(p), w = p.width, h = p.height;
  const long = Math.max(w, h);
  if (long > LONG) { const W = Math.max(1, Math.round((w * LONG) / long)), H = Math.max(1, Math.round((h * LONG) / long)); y = shrink(y, w, h, W, H); w = W; h = H; }
  const unit = Math.max(w, h) / LONG, { d, sq } = detail(y, w, h, Math.max(0.5, unit)), local = blur(sq, w, h, Math.max(2, Math.round(unit * 6)));
  for (let i = 0; i < d.length; i++) d[i] = Math.max(-2.5, Math.min(2.5, d[i] / Math.sqrt(local[i] + 0.15)));
  return { r: d, w, h };
}

/** All tiles laid on top of each other, for a picture whose pixels are 1 / k units, as a spectrum. */
function fold(p: Prepared, k: number) {
  const re = new Float64Array(TILE * TILE), im = new Float64Array(TILE * TILE), cols = new Int32Array(p.w);
  for (let i = 0; i < p.w; i++) cols[i] = Math.floor((i + 0.5) * k) % TILE;
  for (let j = 0; j < p.h; j++) { const row = (Math.floor((j + 0.5) * k) % TILE) * TILE, at = j * p.w; for (let i = 0; i < p.w; i++) re[row + cols[i]] += p.r[at + i]; }
  fft2(re, im, TILE);
  // Each ring of frequencies is made equally loud, and no single one may shout: a grid in the picture would.
  const ring = new Float64Array(HIGH + 2), n = new Float64Array(HIGH + 2), at = (b: Bin) => ((b.v + TILE) % TILE) * TILE + ((b.u + TILE) % TILE);
  for (const b of PLAN.bins) { const q = Math.round(Math.hypot(b.u, b.v)), i = at(b); ring[q] += Math.hypot(re[i], im[i]); n[q]++; }
  return (b: Bin): [number, number] => {
    const q = Math.round(Math.hypot(b.u, b.v)), i = at(b), m = ring[q] / n[q] || 1, a = Math.hypot(re[i], im[i]) / m, c = a > 2 ? 2 / a : 1;
    return [(re[i] / m) * c, (im[i] / m) * c];
  };
}
type Spectrum = ReturnType<typeof fold>;

const SHIFTS = 256; // where the tile starts is looked for in half units
/** Where the tile starts, by lining the sync pattern up: the best few places and how far each stands out. */
function align(f: Spectrum): { x: number; y: number; z: number }[] {
  const re = new Float64Array(SHIFTS * SHIFTS), im = new Float64Array(SHIFTS * SHIFTS);
  let power = 0;
  for (const b of PLAN.sync) {
    const [x, y] = f(b), i = ((b.v + SHIFTS) % SHIFTS) * SHIFTS + ((b.u + SHIFTS) % SHIFTS);
    re[i] = x * b.re + y * b.im; im[i] = y * b.re - x * b.im; // times the pattern's conjugate
    power += re[i] * re[i] + im[i] * im[i];
  }
  fft2(re, im, SHIFTS, true);
  const sd = Math.sqrt(power / 2) || 1, best: { x: number; y: number; z: number }[] = [];
  for (let k = 0; k < 2; k++) {
    let top = -Infinity, at = 0;
    for (let i = 0; i < re.length; i++) {
      if (re[i] <= top) continue;
      const x = i % SHIFTS, y = Math.floor(i / SHIFTS);
      if (best.some((b) => near(b.x, x) && near(b.y, y))) continue;
      top = re[i]; at = i;
    }
    best.push({ x: at % SHIFTS, y: Math.floor(at / SHIFTS), z: top / sd });
  }
  return best;
}
const near = (a: number, b: number) => { const d = Math.abs(a - b); return Math.min(d, SHIFTS - d) < 6; };

/** The text at one place, or null. */
function decodeAt(f: Spectrum, x: number, y: number): string | null {
  const at = (b: Bin): [number, number] => { const [re, im] = f(b), a = (2 * Math.PI * (b.u * x + b.v * y)) / SHIFTS, c = Math.cos(a), s = Math.sin(a); return [re * c - im * s, re * s + im * c]; };
  // How well the sync pattern came through at each frequency says how far to trust the text there: JPEG takes the fine ones first.
  const agree = new Float64Array(HIGH + 4), n = new Float64Array(HIGH + 4).fill(1e-9), ringOf = (b: Bin) => Math.round(Math.hypot(b.u, b.v));
  for (const b of PLAN.sync) { const [re, im] = at(b); for (let d = -2; d <= 2; d++) { const q = ringOf(b) + d; if (q >= 0) { agree[q] += (re * b.re + im * b.im) / 2; n[q]++; } } }
  const soft = new Float64Array(CODED);
  for (const b of PLAN.data) {
    const [re, im] = at(b), q = ringOf(b), g = Math.max(0.03, agree[q] / n[q]);
    soft[b.re.bit] += re * b.re.sign * g; soft[b.im.bit] += im * b.im.sign * g;
  }
  return fromBits(decodeBits(soft));
}

/** Below this the sync pattern is not told apart from chance, and nothing is read. */
export const SYNC_MIN = 4.3;
/** How much may have been cut off the long side: down to this share of it is searched. */
export const CROP_MIN = 0.6;

/** The mark in a picture, or null when there is none to read. First as a whole picture, then, unless `cuts` is off, as a piece of a bigger one. */
export function readMark(p: Pixels, cuts = true): Reading | null {
  if (Math.min(p.width, p.height) < 32) return null;
  const pre = prepare(p), whole = LONG / Math.max(pre.w, pre.h);
  const attempt = (cut: number) => {
    const f = fold(pre, whole * cut), spots = align(f);
    if (spots[0].z < SYNC_MIN) return { z: spots[0].z, text: null };
    for (const s of spots) { const text = s.z >= SYNC_MIN ? decodeAt(f, s.x, s.y) : null; if (text) return { z: s.z, text }; }
    return { z: spots[0].z, text: null };
  };
  const first = attempt(1);
  if (first.text) return { text: first.text, sync: first.z, cut: 1 };
  if (!cuts) return null;
  const tries: { cut: number; z: number }[] = [];
  for (let c = 1 / 1.004; c >= CROP_MIN; c /= 1.004) {
    const t = attempt(c);
    if (t.text) return { text: t.text, sync: t.z, cut: 1 / c };
    tries.push({ cut: c, z: t.z });
  }
  // A closer look around the sizes that lined up best.
  tries.sort((a, b) => b.z - a.z);
  for (const t of tries.slice(0, 4)) for (const d of [-0.0015, 0.0015]) {
    const a = attempt(t.cut * (1 + d));
    if (a.text) return { text: a.text, sync: a.z, cut: 1 / (t.cut * (1 + d)) };
  }
  return null;
}

/** The smallest long side worth marking: under this WebP and JPEG lose the mark too often. */
export const LONG_MIN = 600;

/** What scripts/mark-robustness.ts counted on 24 pictures from this repo and 26 photos and drawings, 768 to 2048 pixels long, as the page shows it. */
export const TESTED: { of: number; rows: [string, number][]; unmarked: number; falseFinds: number } = {
  of: 50,
  rows: [
    ["JPEG at 90, 80, 70 and 60", 50], ["Saved twice as JPEG, 85 then 75", 50], ["WebP at 80", 48], ["WebP at 60", 32], ["Shrunk to 75%", 50], ["Shrunk to 50%", 50],
    ["Shrunk to 75%, then JPEG at 75", 50], ["Shrunk to 50%, then JPEG at 75", 48], ["Shrunk to 35%, then JPEG at 75", 36],
    ["Cropped to 90%, then JPEG at 85", 50], ["Cropped to 75%, then JPEG at 85", 50], ["Cropped to 90%, shrunk to 75%, JPEG at 75", 50], ["Cropped to 50%, then JPEG at 85", 0],
  ],
  unmarked: 200, falseFinds: 0,
};
