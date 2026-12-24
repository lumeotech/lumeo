import { contrast, hexToRgb, type RGB } from "./color.ts";
import { cleanWords } from "./game/link.ts";
import { smoothDistanceAt, type Mark } from "./logo-mark.ts";

/**
 * /hidden: a picture with the logo hidden in it (an autostereogram). A mosaic in the kit's colors repeats across the
 * picture; where the logo is, it repeats at a slightly shorter distance. With the eyes relaxed each eye takes a different
 * copy of the mosaic, and the shorter repeat stands out in front. Everything works on plain pixel arrays; pure, no browser.
 */

export const FORMATS = { wide: { name: "Wide", w: 1920, h: 1080 }, square: { name: "Square", w: 1080, h: 1080 } } as const;
export type FormatId = keyof typeof FORMATS;
/** How much shorter the mosaic repeats where the logo is, as a share of the repeat. */
export const DEPTHS = { low: { name: "Low", d: 0.1 }, medium: { name: "Medium", d: 0.14 }, high: { name: "High", d: 0.19 } } as const;
export type DepthId = keyof typeof DEPTHS;
/** How far apart the mosaic repeats, in pixels, and how many tiles that is. */
export const REPEATS = { narrow: { name: "Narrow", e: 112, tiles: 8 }, medium: { name: "Medium", e: 140, tiles: 10 }, broad: { name: "Broad", e: 168, tiles: 12 } } as const;
export type RepeatId = keyof typeof REPEATS;
export const PATTERNS = { triangles: { name: "Triangles" }, arcs: { name: "Arcs" }, blocks: { name: "Blocks" } } as const;
export type PatternId = keyof typeof PATTERNS;

export type Look = { format: FormatId; depth: DepthId; repeat: RepeatId; pattern: PatternId; seed: number };
export const START: Look = { format: "wide", depth: "medium", repeat: "medium", pattern: "triangles", seed: 1 };
export const MAX_SEED = 9999, WORD_MAX = 8;
export const cleanHiddenWord = (v: unknown) => cleanWords(v, WORD_MAX);

/** The mosaic's repeat outside the logo and where the logo is, in pixels. */
export const repeatsOf = (look: Pick<Look, "depth" | "repeat">) => { const far = REPEATS[look.repeat].e; return { far, near: Math.round(far * (1 - DEPTHS[look.depth].d)) }; };

// ---- the depth map ---------------------------------------------------------------------------------------------

export type Relief = {
  /** 1 where the logo stands out, 0 behind it; W × H. */
  z: Uint8Array;
  /** The logo's lines had to be drawn bolder to be seen. */
  bolder: boolean;
};

/**
 * The logo, and the word under it, as a raised shape. Eyes cannot hold on to a line much narrower than a quarter of the
 * repeat, so thinner ones are drawn bolder; null when that would fill the logo in, and nothing readable would be left.
 */
export function reliefOf(mark: Mark, word: Mark | null, look: Pick<Look, "format" | "repeat">): Relief | null {
  const { w: W, h: H } = FORMATS[look.format], e = REPEATS[look.repeat].e, room = W - e * 2.6, z = new Uint8Array(W * H);
  let bolder = false;
  const put = (m: Mark, cy: number, most: number): boolean => {
    const long = Math.min(room / m.w, most / m.h), grow = Math.max(0, (0.27 * e) / long - m.stroke) / 2;
    if (grow > 0.003) bolder = true;
    const x0 = Math.max(0, Math.floor(W / 2 - (m.w / 2 + grow) * long - 1)), x1 = Math.min(W, W - x0), y0 = Math.max(0, Math.floor(cy - (m.h / 2 + grow) * long - 1)), y1 = Math.min(H, Math.ceil(cy + (m.h / 2 + grow) * long + 1));
    // How much of the logo's box was open, and how much still is.
    let open = 0, left = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const u = (x + 0.5 - W / 2) / long, v = (y + 0.5 - cy) / long, d = smoothDistanceAt(m, u, v), inBox = Math.abs(u) < m.w / 2 && Math.abs(v) < m.h / 2;
      if (d <= grow) z[y * W + x] = 1;
      if (inBox && d > 0) { open++; if (d > grow) left++; }
    }
    return grow <= 0.003 || left >= open * 0.45;
  };
  const fine = word ? put(mark, H * 0.375, H * 0.5) && put(word, H * 0.805, H * 0.17) : put(mark, H / 2, H * 0.68);
  return fine ? { z, bolder } : null;
}

