import { hexToRgb, isHex, rgbToHex } from "./color.ts";

/**
 * /tiny: a whole logo as text that fits in one post. A logo here is up to four flat colors, one painted over the other,
 * each a few closed shapes; a shape is a few points on its outline, joined by straight sides or by one smooth curve
 * through them (four points make a circle). This file is the text itself: writing it, reading it back from whatever was
 * pasted, and drawing what it says. The text can come from anyone, so every count in it is bounded and the only things
 * that ever come out are numbers and colors. Pure, no browser.
 */

/** A point on the grid. `r` says what happens there, as two bits: SMOOTH when the line runs through it without a corner, CURVE when the side after it is curved. */
export type Corner = { x: number; y: number; r: number };
export const SMOOTH = 1, CURVE = 2;
export type Shape = Corner[];
export type TinyLogo = { w: number; h: number; layers: { color: string; shapes: Shape[] }[] };

export const MAX_LAYERS = 4, MAX_SHAPES = 64, MIN_CORNERS = 3, MAX_CORNERS = 130;
/** How fine the grid may be: its longer side. */
export const GRIDS = [40, 56, 72, 96, 120, 152, 192, 248] as const;

// ---- the numbers in the text ------------------------------------------------------------------------------------

/** Counts of what came before, so common things take less room. Both ends start from the same counts and learn alike. */
type Model = number[];
const LEARN = 3;

interface Codec {
  /** One of `n`, all as likely. */
  flat(n: number, v: number): number;
  /** One of a model's symbols. */
  sym(m: Model, v: number): number;
}

type Step = { from: number; size: number; of: number };

/** Notes what is to be written, then packs it into one very large number (a range coder with nothing left over). */
class Writer implements Codec {
  steps: Step[] = [];
  flat(n: number, v: number) {
    if (!Number.isInteger(v) || v < 0 || v >= n) throw new Error("tiny: number out of range");
    this.steps.push({ from: v, size: 1, of: n });
    return v;
  }
  sym(m: Model, v: number) {
    if (!(v in m)) throw new Error("tiny: symbol out of range");
    let from = 0, of = 0;
    m.forEach((c, i) => { if (i < v) from += c; of += c; });
    this.steps.push({ from, size: m[v], of });
    m[v] += LEARN;
    return v;
  }
  bits() { return this.steps.reduce((s, x) => s + Math.log2(x.of / x.size), 0); }
  pack() {
    let x = 1n;
    for (let i = this.steps.length - 1; i >= 0; i--) { const s = this.steps[i], size = BigInt(s.size); x = (x / size) * BigInt(s.of) + BigInt(s.from) + (x % size); }
    return x;
  }
}

const BAD = new Error("tiny: not a logo");
class Reader implements Codec {
  x: bigint;
  constructor(x: bigint) { this.x = x; }
  flat(n: number) {
    if (this.x < 1n) throw BAD;
    const v = Number(this.x % BigInt(n));
    this.x /= BigInt(n);
    return v;
  }
  sym(m: Model) {
    if (this.x < 1n) throw BAD;
    const of = m.reduce((a, b) => a + b, 0), at = Number(this.x % BigInt(of));
    let v = 0, from = 0;
    while (from + m[v] <= at) from += m[v++];
    this.x = BigInt(m[v]) * (this.x / BigInt(of)) + BigInt(at - from);
    m[v] += LEARN;
    return v;
  }
}

/** A number from 0 up: how many bits it has, then the bits under its first. */
function num(c: Codec, m: Model, v: number): number {
  const k = c.sym(m, v ? 32 - Math.clz32(v) : 0);
  return k ? (1 << (k - 1)) + c.flat(1 << (k - 1), v - (1 << (k - 1))) : 0;
}

