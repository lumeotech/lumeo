import { blend, hexToRgb, luminance, rgbToHex, type RGB } from "./color.ts";
import { decodeGame, encodeGame, type Game, type Pixels, type Shared } from "./game/link.ts";

/**
 * A drone light show of a brand (/drones): a few hundred drones take off, draw the logo, switch to the brand's words
 * and land. This file is the part without a browser: where each drone goes in a shape, which drone flies to which
 * spot, the colors a light can show at night, and the share link.
 */

/** The show's length in seconds: the same for the page, the MP4 and the still. */
export const SHOW = 25;
export const COUNT = { min: 100, max: 1000, step: 50, start: 500 } as const;
/** The moment of the still: every drone of the logo is in place. */
export const STILL_AT = 9.5;

export const clampCount = (n: unknown) => {
  const v = Math.round(Number(n) / COUNT.step) * COUNT.step;
  return Number.isFinite(v) ? Math.min(COUNT.max, Math.max(COUNT.min, v)) : COUNT.start;
};

/** A drone's spot in a shape: x and y from -0.5 to 0.5 of the shape's longer side, y up; the color under it; on the outline or inside. */
export type Spot = { x: number; y: number; rgb: RGB; edge: boolean };

/** The solid pixels at least `s` apart, outline first, by greedy scan on a grid of cells `s` wide. */
function spread(w: number, edges: number[], fill: number[], s: number) {
  const cells = new Map<number, number[]>(), s2 = s * s, cols = Math.ceil(w / s) + 2;
  const take = (list: number[]) => list.filter((i) => {
    const x = i % w, y = (i / w) | 0, cx = Math.floor(x / s) + 1, cy = Math.floor(y / s) + 1;
    for (let b = cy - 1; b <= cy + 1; b++) for (let a = cx - 1; a <= cx + 1; a++) {
      for (const j of cells.get(b * cols + a) ?? []) if ((j % w - x) ** 2 + (((j / w) | 0) - y) ** 2 < s2) return false;
    }
    const k = cy * cols + cx;
    (cells.get(k) ?? cells.set(k, []).get(k)!).push(i);
    return true;
  });
  return { edges: take(edges), fill: take(fill) };
}

/** `k` items spread evenly over the list. */
const even = <T,>(list: T[], k: number) => (k >= list.length ? list : Array.from({ length: k }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / k)]));

/**
 * Where `count` drones go to draw a picture: its solid pixels (alpha over half), evenly spaced, the outline traced first
 * and the inside filled at the same spacing. Exactly `count` spots when the picture has that many solid pixels, else one
 * per solid pixel. Spots keep the picture's aspect, centered, with the longer side 1.
 */
export function sampleShape({ w, h, rgba }: Pixels, count: number): Spot[] {
  const solid = new Uint8Array(w * h), edges: number[] = [], fill: number[] = [];
  for (let i = 0; i < w * h; i++) solid[i] = rgba[i * 4 + 3] > 127 ? 1 : 0;
  for (let i = 0; i < w * h; i++) {
    if (!solid[i]) continue;
    const x = i % w, y = (i / w) | 0;
    (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !solid[i - 1] || !solid[i + 1] || !solid[i - w] || !solid[i + w] ? edges : fill).push(i);
  }
  if (count < 1 || !edges.length) return [];
  let got = { edges, fill };
  if (edges.length + fill.length > count) {
    // The widest spacing that still gives every drone a spot.
    let lo = 1, hi = Math.max(w, h);
    for (let k = 0; k < 22; k++) { const mid = (lo + hi) / 2, t = spread(w, edges, fill, mid); if (t.edges.length + t.fill.length >= count) lo = mid; else hi = mid; }
    got = spread(w, edges, fill, lo);
    got = got.edges.length >= count ? { edges: even(got.edges, count), fill: [] } : { edges: got.edges, fill: even(got.fill, count - got.edges.length) };
  }
  const k = 1 / Math.max(w, h), at = (i: number, edge: boolean): Spot => ({ x: (i % w + 0.5 - w / 2) * k, y: (h / 2 - ((i / w) | 0) - 0.5) * k, rgb: [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]], edge });
  return [...got.edges.map((i) => at(i, true)), ...got.fill.map((i) => at(i, false))];
}

type Pt = { x: number; y: number };

/**
 * Which spot each drone flies to: for every `from`, an index into `to`, or -1 for a drone the shape has no spot for
 * (spread evenly, so the drones left out are not all on one side). Both sets are cut into the same columns left to
 * right and ranked bottom to top inside each, so drones fly to the spot in the same place of their own set: paths
 * stay short and seldom cross.
 */
export function pairUp(from: Pt[], to: Pt[]): Int32Array {
  const out = new Int32Array(from.length).fill(-1), n = from.length, m = Math.min(to.length, n);
  if (!m) return out;
  const byX = (list: Pt[]) => list.map((_, i) => i).sort((a, b) => list[a].x - list[b].x || list[a].y - list[b].y);
  const all = byX(from), used = all.filter((_, r) => Math.floor(((r + 1) * m) / n) > Math.floor((r * m) / n)), spots = byX(to).slice(0, m);
  const cols = Math.max(1, Math.round(Math.sqrt(m))), cut = (list: number[], of: Pt[]) => Array.from({ length: cols }, (_, c) => list.slice(Math.floor((c * m) / cols), Math.floor(((c + 1) * m) / cols)).sort((a, b) => of[a].y - of[b].y || of[a].x - of[b].x)).flat();
  const a = cut(used, from), b = cut(spots, to);
  a.forEach((d, r) => { out[d] = b[r]; });
  return out;
}

const WHITE: RGB = [255, 255, 255];

/** A kit color as a light in a night sky: mixed toward white until it is bright enough to read as a light, hue kept. */
export function lift(hex: string): string {
  const c = hexToRgb(hex);
  for (let k = 0; k <= 20; k++) { const v = blend(WHITE, c, k / 20); if (luminance(v) >= 0.2) return rgbToHex(v); }
  return "#FFFFFF";
}

/** The kit's colors the drones can show: the near-black ground of a dark kit is the sky itself and is left out. */
export function lightsOf(colors: string[]): string[] {
  const keep = colors.filter((c) => { const v = hexToRgb(c), spread = Math.max(...v) - Math.min(...v); return luminance(v) > 0.03 || spread > 40; });
  return [...new Set((keep.length ? keep : ["#FFFFFF"]).map(lift))];
}

/** The light for a pixel of the logo: the kit light nearest to it, both lifted the same way. */
export function inkOf(rgb: RGB, lights: string[]): string {
  const v = hexToRgb(lift(rgbToHex(rgb)));
  let best = lights[0], d = Infinity;
  for (const l of lights) { const e = hexToRgb(l).reduce((t, c, i) => t + (c - v[i]) ** 2, 0); if (e < d) { d = e; best = l; } }
  return best;
}

/** The words for the second shape: what a link may carry as a game title, shorter, since they are drawn in drones. */
export const WORDS_MAX = 18;

/** /drones?n=500#<the /play packed format, title = the words>. A ready-made kit goes the same way, so one link format plays everywhere. */
export const dronesLink = (origin: string, game: Game, logo: Uint8Array, count: number) => `${origin}/drones?n=${clampCount(count)}#${encodeGame(game, logo)}`;

export function readDronesLink(search: string, hash: string): { shared: Shared | null; count: number } {
  const n = new URLSearchParams(search).get("n");
  return { shared: decodeGame(hash), count: n === null ? COUNT.start : clampCount(n) };
}
