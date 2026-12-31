import { contrast, hexToRgb, hsl, isHex } from "./color.ts";
import { cleanWords } from "./game/link.ts";
import { labelAt, type Mark } from "./logo-mark.ts";

/**
 * A logo that exists only while it moves. The picture is a grid of tiles in two colors. Two fields of fair coin flips
 * slide over it, one to the left and one to the right, a whole tile at a time; the logo only says which of the two a tile
 * is read from. Both are as wide as the picture, so within one frame no flip is ever read twice: every tile of every
 * frame is its own coin flip, whatever the logo is, and there is no seam, half tile or doubled tile along its outline.
 * Two frames laid over each other do show it. Pure, no browser.
 */
export type Grid = { cols: number; rows: number };
export type Fields = Grid & { left: Uint8Array; right: Uint8Array };

export function fieldsOf({ cols, rows }: Grid, seed = 1): Fields {
  let s = seed >>> 0;
  const flip = () => { s = (s + 0x6d2b79f5) >>> 0; let v = Math.imul(s ^ (s >>> 15), 1 | s); v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v; return ((v ^ (v >>> 14)) >>> 31) & 1; };
  const field = () => Uint8Array.from({ length: cols * rows }, flip);
  return { cols, rows, left: field(), right: field() };
}

/** Rows take turns: a third of them moves at a time, so the picture flows and never flips all at once. */
export const TURNS = 3;
/** `clock` counts steps of one tile and may lie between two. The picture comes round again after `cols` of them. */
export const stepsAt = (row: number, clock: number) => Math.floor(clock + (row % TURNS) / TURNS + 1e-6);

/** Which flip a tile shows: a place in `left` (0 and up) or, inside the logo, in `right` (from cols × rows on). */
export function readAt(g: Grid, inside: number, x: number, y: number, clock: number): number {
  const s = stepsAt(y, clock), n = g.cols, at = (((inside ? x - s : x + s) % n) + n) % n;
  return y * n + at + (inside ? n * g.rows : 0);
}
/** One frame: 0 or 1 for every tile, the two colors. */
export function frameAt(f: Fields, mask: Uint8Array, clock: number, out: Uint8Array = new Uint8Array(mask.length)): Uint8Array {
  const size = f.cols * f.rows;
  for (let y = 0, i = 0; y < f.rows; y++) for (let x = 0; x < f.cols; x++, i++) { const k = readAt(f, mask[i], x, y, clock); out[i] = k < size ? f.left[k] : f.right[k - size]; }
  return out;
}

/** How many tiles wide a line has to be: motion is seen over a patch of tiles, and under this the eye loses it. */
export const LEAST = 3;
/** The logo in whole tiles: 1 where it covers most of a tile. `room` is the share of the picture it may fill, `rows` the rows it stands in when something covers the rest. Lines under `LEAST` are drawn that wide. */
export function maskOf(m: Mark, g: Grid, room = 0.86, rows = g.rows): Uint8Array {
  const size = Math.min((g.cols * room) / m.w, (rows * room) / m.h), grow = Math.max(0, LEAST / size - m.stroke) / 2, x0 = Math.round((g.cols - m.w * size) / 2), y0 = Math.round((rows - m.h * size) / 2), S = 5, out = new Uint8Array(g.cols * g.rows);
  for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
    let n = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) if (labelAt(m, (x + (i + 0.5) / S - x0) / size - m.w / 2, (y + (j + 0.5) / S - y0) / size - m.h / 2, grow) >= 0) n++;
    out[y * g.cols + x] = n * 2 > S * S ? 1 : 0;
  }
  return out;
}
/** How many tiles wide the logo's own thin lines are. */
export const strokeTiles = (m: Mark, g: Grid, room = 0.86) => m.stroke * Math.min((g.cols * room) / m.w, (g.rows * room) / m.h);

// ---- the page ------------------------------------------------------------------------------------------------------

/** `short`: tiles along the picture's shorter side; `px`: a tile in the 1920 × 1080 video. 12 and 24 are 8 and 16 at 720p, so an encoder moves them as whole blocks and no smear marks the outline. */
export const SIZES = { small: { short: 90, px: 12 }, medium: { short: 45, px: 24 }, large: { short: 27, px: 40 } } as const;
export type SizeId = keyof typeof SIZES;
/** Steps of one tile a second. */
export const SPEEDS = { slow: 6, medium: 10, fast: 15 } as const;
export type SpeedId = keyof typeof SPEEDS;
/** Lines this many tiles wide read well, not only just. */
const CLEAR = 4.5;
/** The largest tiles this logo is still clear in, on a picture of this shape. */
export function sizeFor(m: Mark, wide: number, high: number): SizeId {
  const at = (id: SizeId) => { const k = SIZES[id].short / Math.min(wide, high); return strokeTiles(m, { cols: wide * k, rows: high * k }); };
  return at("medium") >= CLEAR ? "medium" : "small";
}
/** Less than half as wide as it has to be, a line drawn bolder no longer looks like the logo. */
export const tooThin = (stroke: number) => stroke < LEAST / 2;

