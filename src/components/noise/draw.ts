import { hexToRgb } from "@/lib/color";
import type { Img } from "@/lib/embroider";
import type { Grid } from "@/lib/noise";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const small = new WeakMap<Ctx, { c: HTMLCanvasElement; x: CanvasRenderingContext2D; img: ImageData; edge: CanvasPattern | null; cell: number }>();

/** One frame of tiles, `cell` pixels each. Every tile is a glazed one with the same lit and dark edges, so the finish says nothing about the logo. */
export function paint(x: Ctx, g: Grid, bits: Uint8Array, colors: [string, string], cell: number, flat = false) {
  let s = small.get(x);
  if (!s || s.img.width !== g.cols || s.img.height !== g.rows || s.cell !== cell || !s.edge !== flat) {
    const c = document.createElement("canvas"), own = c.getContext("2d", { alpha: false })!, tile = document.createElement("canvas"), t = tile.getContext("2d")!, e = Math.max(1, Math.round(cell / 12));
    c.width = g.cols; c.height = g.rows; tile.width = tile.height = cell;
    if (cell >= 6) { t.fillStyle = "rgba(255,255,255,.26)"; t.fillRect(0, 0, cell, e); t.fillStyle = "rgba(255,255,255,.1)"; t.fillRect(0, e, e, cell - e * 2); t.fillStyle = "rgba(0,0,0,.24)"; t.fillRect(0, cell - e, cell, e); t.fillRect(cell - e, 0, e, cell - e); }
    s = { c, x: own, img: own.createImageData(g.cols, g.rows), edge: flat ? null : x.createPattern(tile, "repeat"), cell };
    small.set(x, s);
  }
  const rgb = colors.map(hexToRgb), d = s.img.data;
  for (let i = 0; i < bits.length; i++) { const c = rgb[bits[i]]; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; }
  s.x.putImageData(s.img, 0, 0);
  x.imageSmoothingEnabled = false;
  x.drawImage(s.c, 0, 0, g.cols * cell, g.rows * cell);
  if (s.edge) { x.fillStyle = s.edge; x.fillRect(0, 0, g.cols * cell, g.rows * cell); }
}

/** A short word as a picture, cut to its letters, to be read like a logo. */
export function wordImage(word: string, font: string): Img | null {
  const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true })!;
  x.font = font.replace("%", "300");
  c.width = Math.ceil(x.measureText(word).width) + 120; c.height = 480;
  x.font = font.replace("%", "300"); x.textBaseline = "alphabetic"; x.fillText(word, 60, 350);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let l = c.width, r = -1, t = c.height, b = -1;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 127) { const p = i >> 2, u = p % c.width, v = (p / c.width) | 0; l = Math.min(l, u); r = Math.max(r, u); t = Math.min(t, v); b = Math.max(b, v); }
  if (r < l) return null;
  const w = r - l + 1, h = b - t + 1;
  return { w, h, rgba: x.getImageData(l, t, w, h).data };
}