// ---- the mosaic ------------------------------------------------------------------------------------------------

const hash = (x: number, y: number, seed: number) => { let h = Math.imul(x, 0x27d4eb2f) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };

/** Three or four colors that can be told apart: the kit's own, plus near-white, near-black or grey when there are too few or they are too much alike. */
export function mosaicColors(colors: string[]): string[] {
  const out: string[] = [], differ = (a: string, b: string) => { const p = hexToRgb(a), q = hexToRgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 48; };
  for (const c of colors) if (out.every((o) => differ(o, c))) out.push(c);
  const spread = () => Math.max(1, ...out.flatMap((a) => out.map((b) => contrast(a, b))));
  for (const extra of ["#F5F3EE", "#15161A", "#878D96"]) if ((out.length < 3 || spread() < 3) && out.every((o) => differ(o, extra))) out.push(extra);
  return out.slice(0, 4);
}

/**
 * One repeat of the mosaic, `e` pixels wide and as tall as the picture, as packed RGBA: small tiles, each cut in two
 * colors its own way, so no two spots of it look alike. It wraps at its sides.
 */
export function mosaic(look: Pick<Look, "repeat" | "pattern" | "seed">, colors: string[], H: number): Uint32Array {
  const { e, tiles } = REPEATS[look.repeat], c = e / tiles, rgb = mosaicColors(colors).map(hexToRgb), n = rgb.length, out = new Uint32Array(e * H), S = 3;
  const at = (x: number, y: number): RGB => {
    const i = Math.floor(x / c), j = Math.floor(y / c), h = hash(((i % tiles) + tiles) % tiles, j, look.seed), a = h % n, b = (a + 1 + ((h >>> 4) % (n - 1))) % n;
    let u = x / c - i, v = y / c - j;
    if (h & 256) u = 1 - u;
    if (h & 512) v = 1 - v;
    const on = look.pattern === "triangles" ? u + v < 1 : look.pattern === "arcs" ? u * u + v * v < 0.92 : (h & 1024 ? u : v) < 0.5;
    return rgb[on ? a : b];
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < e; x++) {
    const sum = [0, 0, 0];
    for (let q = 0; q < S; q++) for (let p = 0; p < S; p++) { const o = at(x + (p + 0.5) / S, y + (q + 0.5) / S); sum[0] += o[0]; sum[1] += o[1]; sum[2] += o[2]; }
    out[y * e + x] = (255 << 24) | (Math.round(sum[2] / 9) << 16) | (Math.round(sum[1] / 9) << 8) | Math.round(sum[0] / 9);
  }
  return out;
}

// ---- the picture -----------------------------------------------------------------------------------------------

/**
 * The finished picture, W × H, packed RGBA. Row by row, every point of the relief ties together the two pixels the eyes
 * see it at, unless a nearer part hides it from one of them (Thimbleby, Inglis and Witten, 1994). Tied pixels get one
 * color, taken from the mosaic where their chain passes nearest the middle.
 */
export function stereogram(relief: Relief, look: Look, colors: string[]): Uint32Array {
  const { w: W, h: H } = FORMATS[look.format], { far, near } = repeatsOf(look), tile = mosaic(look, colors, H), cell = far / REPEATS[look.repeat].tiles, out = new Uint32Array(W * H);
  const right = new Int32Array(W), left = new Int32Array(W), done = new Uint8Array(W);
  // How far to either side of a far point a near one still blocks an eye: half the difference of the two repeats.
  const block = (far - near) / 2, mid = (W - far) >> 1;
  for (let y = 0; y < H; y++) {
    const row = y * W;
    right.fill(-1); left.fill(-1); done.fill(0);
    // The near points first: a near pair keeps its pixels when a far one asks for them too.
    for (const z of [1, 0]) for (let x = 0; x < W; x++) {
      if (relief.z[row + x] !== z) continue;
      const s = z ? near : far, l = x - (s >> 1), r = l + s;
      if (l < 0 || r >= W || right[l] >= 0 || left[r] >= 0) continue;
      if (!z && hides(relief.z, row, x, W, block)) continue;
      right[l] = r; left[r] = l;
    }
    for (let x = 0; x < W; x++) {
      if (done[x] || left[x] >= 0) continue;
      let best = x, links = 0;
      for (let k = x; k >= 0; k = right[k]) { if (Math.abs(k - W / 2) < Math.abs(best - W / 2)) best = k; links++; }
      // A chain that never reaches the middle was cut off by the logo's edge: it takes its tiles from another part of the
      // mosaic, or it would match its neighbours by accident and the eyes would see a crack there.
      const band = links > 1 ? Math.floor((best - mid) / far) : 7, at = (((best - mid + band * 3 * cell) % far) + far) % far, color = tile[((((y + band * 23 * cell) % H) + H) % H) * far + at];
      for (let k = x; k >= 0; k = right[k]) { out[row + k] = color; done[k] = 1; }
    }
  }
  return out;
}

