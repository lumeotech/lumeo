import { zlibSync } from "fflate";
import { contrast, hexToRgb, isHex, luminance, rgbToHex, type RGB } from "./color.ts";
import { crc32 } from "./crew.ts";

/**
 * Two in one picture (/duo): one PNG that shows picture A on a light page and picture B on a dark one. A pixel with color
 * c and opacity a reads a*c + (1-a)*page, so two pages give two equations per channel for one color and one opacity:
 * the opacity is what the two pictures differ by, the color is what they share. That only has an answer where A is at
 * least as bright as B. So A is lifted off black and B held under white just as far as these two pictures need, and
 * what still cannot match is solved as closely as it can be, and measured.
 */

export const LIGHTS = [["#FFFFFF", "White"], ["#F6F6F6", "Off-white"]] as const;
/** Pure black and grays that dark modes commonly use. */
export const DARKS = [["#000000", "Black"], ["#0F0F0F", "Near black"], ["#1E1E1E", "Charcoal"], ["#15202B", "Navy gray"], ["#313338", "Slate"]] as const;
export const SHAPES = { square: { name: "Square", w: 1080, h: 1080 }, wide: { name: "Wide", w: 1600, h: 900 } } as const;
export type Shape = keyof typeof SHAPES;
export const WORDS_MAX = 40;

export type Pages = { light: string; dark: string };
/** Less than this between the pages and there is no room for two pictures. */
export const MIN_CONTRAST = 7;
export const pagesWork = ({ light, dark }: Pages) => luminance(hexToRgb(light)) > luminance(hexToRgb(dark)) && contrast(light, dark) >= MIN_CONTRAST;

const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const gray = (v: number) => { const x = Math.round(Math.max(0, Math.min(1, v)) * 255); return [x, x, x] as RGB; };

/** How far A's black is lifted (`lo`) and B's white held down (`hi`), 0 to 1. 0 and 1: nothing given up. */
export type Tones = { lo: number; hi: number };
const BINS = 64, SPILL = 0.002;

/**
 * The mildest tones with which A is as bright as B in all but 1 in 500 pixels, picked so that both sides keep about
 * the same contrast. Pictures whose dark and light parts never meet keep everything. `bold` (0 to 1) gives some of the
 * lift back, for more contrast and a trace of the other picture.
 */
export function tonesFor(a: Uint8ClampedArray, b: Uint8ClampedArray, pages: Pages, bold = 0): Tones {
  const joint = new Uint32Array(BINS * BINS), n = a.length / 4;
  for (let i = 0; i < a.length; i += 4) {
    const u = Math.round((luma(a[i], a[i + 1], a[i + 2]) / 255) * (BINS - 1)), v = Math.round((luma(b[i], b[i + 1], b[i + 2]) / 255) * (BINS - 1));
    joint[u * BINS + v]++;
  }
  const [l, d] = [pages.light, pages.dark].map((h) => { const c = hexToRgb(h); return luma(c[0], c[1], c[2]) / 255; });
  let best: Tones = { lo: l, hi: d }, score = 0;
  for (let k = 0; k < 100; k++) {
    const lo = (k / 100) * l, caps: [number, number][] = [];
    for (let u = 0; u < BINS; u++) for (let v = 1; v < BINS; v++) {
      const many = joint[u * BINS + v];
      if (many) caps.push([d + (lo + ((l - lo) * u) / (BINS - 1) - d) / (v / (BINS - 1)), many]);
    }
    caps.sort((x, y) => x[0] - y[0]);
    let spill = n * SPILL, hi = 1;
    for (const [cap, many] of caps) { spill -= many; if (spill < 0) { hi = Math.min(1, cap); break; } }
    if (hi <= d) continue;
    const s = Math.min(contrast(pages.light, gray(lo)), contrast(gray(hi), pages.dark));
    if (s > score) { score = s; best = { lo, hi }; }
  }
  return { lo: best.lo * (1 - bold), hi: best.hi + (1 - best.hi) * bold };
}

export type Duo = { rgba: Uint8ClampedArray<ArrayBuffer>; /** What each page should show: the pictures in their toned-down range. */ wantLight: Uint8ClampedArray; wantDark: Uint8ClampedArray; tones: Tones };