/** The counts both ends start from, taken from the ready-made kits' logos and a set of drawn test marks. */
const start = () => ({
  shapes: [12, 3, 1, 1, 1, 1, 1], corners: [7, 8, 8, 12, 6, 2, 1, 1],
  // What a point is, after each of the four kinds.
  kind: [[16, 1, 15, 7], [4, 1, 7, 7], [6, 1, 18, 14], [4, 3, 12, 10]] as Model[],
  // Which way the next side goes: straight on, a quarter to the right, back, a quarter to the left. After a straight side's start and after a curve's.
  turn: [[5, 22, 5, 4], [17, 11, 5, 7]] as Model[],
  far: [4, 2, 4, 8, 9, 8, 7, 4, 1, 1], aside: [[16, 3, 3, 5, 5, 4, 2, 1, 1, 1], [8, 3, 3, 6, 6, 5, 5, 1, 1, 1]] as Model[],
});

/**
 * The format, once for both directions: a Writer is given a logo and notes it, a Reader is given none and returns what it
 * reads. Sides run from corner to corner as (forward, aside) in the quarter they point to, so a level or upright side costs little.
 */
function walk(c: Codec, v: TinyLogo | null): TinyLogo {
  const m = start(), tall = v ? +(v.h > v.w) : 0, g = c.flat(GRIDS.length, v ? GRIDS.indexOf(Math.max(v.w, v.h) as (typeof GRIDS)[number]) : 0), side = GRIDS[g], up = c.flat(2, tall), less = c.flat(side, v ? side - Math.min(v.w, v.h) : 0);
  const w = up ? side - less : side, h = up ? side : side - less, out: TinyLogo = { w, h, layers: [] };
  const layers = c.flat(MAX_LAYERS, v ? v.layers.length - 1 : 0) + 1;
  for (let l = 0; l < layers; l++) {
    const from = v?.layers[l], rgb = from ? hexToRgb(from.color) : [0, 0, 0], color = rgbToHex([c.flat(256, rgb[0]), c.flat(256, rgb[1]), c.flat(256, rgb[2])]).toUpperCase();
    const shapes: Shape[] = [], count = num(c, m.shapes, from ? from.shapes.length - 1 : 0) + 1;
    if (count > MAX_SHAPES) throw BAD;
    for (let s = 0; s < count; s++) {
      const src = from?.shapes[s], n = num(c, m.corners, src ? src.length - MIN_CORNERS : 0) + MIN_CORNERS, shape: Shape = [];
      if (n > MAX_CORNERS) throw BAD;
      let way = 0, level = 0;
      for (let i = 0; i < n; i++) {
        const p = src?.[i], last = shape[i - 1];
        let x: number, y: number;
        if (!last) { x = c.flat(w + 1, p ? p.x : 0); y = c.flat(h + 1, p ? p.y : 0); }
        else {
          // The side as a quarter turn and two lengths: forward (at least 1) and aside (0 or more, to its right).
          const dx = p ? p.x - last.x : 0, dy = p ? p.y - last.y : 0, q = dx > 0 && dy >= 0 ? 0 : dx <= 0 && dy > 0 ? 1 : dx < 0 && dy <= 0 ? 2 : 3;
          const [fwd, off] = q === 0 ? [dx, dy] : q === 1 ? [dy, -dx] : q === 2 ? [-dx, -dy] : [-dy, dx];
          if (p && fwd < 1) throw new Error("tiny: two corners in one place");
          const turned = i === 1 ? c.flat(4, q) : (way + c.sym(m.turn[+(last.r >= CURVE)], (q - way + 4) % 4)) % 4, a = num(c, m.far, p ? fwd - 1 : 0) + 1, b = num(c, m.aside[level], p ? off : 0);
          way = turned; level = +(b > 0);
          x = last.x + [a, -b, -a, b][way]; y = last.y + [b, a, -b, -a][way];
          if (x < 0 || y < 0 || x > w || y > h) throw BAD;
        }
        const r = c.sym(m.kind[last ? last.r : 0], p ? p.r : 0);
        shape.push({ x, y, r });
      }
      shapes.push(shape);
    }
    out.layers.push({ color, shapes });
  }
  return out;
}

