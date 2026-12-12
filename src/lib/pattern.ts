import type { Layer, Rect } from "./layout.ts";

/**
 * Pattern from your logo: the kit's own mark tiled on a modular grid. Only whole-mark moves are allowed (place, scale,
 * turn in 90° steps, mirror, crop by the frame's edge), so the file is never redrawn or distorted: every tile is a
 * logo layer drawn contain-fit in a square cell, with a pose the renderers apply to the whole image.
 */
export const PATTERN_PRESETS = ["tile", "closeup", "posneg", "giant"] as const;
export type PatternPreset = (typeof PATTERN_PRESETS)[number];
export const PATTERN_LABEL: Record<PatternPreset, string> = { tile: "Full tile", closeup: "Close-up", posneg: "Positive / negative", giant: "Giant crop" };

/** turn: quarter turns clockwise (0 to 3); flip: mirrored left to right; opacity of the whole mark. */
export type MarkPose = { turn: 0 | 1 | 2 | 3; flip: boolean; opacity: number };
export type MarkTile = { type: "logo"; rect: Rect; mark: MarkPose };

/**
 * The pattern's layers over a ground. `quiet` is the pattern behind words (a post's background): marks and blocks
 * faint enough that the kit's text keeps its contrast. Without it the pattern is the subject (the brand sheet).
 */
export function markPattern(palette: string[], W: number, H: number, seed: number, preset: PatternPreset, quiet = true): Layer[] {
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
  const ground = palette[0], ink = palette[2] ?? palette[1] ?? ground;
  // One module for every format: twelve across the short side, never fewer than 24 across the long one.
  const u = Math.max(Math.min(W, H) / 12, Math.max(W, H) / 24);
  const out: Layer[] = [{ type: "fill", shape: "rect", rect: { x: 0, y: 0, w: W, h: H }, color: ground, opacity: 1, radius: 0 }];
  const tile = (cx: number, cy: number, side: number, pose: MarkPose) => out.push({ type: "logo", rect: { x: cx - side / 2, y: cy - side / 2, w: side, h: side }, mark: pose });
  const grid = (cell: number, fn: (r: number, c: number, cx: number, cy: number) => void) => {
    // A seeded offset of whole half cells, so a new variation moves the grid without breaking it.
    const ox = (Math.floor(rnd() * 2) * cell) / 2, oy = (Math.floor(rnd() * 2) * cell) / 2;
    for (let r = 0, y = -oy; y < H; r++, y += cell) for (let c = 0, x = -ox; x < W; c++, x += cell) fn(r, c, x + cell / 2, y + cell / 2);
  };
  if (preset === "tile") {
    const cell = 2 * u;
    grid(cell, (_r, _c, cx, cy) => tile(cx, cy, cell * 0.6, { turn: 0, flip: false, opacity: quiet ? 0.14 : 1 }));
  } else if (preset === "closeup") {
    const cell = 6 * u, start = Math.floor(rnd() * 4);
    // Big marks cropped by the frame, each a quarter turn on from the last: the rhythm comes from the turns.
    grid(cell, (r, c, cx, cy) => tile(cx, cy, cell * 0.98, { turn: ((start + r + c) % 4) as MarkPose["turn"], flip: false, opacity: quiet ? 0.12 : 1 }));
  } else if (preset === "posneg") {
    const cell = 3 * u;
    grid(cell, (r, c, cx, cy) => {
      const neg = (r + c) % 2 === 1;
      if (neg) out.push({ type: "fill", shape: "rect", rect: { x: cx - cell / 2, y: cy - cell / 2, w: cell, h: cell }, color: ink, opacity: quiet ? 0.07 : 1, radius: 0 });
      tile(cx, cy, cell * 0.62, { turn: neg ? 2 : 0, flip: neg, opacity: quiet ? 0.13 : 1 });
    });
  } else {
    const side = Math.max(W, H) * 1.3;
    tile(W * (0.72 + rnd() * 0.1), H * (0.55 + rnd() * 0.15), side, { turn: (Math.floor(rnd() * 4) % 4) as MarkPose["turn"], flip: rnd() < 0.5, opacity: quiet ? 0.12 : 1 });
  }
  return out;
}

export const isMarkTile = (x: Layer): x is MarkTile => x.type === "logo" && !!x.mark;

/**
 * The logo-not-redrawn rule for a pattern: every tile is a square cell (the mark is drawn contain-fit inside it, so
 * its own proportions hold), turned only in whole quarter turns, mirrored or not, with an opacity between 0 and 1.
 * Returns the problems found; an empty list passes.
 */
export function markTileProblems(layers: Layer[]): string[] {
  const bad: string[] = [];
  layers.filter(isMarkTile).forEach((x, i) => {
    const { rect: r, mark: m } = x;
    if (!(r.w > 0) || Math.abs(r.w - r.h) > 1e-6) bad.push(`tile ${i}: cell is not square (${r.w}×${r.h})`);
    if (![0, 1, 2, 3].includes(m.turn)) bad.push(`tile ${i}: turn ${m.turn} is not a quarter turn`);
    if (typeof m.flip !== "boolean") bad.push(`tile ${i}: flip is not yes or no`);
    if (!(m.opacity >= 0 && m.opacity <= 1)) bad.push(`tile ${i}: opacity ${m.opacity}`);
  });
  return bad;
}

/** The whole-mark pose as an SVG transform about the cell's centre (rotate, then mirror): no skew, no uneven scale. */
export function markTransform(x: MarkTile): string {
  const cx = x.rect.x + x.rect.w / 2, cy = x.rect.y + x.rect.h / 2, r = (v: number) => Math.round(v * 100) / 100;
  return `translate(${r(cx)} ${r(cy)}) rotate(${x.mark.turn * 90}) scale(${x.mark.flip ? -1 : 1} 1) translate(${r(-cx)} ${r(-cy)})`;
}