/** The PNG's pixels (straight alpha) for two opaque pictures of the same size. Gray unless `color`. */
export function solveDuo(a: Uint8ClampedArray, b: Uint8ClampedArray, pages: Pages, opts: { color?: boolean; bold?: number } = {}): Duo {
  if (a.length !== b.length) throw new Error("the two pictures must be the same size");
  const tones = tonesFor(a, b, pages, opts.bold), { lo, hi } = tones;
  const L = hexToRgb(pages.light).map((v) => v / 255), D = hexToRgb(pages.dark).map((v) => v / 255), gap = L.map((v, c) => v - D[c]), gap2 = gap.reduce((s, v) => s + v * v, 0);
  const rgba = new Uint8ClampedArray(a.length), wantLight = new Uint8ClampedArray(a.length), wantDark = new Uint8ClampedArray(a.length);
  const A = [0, 0, 0], B = [0, 0, 0], P = [0, 0, 0];
  /** The best paint for a given see-through share t, and how far off both pages then are. */
  const miss = (t: number) => {
    let e = 0;
    for (let c = 0; c < 3; c++) {
      const p = Math.max(0, Math.min(1 - t, (A[c] - t * L[c] + B[c] - t * D[c]) / 2)), x = p + t * L[c] - A[c], y = p + t * D[c] - B[c];
      P[c] = p; e += x * x + y * y;
    }
    return e;
  };
  for (let i = 0; i < a.length; i += 4) {
    const ga = luma(a[i], a[i + 1], a[i + 2]), gb = luma(b[i], b[i + 1], b[i + 2]);
    let t = 0;
    for (let c = 0; c < 3; c++) {
      A[c] = lo + ((L[c] - lo) * (opts.color ? a[i + c] : ga)) / 255;
      B[c] = D[c] + ((hi - D[c]) * (opts.color ? b[i + c] : gb)) / 255;
      wantLight[i + c] = A[c] * 255; wantDark[i + c] = B[c] * 255;
      t += (A[c] - B[c]) * gap[c];
    }
    wantLight[i + 3] = wantDark[i + 3] = 255;
    t = Math.max(0, Math.min(1, t / gap2));
    // Where the exact answer asks for paint outside its range, the closest one is found by narrowing down t.
    let free = true;
    for (let c = 0; c < 3; c++) { const p = (A[c] - t * L[c] + B[c] - t * D[c]) / 2; if (p < -1e-6 || p > 1 - t + 1e-6) free = false; }
    if (!free) {
      let x0 = 0, x1 = 1;
      for (let k = 0; k < 14; k++) { const m = (x1 - x0) / 3; if (miss(x0 + m) < miss(x1 - m)) x1 -= m; else x0 += m; }
      t = (x0 + x1) / 2;
    }
    const alpha = Math.round((1 - t) * 255);
    if (!alpha) continue;
    miss(1 - alpha / 255);
    for (let c = 0; c < 3; c++) rgba[i + c] = (P[c] * 65025) / alpha;
    rgba[i + 3] = alpha;
  }
  return { rgba, wantLight, wantDark, tones };
}

/** What a page of this color shows of the PNG. */
export function over(rgba: Uint8ClampedArray, page: string): Uint8ClampedArray<ArrayBuffer> {
  const bg = hexToRgb(page), out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) { const k = rgba[i + 3] / 255; for (let c = 0; c < 3; c++) out[i + c] = rgba[i + c] * k + bg[c] * (1 - k); out[i + 3] = 255; }
  return out;
}

/** How far off a page is from what it should show, in percent of full range: on average, and in the worst 1 in 100 pixels. */
export type Off = { mean: number; worst: number };
export function off(shown: Uint8ClampedArray, want: Uint8ClampedArray): Off {
  const count = new Uint32Array(256);
  let sum = 0;
  for (let i = 0; i < shown.length; i += 4) {
    let most = 0;
    for (let c = 0; c < 3; c++) { const e = Math.abs(shown[i + c] - want[i + c]); sum += e; if (e > most) most = e; }
    count[most]++;
  }
  let left = shown.length / 400, worst = 255;
  while (worst > 0 && (left -= count[worst]) > 0) worst--;
  return { mean: (sum / (shown.length * 0.75) / 255) * 100, worst: (worst / 255) * 100 };
}

/**
 * The PNG file, written from the pixels themselves. A canvas keeps color multiplied by opacity in 8 bits, so a faint
 * pixel's color comes back rounded, and some browsers add noise to what a canvas gives; neither touches this file.
 */
