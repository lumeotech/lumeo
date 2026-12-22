/**
 * A small QR code encoder (ISO/IEC 18004): byte mode, one error-correction level, versions 1 to 40. It began with one
 * job, the proof QR on visuals made from a transaction, which points to lumeo.technology/p/<tx> (93 characters,
 * version 6 at level M, 41 × 41 modules); /ar's phone code carries a whole kit and needs the larger versions. Pure and
 * deterministic, so the server, the browser and the tests draw the very same code. Follows the reference construction
 * (function patterns, Reed-Solomon over GF(256), zigzag placement, the mask with the lowest penalty).
 */

export type Ecc = "L" | "M" | "Q" | "H";
export type QrMatrix = { version: number; size: number; ecc: Ecc; mask: number; /** dark[y * size + x] */ dark: boolean[] };

const ECC_BITS: Record<Ecc, number> = { L: 1, M: 0, Q: 3, H: 2 };
// Per version 1..40: error-correction codewords per block, and the number of blocks.
const ECC_PER_BLOCK: Record<Ecc, number[]> = {
  L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};
const BLOCKS: Record<Ecc, number[]> = {
  L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};
export const MAX_VERSION = 40;

/** Modules available for data and error correction in a version (everything but the function patterns). */
function rawModules(v: number) {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const n = Math.floor(v / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (v >= 7) r -= 36;
  }
  return r;
}
const dataCodewords = (v: number, e: Ecc) => Math.floor(rawModules(v) / 8) - ECC_PER_BLOCK[e][v - 1] * BLOCKS[e][v - 1];
const countBits = (v: number) => (v <= 9 ? 8 : 16);

/** The most bytes a version holds at a level, in byte mode. */
export const capacity = (v: number, e: Ecc) => Math.floor((dataCodewords(v, e) * 8 - 4 - countBits(v)) / 8);

// ---- Reed-Solomon over GF(2^8), polynomial 0x11D -----------------------------------------------------------------

function gfMul(x: number, y: number) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function rsDivisor(degree: number) {
  const out = new Array<number>(degree).fill(0);
  out[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < out.length; j++) {
      out[j] = gfMul(out[j], root);
      if (j + 1 < out.length) out[j] ^= out[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return out;
}

function rsRemainder(data: number[], divisor: number[]) {
  const out = divisor.map(() => 0);
  for (const b of data) {
    const factor = b ^ (out.shift() as number);
    out.push(0);
    divisor.forEach((c, i) => (out[i] ^= gfMul(c, factor)));
  }
  return out;
}

// ---- codewords -------------------------------------------------------------------------------------------------

function codewords(bytes: Uint8Array, v: number, e: Ecc): number[] {
  const cap = dataCodewords(v, e) * 8;
  const bits: number[] = [];
  const put = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(0b0100, 4);
  put(bytes.length, countBits(v));
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

  const nBlocks = BLOCKS[e][v - 1], eccLen = ECC_PER_BLOCK[e][v - 1];
  const raw = Math.floor(rawModules(v) / 8);
  const nShort = nBlocks - (raw % nBlocks);
  const shortLen = Math.floor(raw / nBlocks);
  const div = rsDivisor(eccLen);
  const blocks: number[][] = [];
  for (let i = 0, k = 0; i < nBlocks; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
    k += dat.length;
    const ecc = rsRemainder(dat, div);
    if (i < nShort) dat.push(0);
    blocks.push(dat.concat(ecc));
  }
  const out: number[] = [];
  for (let i = 0; i < blocks[0].length; i++) {
    blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= nShort) out.push(b[i]); });
  }
  return out;
}

// ---- the grid --------------------------------------------------------------------------------------------------