/** Each shape started at the corner after its longest side: the side that closes a shape is never written. */
const trimmed = (l: TinyLogo): TinyLogo => ({
  ...l, layers: l.layers.map((y) => ({ ...y, shapes: y.shapes.map((s) => {
    let at = 0, far = -1;
    s.forEach((p, i) => { const q = s[(i + s.length - 1) % s.length], d = Math.log2(1 + Math.abs(p.x - q.x)) + Math.log2(1 + Math.abs(p.y - q.y)); if (d > far) { far = d; at = i; } });
    return [...s.slice(at), ...s.slice(0, at)];
  }) })),
});

// ---- the text ---------------------------------------------------------------------------------------------------

/** Letters and digits only: each counts as one on X, none starts a link, a tag or a mention, and no editor swaps them. */
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const VERSION = 1, CHECK = 3, CHECK_OF = 62 ** CHECK;
const digits = (v: number, n: number) => Array.from({ length: n }, (_, i) => DIGITS[Math.floor(v / 62 ** (n - 1 - i)) % 62]).join("");
function checksum(s: string): string { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; h ^= h >>> 15; return digits((h >>> 0) % CHECK_OF, CHECK); }

/** What a code adds round its own digits: "lumeo1(", the checksum and ")". */
export const WRAP = `lumeo${VERSION}()`.length + CHECK;
export const X_LIMIT = 280;

/** How long the text of a logo is, without making it. */
export function tinyLength(logo: TinyLogo): number { const w = new Writer(); walk(w, trimmed(logo)); return Math.ceil((w.bits() + 0.01) / Math.log2(62)) + WRAP; }

/** The logo as text. */
export function encodeTiny(logo: TinyLogo): string {
  if (!logo.layers.length || logo.layers.length > MAX_LAYERS || !logo.layers.every((l) => isHex(l.color) && l.shapes.length)) throw new Error("tiny: nothing to write");
  const w = new Writer();
  walk(w, trimmed(logo));
  let x = w.pack(), body = "";
  while (x > 0n) { body = DIGITS[Number(x % 62n)] + body; x /= 62n; }
  return `lumeo${VERSION}(${checksum(body)}${body})`;
}

/** The logo in a pasted text, wherever it is in there, or a line saying what is wrong with it. */
export function decodeTiny(text: string): { logo: TinyLogo; code: string } | { error: string } {
  const all = [...text.slice(0, 5000).matchAll(/lumeo(\d{1,3})\(([^()]{0,600})(\)?)/gi)];
  if (!all.length) return { error: "There is no logo in this text. It starts with lumeo1( and ends with a closing bracket." };
  let error = "";
  for (const [, version, inner, end] of all) {
    // Line breaks, spaces and invisible marks that a copy put in are not part of it.
    const s = inner.replace(/[\s\p{Cf}]/gu, "");
    if (+version !== VERSION) { error ||= "This logo was made with another version of Lumeo's format. This page cannot read it."; continue; }
    if (!end) { error ||= "The end of this logo is missing. Copy the text again, up to and with the closing bracket."; continue; }
    if (!/^[0-9A-Za-z]{5,}$/.test(s) || s.length > X_LIMIT || checksum(s.slice(CHECK)) !== s.slice(0, CHECK)) { error ||= "This text was changed on the way: at least one character is different. Copy it again from the post."; continue; }
    try {
      let x = 0n;
      for (const c of s.slice(CHECK)) x = x * 62n + BigInt(DIGITS.indexOf(c));
      const r = new Reader(x), logo = walk(r, null);
      if (r.x !== 1n) throw BAD;
      return { logo, code: `lumeo${VERSION}(${s})` };
    } catch { error ||= "This text does not hold a logo this page can read."; }
  }
  return { error };
}

/** The user's own line before the code: one line, nothing that would read as a code itself. */
export const WORDS_MAX = 60;
export const cleanTinyWords = (v: string) => [...v.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, (c) => (c === "\u200d" ? c : " ")).replace(/lumeo\d+\(/gi, "lumeo ")].slice(0, WORDS_MAX).join("");
export const postOf = (words: string, code: string) => (words.trim() ? `${words.trim()}\n${code}` : code);