/** The saved clip: whole loops only, at least five seconds of them. A loop is as many steps as the picture is wide, since a shorter one would show the same tiles twice in one frame. */
export function clipOf(size: SizeId, speed: SpeedId) {
  const px = SIZES[size].px, grid = { cols: 1920 / px, rows: 1080 / px }, rate = SPEEDS[speed], loop = grid.cols / rate, loops = Math.ceil(5 / loop);
  // Rows take turns, so a step needs its thirds: 15 steps a second do not fit in 30 frames.
  return { grid, px, rate, loops, seconds: loop * loops, fps: rate * TURNS > 30 ? 60 : 30 };
}
/** The GIF is one loop with a frame for every turn of the rows. */
export const gifOf = (size: SizeId, speed: SpeedId) => { const { grid, rate } = clipOf(size, speed), px = Math.floor(640 / grid.cols); return { grid, px, width: grid.cols * px, height: grid.rows * px, frames: grid.cols * TURNS, fps: rate * TURNS }; };

export type Pair = [string, string];
/** Pairs of the brand's colors that are far enough apart in brightness for the eye to follow, the most colorful first. */
export function pairsOf(colors: string[]): Pair[] {
  const own = [...new Set(colors.map((c) => c.toUpperCase()))].filter(isHex), loud = (c: string) => { const [, s, l] = hsl(hexToRgb(c)); return s * (1 - Math.abs(2 * l - 1)); };
  const pairs: Pair[] = own.flatMap((a, i) => own.slice(i + 1).map((b): Pair => [a, b]));
  // A near black and a near white for brands that have none.
  for (const g of ["#0C0718", "#F6F3EC"]) if (!own.some((c) => contrast(c, g) < 1.3)) for (const c of own) pairs.push([c, g]);
  const good = pairs.filter(([a, b]) => contrast(a, b) >= 2.2), of = (p: Pair) => loud(p[0]) + loud(p[1]) + (own.includes(p[1]) ? 0.3 : 0) + Math.min(6, contrast(...p)) / 10;
  return good.length ? good.sort((a, b) => of(b) - of(a)).slice(0, 5) : [["#2A16C8", "#FF8A1F"]];
}

/** At 375 px wide a sixth letter runs into its neighbors. */
export const LETTERS = 5;
export type Setup = { size: SizeId; speed: SpeedId; colors: Pair | null; word: string };
/** A word or a packed logo goes after the #, which is not sent to a server. */
export function noiseLink(origin: string, s: Setup, kit: { id: string } | { packed: string } | null): string {
  const q = new URLSearchParams({ size: s.size, speed: s.speed, ...(s.colors ? { colors: s.colors.map((c) => c.slice(1)).join("-") } : {}), ...(!s.word && kit && "id" in kit ? { kit: kit.id } : {}) });
  return `${origin}/noise?${q}${s.word ? `#word=${encodeURIComponent(s.word)}` : kit && "packed" in kit ? `#${kit.packed}` : ""}`;
}
/** What a link asks for; anything missing or off falls back, and `word` is null when the link's word cannot be read. */
export function readNoiseLink(search: string, hash: string): { size: SizeId | null; speed: SpeedId; colors: Pair | null; word: string | null; kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), h = hash.replace(/^#/, ""), size = q.get("size") as SizeId, speed = q.get("speed") as SpeedId, two = (q.get("colors") ?? "").split("-").map((c) => `#${c.toUpperCase()}`);
  let word: string | null = "";
  if (h.startsWith("word=")) try { word = cleanWords(decodeURIComponent(h.slice(5)), LETTERS) || null; } catch { word = null; }
  return { size: Object.hasOwn(SIZES, size) ? size : null, speed: Object.hasOwn(SPEEDS, speed) ? speed : "medium", colors: two.length === 2 && two.every(isHex) && contrast(two[0], two[1]) >= 1.5 ? (two as Pair) : null, word, kit: q.get("kit"), packed: h && !h.startsWith("word=") ? h : null };
}