/** Centres of the alignment patterns along one axis. */
export function alignmentPositions(v: number, size: number): number[] {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2;
  // This form also gives version 32 its odd step of 26.
  const step = Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2;
  const out = [6];
  for (let pos = size - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
  return out;
}

function formatBits(e: Ecc, mask: number) {
  const data = (ECC_BITS[e] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

class Grid {
  dark: boolean[];
  fn: boolean[];
  readonly size: number;
  constructor(size: number) {
    this.size = size;
    this.dark = new Array(size * size).fill(false);
    this.fn = new Array(size * size).fill(false);
  }
  setFn(x: number, y: number, d: boolean) {
    this.dark[y * this.size + x] = d;
    this.fn[y * this.size + x] = true;
  }
  get(x: number, y: number) { return this.dark[y * this.size + x]; }
}

function drawFormat(g: Grid, e: Ecc, mask: number) {
  const bits = formatBits(e, mask);
  const bit = (i: number) => ((bits >>> i) & 1) === 1;
  const s = g.size;
  for (let i = 0; i <= 5; i++) g.setFn(8, i, bit(i));
  g.setFn(8, 7, bit(6));
  g.setFn(8, 8, bit(7));
  g.setFn(7, 8, bit(8));
  for (let i = 9; i < 15; i++) g.setFn(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) g.setFn(s - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) g.setFn(8, s - 15 + i, bit(i));
  g.setFn(8, s - 8, true); // the dark module
}

function functionPatterns(g: Grid, v: number, e: Ecc) {
  const s = g.size;
  for (let i = 0; i < s; i++) {
    g.setFn(6, i, i % 2 === 0);
    g.setFn(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [s - 4, 3], [3, s - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < s && y >= 0 && y < s) g.setFn(x, y, d !== 2 && d !== 4);
    }
  }
  const pos = alignmentPositions(v, s);
  pos.forEach((ax, i) => pos.forEach((ay, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) g.setFn(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  drawFormat(g, e, 0); // reserved now, written for real once the mask is chosen
  if (v >= 7) {
    let rem = v;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (v << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const d = ((bits >>> i) & 1) === 1, a = s - 11 + (i % 3), b = Math.floor(i / 3);
      g.setFn(a, b, d);
      g.setFn(b, a, d);
    }
  }
}

function placeData(g: Grid, data: number[]) {
  const s = g.size;
  let i = 0;
  for (let right = s - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < s; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const up = ((right + 1) & 2) === 0;
        const y = up ? s - 1 - vert : vert;
        if (!g.fn[y * s + x] && i < data.length * 8) {
          g.dark[y * s + x] = ((data[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
          i++;
        }
      }
    }
  }
}

function applyMask(g: Grid, mask: number) {
  const s = g.size, m = MASKS[mask];
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (!g.fn[y * s + x] && m(x, y)) g.dark[y * s + x] = !g.dark[y * s + x];
}

/** The standard mask penalty: long runs, 2 × 2 blocks, finder-like patterns and dark/light balance. */
export function penalty(dark: boolean[], s: number) {
  let p = 0;
  const at = (x: number, y: number) => dark[y * s + x];
  for (let pass = 0; pass < 2; pass++) {
    for (let a = 0; a < s; a++) {
      let run = 1;
      const line: boolean[] = [];
      for (let b = 0; b < s; b++) line.push(pass === 0 ? at(b, a) : at(a, b));
      for (let b = 1; b <= s; b++) {
        if (b < s && line[b] === line[b - 1]) run++;
        else {
          if (run >= 5) p += 3 + (run - 5);
          run = 1;
        }
      }
      const str = line.map((d) => (d ? "1" : "0")).join("");
      for (const pat of ["10111010000", "00001011101"]) for (let k = str.indexOf(pat); k !== -1; k = str.indexOf(pat, k + 1)) p += 40;
    }
  }
  for (let y = 0; y < s - 1; y++) for (let x = 0; x < s - 1; x++) {
    const c = at(x, y);
    if (c === at(x + 1, y) && c === at(x, y + 1) && c === at(x + 1, y + 1)) p += 3;
  }
  const darkCount = dark.filter(Boolean).length;
  p += Math.floor(Math.abs((darkCount * 100) / (s * s) - 50) / 5) * 10;
  return p;
}

/** Encodes `text` (UTF-8) as the smallest QR code that holds it at level `ecc`. */
export function encodeQr(text: string, ecc: Ecc = "M"): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  let v = 1;
  while (v <= MAX_VERSION && bytes.length > capacity(v, ecc)) v++;
  if (v > MAX_VERSION) throw new Error(`QR: ${bytes.length} bytes do not fit version ${MAX_VERSION} at level ${ecc}`);
  const size = v * 4 + 17;
  const base = new Grid(size);
  functionPatterns(base, v, ecc);
  placeData(base, codewords(bytes, v, ecc));
  let best: { mask: number; dark: boolean[]; score: number } | null = null;
  for (let mask = 0; mask < 8; mask++) {
    const g = new Grid(size);
    g.dark = base.dark.slice();
    g.fn = base.fn;
    applyMask(g, mask);
    drawFormat(g, ecc, mask);
    const score = penalty(g.dark, size);
    if (!best || score < best.score) best = { mask, dark: g.dark, score };
  }
  return { version: v, size, ecc, mask: best!.mask, dark: best!.dark };
}

const memo = new Map<string, QrMatrix>();
/** encodeQr, remembered (renderers call it for every frame). */
export function qrFor(text: string): QrMatrix {
  let m = memo.get(text);
  if (!m) {
    m = encodeQr(text);
    if (memo.size > 200) memo.clear();
    memo.set(text, m);
  }
  return m;
}

/** Quiet zone around the code, in modules. The spec asks for 4; the tile's own light margin makes 2 enough to scan. */
export const QUIET = 2;

/**
 * The dark modules as horizontal runs, in tile coordinates: [x, y, w] in modules from the tile's top-left corner
 * (quiet zone included). Renderers draw each run as one rectangle of height 1 module.
 */
export function qrRuns(m: QrMatrix): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let y = 0; y < m.size; y++) {
    for (let x = 0; x < m.size; ) {
      if (!m.dark[y * m.size + x]) { x++; continue; }
      let w = 1;
      while (x + w < m.size && m.dark[y * m.size + x + w]) w++;
      out.push([x + QUIET, y + QUIET, w]);
      x += w;
    }
  }
  return out;
}

/** An SVG path (in tile modules) with one subpath per run; scale it by the module size. */
export const qrPathD = (m: QrMatrix) => qrRuns(m).map(([x, y, w]) => `M${x} ${y}h${w}v1h-${w}z`).join("");