/** A link that opens a logo: the text's own digits after the #, which browsers do not send to a server. */
export const tinyLink = (origin: string, code: string) => `${origin}/tiny#${VERSION}.${code.slice(code.indexOf("(") + 1, -1)}`;
export const readTinyHash = (hash: string) => { const m = /^#(\d{1,3})\.([0-9A-Za-z]{1,300})$/.exec(hash); return m ? `lumeo${m[1]}(${m[2]})` : null; };

// ---- drawing ----------------------------------------------------------------------------------------------------

type P = { x: number; y: number };
/** A side: from `a` to `b`, and its two control points when it is a curve. */
export type Side = { a: P; b: P; c: P | null; d: P | null };

const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** How long a curve's handle is for a side of length 1 that leaves at angle t and arrives at angle f (John Hobby's formula, which makes near perfect circles). */
const reach = (t: number, f: number) => { const s = Math.sin(t), z = Math.sin(f), c = Math.cos(t), k = Math.cos(f); return Math.max(0, Math.min(2, (2 + Math.SQRT2 * (s - z / 16) * (z - s / 16) * (c - k)) / (3 * (1 + 0.6180339887 * c + 0.3819660113 * k)))); };
export function handles(a: P, b: P, t: number, f: number): [P, P] {
  const dx = b.x - a.x, dy = b.y - a.y, u = reach(t, f), v = reach(f, t);
  return [{ x: a.x + (dx * Math.cos(t) - dy * Math.sin(t)) * u, y: a.y + (dy * Math.cos(t) + dx * Math.sin(t)) * u }, { x: b.x - (dx * Math.cos(f) + dy * Math.sin(f)) * v, y: b.y - (dy * Math.cos(f) - dx * Math.sin(f)) * v }];
}

/**
 * The sides of a shape. A curve bends as evenly as it can from point to point: at a smooth point it bends the same on
 * both sides (Hobby's equations, solved by going round a few times), next to a straight side it leaves along that side,
 * and at a corner it starts the way an arc of a circle would.
 */
export function sidesOf(s: Shape): Side[] {
  const n = s.length, at = (i: number) => s[(i + n) % n], way = s.map((p, i) => Math.atan2(at(i + 1).y - p.y, at(i + 1).x - p.x)), long = s.map((p, i) => Math.hypot(at(i + 1).x - p.x, at(i + 1).y - p.y) || 1);
  const curve = s.map((p) => p.r >= CURVE), turn = way.map((w, i) => wrap(w - way[(i + n - 1) % n]));
  // Off the straight line between two points: `out` where a side leaves point i, `into` where the side before arrives there.
  const out = new Array<number>(n).fill(0), into = new Array<number>(n).fill(0);
  for (let pass = 0, moved = curve.some(Boolean) ? 1 : 0; pass < 24 && moved > 1e-4; pass++) {
    moved = 0;
    for (let i = 0; i < n; i++) {
      const p = (i + n - 1) % n, q = (i + 1) % n, smooth = (s[i].r & SMOOTH) > 0, was = out[i], had = into[i];
      if (!curve[p] && !curve[i]) continue;
      if (smooth && curve[p] && curve[i]) { out[i] = (into[q] / long[i] - (out[p] + 2 * turn[i]) / long[p]) / (2 / long[p] + 2 / long[i]); into[i] = -turn[i] - out[i]; }
      else { if (curve[i]) out[i] = smooth ? -turn[i] : into[q]; if (curve[p]) into[i] = smooth ? -turn[i] : out[p]; }
      moved = Math.max(moved, Math.abs(out[i] - was), Math.abs(into[i] - had));
    }
  }
  return s.map((a, i) => { const b = at(i + 1); if (!curve[i]) return { a, b, c: null, d: null }; const [c, d] = handles(a, b, wrap(out[i]), wrap(into[(i + 1) % n])); return { a, b, c, d }; });
}

const n2 = (v: number) => String(Math.round(v * 100) / 100);
/** A layer as SVG path data: numbers and M, L, C, Z only. */
export const layerPath = (shapes: Shape[]) => shapes.map((s) => `M${n2(s[0].x)} ${n2(s[0].y)}${sidesOf(s).map(({ b, c, d }) => (c && d ? `C${n2(c.x)} ${n2(c.y)} ${n2(d.x)} ${n2(d.y)} ${n2(b.x)} ${n2(b.y)}` : `L${n2(b.x)} ${n2(b.y)}`)).join("")}Z`).join("");