export function pngOf(rgba: Uint8ClampedArray, w: number, h: number): Uint8Array<ArrayBuffer> {
  const row = w * 4, raw = new Uint8Array((row + 1) * h);
  for (let y = 0; y < h; y++) {
    // Each row as it is, or as steps from the left or from above: whichever has the smallest steps packs best.
    let best = Infinity, kind = 0;
    for (const k of [0, 1, 2]) {
      let sum = 0;
      for (let x = 0; x < row && sum < best; x++) { const i = y * row + x, v = (rgba[i] - (k === 1 && x > 3 ? rgba[i - 4] : k === 2 && y ? rgba[i - row] : 0)) & 255; sum += v < 128 ? v : 256 - v; }
      if (sum < best) { best = sum; kind = k; }
    }
    const at = y * (row + 1);
    raw[at] = kind;
    for (let x = 0; x < row; x++) { const i = y * row + x; raw[at + 1 + x] = rgba[i] - (kind === 1 && x > 3 ? rgba[i - 4] : kind === 2 && y ? rgba[i - row] : 0); }
  }
  const head = new Uint8Array(13), hv = new DataView(head.buffer);
  hv.setUint32(0, w); hv.setUint32(4, h); head.set([8, 6, 0, 0, 0], 8);
  const parts: [string, Uint8Array][] = [["IHDR", head], ["sRGB", new Uint8Array(1)], ["IDAT", zlibSync(raw, { level: 6 })], ["IEND", new Uint8Array(0)]];
  const out = new Uint8Array(8 + parts.reduce((s, [, d]) => s + d.length + 12, 0)), view = new DataView(out.buffer);
  out.set([137, 80, 78, 71, 13, 10, 26, 10]);
  let at = 8;
  for (const [type, data] of parts) {
    view.setUint32(at, data.length);
    for (let i = 0; i < 4; i++) out[at + 4 + i] = type.charCodeAt(i);
    out.set(data, at + 8);
    view.setUint32(at + 8 + data.length, crc32(out.subarray(at + 4, at + 8 + data.length)));
    at += data.length + 12;
  }
  return out;
}

/** The strongest contrast each side can show, as a ratio (21 is black on white). */
export const contrasts = ({ lo, hi }: Tones, pages: Pages) => ({ light: contrast(pages.light, gray(lo)), dark: contrast(gray(hi), pages.dark) });

// ---- the link: a kit and a message ------------------------------------------------------------------------------

/** `bold`: in tenths, up to BOLD_MAX. */
export type DuoLook = Pages & { shape: Shape; color: boolean; bold: number };
export const BOLD_MAX = 6;
const LOOK: DuoLook = { light: "#FFFFFF", dark: "#000000", shape: "square", color: false, bold: 0 };
const hex = (v: string | null, other: string) => (isHex(`#${v}`) ? rgbToHex(hexToRgb(`#${v}`)).toUpperCase() : other);

/** The share link: a ready-made kit by its id, or an own kit packed after the # in /play's format, which carries the words too. */
export function duoLink(origin: string, look: DuoLook, kit: { id: string; words: string } | { packed: string }): string {
  const q = new URLSearchParams();
  if ("id" in kit) { q.set("kit", kit.id); if (kit.words) q.set("say", kit.words); }
  if (look.light !== LOOK.light) q.set("l", look.light.slice(1));
  if (look.dark !== LOOK.dark) q.set("d", look.dark.slice(1));
  if (look.shape !== LOOK.shape) q.set("s", look.shape);
  if (look.color) q.set("t", "color");
  if (look.bold) q.set("b", String(look.bold));
  const s = q.toString();
  return `${origin}/duo${s ? `?${s}` : ""}${"packed" in kit ? `#${kit.packed}` : ""}`;
}

export function readDuoLink(search: string, hash: string): DuoLook & { kit: string | null; say: string | null; packed: string | null } {
  const q = new URLSearchParams(search), pages = { light: hex(q.get("l"), LOOK.light), dark: hex(q.get("d"), LOOK.dark) }, packed = hash.replace(/^#/, "");
  return { ...(pagesWork(pages) ? pages : { light: LOOK.light, dark: LOOK.dark }), shape: q.get("s") === "wide" ? "wide" : "square", color: q.get("t") === "color", bold: Math.max(0, Math.min(BOLD_MAX, Math.round(Number(q.get("b")) || 0))), kit: q.get("kit") || null, say: q.get("say"), packed: packed.length > 1 ? packed : null };
}