/** Is the far point at x behind the edge of a near part, as one of the eyes sees it? */
function hides(z: Uint8Array, row: number, x: number, W: number, block: number): boolean {
  for (let t = 1; t <= block; t++) if ((x - t >= 0 && z[row + x - t]) || (x + t < W && z[row + x + t])) return true;
  return false;
}

// ---- finding the logo again, from the picture alone ------------------------------------------------------------

const apart = (a: number, b: number) => Math.abs((a & 255) - (b & 255)) + Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) + Math.abs(((a >> 16) & 255) - ((b >> 16) & 255));

/** How far a picture has to be shifted against itself to match best: its repeat, measured from its own pixels. */
export function findRepeat(px: Uint32Array, W: number, H: number): number {
  let best = 0, least = Infinity;
  for (let s = 60; s <= 240; s++) {
    let sum = 0, n = 0;
    // The top and bottom rows, where there is least of anything in front.
    for (let y = 2; y < H; y += 7) for (let x = s; x < W; x += 5) { if (y > H * 0.12 && y < H * 0.88) continue; sum += apart(px[y * W + x], px[y * W + x - s]); n++; }
    if (sum / n < least) { least = sum / n; best = s; }
  }
  return best;
}

/**
 * The picture held against a copy of itself moved `shift` pixels, on a grid `step` pixels coarse: how much the two
 * differ around each point, 0 to 255. Moved by its own repeat, everything agrees but the logo.
 */
export function againstItself(px: Uint32Array, W: number, H: number, shift: number, step = 2, reach = 5): { w: number; h: number; off: Uint8Array } {
  const w = Math.floor(W / step), h = Math.floor(H / step), sum = new Int32Array((w + 1) * (h + 1)), off = new Uint8Array(w * h), l = shift >> 1;
  for (let y = 0; y < h; y++) {
    let line = 0;
    for (let x = 0; x < w; x++) {
      const a = x * step - l, b = a + shift;
      if (a >= 0 && b < W && apart(px[y * step * W + a], px[y * step * W + b]) > 40) line++;
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + line;
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - reach), x1 = Math.min(w, x + reach + 1), y0 = Math.max(0, y - reach), y1 = Math.min(h, y + reach + 1);
    off[y * w + x] = Math.round((255 * (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0])) / ((x1 - x0) * (y1 - y0)));
  }
  return { w, h, off };
}

// ---- the share link --------------------------------------------------------------------------------------------

/** The kit always travels packed: its id in the address would give the answer away. */
export function hiddenLink(origin: string, look: Look, packed: string): string {
  return `${origin}/hidden?${new URLSearchParams({ f: look.format, d: look.depth, r: look.repeat, p: look.pattern, s: String(look.seed) })}#${packed}`;
}

export function readHiddenLink(search: string, hash: string): { look: Look; packed: string | null } {
  const q = new URLSearchParams(search), pick = <T extends string>(k: string, from: Record<T, unknown>, other: T) => { const v = q.get(k); return v && Object.hasOwn(from, v) ? (v as T) : other; };
  const seed = Number(q.get("s")), packed = hash.replace(/^#/, "");
  return {
    look: { format: pick("f", FORMATS, START.format), depth: pick("d", DEPTHS, START.depth), repeat: pick("r", REPEATS, START.repeat), pattern: pick("p", PATTERNS, START.pattern), seed: Number.isInteger(seed) && seed >= 1 && seed <= MAX_SEED ? seed : START.seed },
    packed: packed.length > 1 ? packed : null,
  };
}