export function tinySvg(logo: TinyLogo): string {
  const k = 512 / Math.max(logo.w, logo.h);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${logo.w} ${logo.h}" width="${n2(logo.w * k)}" height="${n2(logo.h * k)}">${logo.layers.map((l) => `<path fill="${isHex(l.color) ? l.color : "#000000"}" fill-rule="evenodd" d="${layerPath(l.shapes)}"/>`).join("")}</svg>\n`;
}

/** A shape as a line of points, `steps` to a curve. */
export const flatten = (s: Shape, steps = 24): P[] => sidesOf(s).flatMap(({ a, b, c, d }) => (!c || !d ? [a] : Array.from({ length: steps }, (_, i) => {
  const t = i / steps, u = 1 - t, [p, q, r, z] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: p * a.x + q * c.x + r * d.x + z * b.x, y: p * a.y + q * c.y + r * d.y + z * b.y };
})));

/** The logo as pixels, edges smoothed, so the page and the tests compare the same picture. */
export function rasterTiny(logo: TinyLogo, W: number, H: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Float32Array(W * H * 4), SUB = 4, kx = W / logo.w, ky = H / logo.h;
  for (const l of logo.layers) {
    const [r, g, b] = hexToRgb(l.color), rows: number[][] = Array.from({ length: H * SUB }, () => []);
    for (const s of l.shapes) {
      const p = flatten(s);
      for (let i = 0; i < p.length; i++) {
        const a = p[i], q = p[(i + 1) % p.length], ax = a.x * kx, ay = a.y * ky * SUB - 0.5, qx = q.x * kx, qy = q.y * ky * SUB - 0.5;
        if (ay === qy) continue;
        for (let y = Math.max(0, Math.ceil(Math.min(ay, qy))); y < Math.min(H * SUB, Math.max(ay, qy)); y++) rows[y].push(ax + ((qx - ax) * (y - ay)) / (qy - ay));
      }
    }
    const cover = new Float32Array(W);
    for (let y = 0; y < H; y++) {
      cover.fill(0);
      for (let s = 0; s < SUB; s++) {
        const xs = rows[y * SUB + s].sort((p, q) => p - q);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          const x0 = Math.max(0, xs[i]), x1 = Math.min(W, xs[i + 1]);
          for (let x = Math.floor(x0); x < x1; x++) cover[x] += (Math.min(x + 1, x1) - Math.max(x, x0)) / SUB;
        }
      }
      for (let x = 0; x < W; x++) {
        const c = Math.min(1, cover[x]), i = (y * W + x) * 4;
        if (!c) continue;
        const a = c + out[i + 3] * (1 - c);
        out[i] = (r * c + out[i] * out[i + 3] * (1 - c)) / a; out[i + 1] = (g * c + out[i + 1] * out[i + 3] * (1 - c)) / a; out[i + 2] = (b * c + out[i + 2] * out[i + 3] * (1 - c)) / a; out[i + 3] = a;
      }
    }
  }
  const px = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { px[i * 4] = out[i * 4]; px[i * 4 + 1] = out[i * 4 + 1]; px[i * 4 + 2] = out[i * 4 + 2]; px[i * 4 + 3] = out[i * 4 + 3] * 255; }
  return px;
}

/**
 * How close the rebuilt logo is: of the pixels that either picture covers, the share whose color is within a tenth of
 * the original's on black and on white. Both pictures are w × h.
 */
export function closeness(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let same = 0, all = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] < 8 && b[i + 3] < 8) continue;
    all++;
    let far = Math.abs(a[i + 3] - b[i + 3]);
    for (let c = 0; c < 3; c++) far = Math.max(far, Math.abs(a[i + c] * a[i + 3] - b[i + c] * b[i + 3]) / 255);
    if (far <= 26) same++;
  }
  return all ? same / all : 1;
}
