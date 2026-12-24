"use client";

import { logoShape } from "@/lib/cast";
import { hexToRgb, rgbToHex } from "@/lib/color";
import { neonColors } from "@/lib/neon";
import { floatAt, turnAt, viewLayout } from "@/lib/pyramid";

/**
 * The hologram drawn with the 2D canvas. The logo's shape is cut once into three pictures: its glossy face in the
 * kit's colors, its back, and the color of its edge. A frame turns the logo for each of the four views (a coin standing
 * on its edge, with the edge drawn as thin layers), adds the light that slides across the face, and places the four
 * copies around the center of a black screen.
 */

export type PyramidKit = { name: string; logo: string; colors: string[] };
export type Pieces = { face: HTMLCanvasElement; back: HTMLCanvasElement; edge: HTMLCanvasElement; tmp: HTMLCanvasElement; sprite: HTMLCanvasElement };

const N = 512;
const sheet = (w: number, h = w) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; };
const mix = (a: string, b: string, k: number) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * k) as [number, number, number]); };

/** The logo cut from its file, in the kit's colors; null when it has no shape. */
export function cutPieces(pic: CanvasImageSource, w: number, h: number, palette: string[]): Pieces | null {
  const [m, mc] = sheet(N), k = (N * 0.8) / Math.max(w, h, 1);
  mc.imageSmoothingQuality = "high";
  mc.drawImage(pic, (N - w * k) / 2, (N - h * k) / 2, w * k, h * k);
  const px = mc.getImageData(0, 0, N, N), shape = logoShape(px.data, N);
  if (!shape) return null;
  // The shape as a white mask.
  for (let i = 0; i < N * N; i++) { px.data[i * 4] = px.data[i * 4 + 1] = px.data[i * 4 + 2] = 255; px.data[i * 4 + 3] = shape[i] ? 255 : 0; }
  mc.putImageData(px, 0, 0);

  const { logo: a, words: b } = neonColors(palette);
  const paint = (fill: (ctx: CanvasRenderingContext2D) => void) => {
    const [c, ctx] = sheet(N);
    fill(ctx);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(m, 0, 0);
    return c;
  };
  const face = paint((ctx) => {
    const g = ctx.createLinearGradient(N * 0.1, N * 0.05, N * 0.9, N * 0.95);
    g.addColorStop(0, mix(a, "#FFFFFF", 0.35)); g.addColorStop(0.45, a); g.addColorStop(1, b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, N, N);
    // A hard horizon of reflected light across the top third: the gloss.
    ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.fillRect(0, 0, N, N * 0.42);
  });
  const back = paint((ctx) => { const g = ctx.createLinearGradient(0, 0, N, N); g.addColorStop(0, mix(b, "#000000", 0.35)); g.addColorStop(1, mix(a, "#000000", 0.5)); ctx.fillStyle = g; ctx.fillRect(0, 0, N, N); });
  const edge = paint((ctx) => { ctx.fillStyle = mix(a, "#000000", 0.55); ctx.fillRect(0, 0, N, N); });
  return { face, back, edge, tmp: sheet(N)[0], sprite: sheet(N)[0] };
}

export function closePieces(p: Pieces | null) { if (p) for (const c of Object.values(p)) c.width = c.height = 0; }

/** The logo turned `turn` radians about its upright axis, into `p.sprite` (N × N). */
function turnLogo(p: Pieces, turn: number) {
  const ctx = p.sprite.getContext("2d")!, cos = Math.cos(turn), sin = Math.sin(turn), depth = N * 0.06, layers = 12;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, N, N);
  const put = (pic: HTMLCanvasElement, z: number) => {
    // A point (x, z) of the logo lands at x·cos + z·sin across the screen.
    ctx.setTransform(Math.sign(cos || 1) * Math.max(0.015, Math.abs(cos)), 0, 0, 1, N / 2 + z * sin, 0);
    ctx.drawImage(pic, -N / 2, 0);
  };
  const front = cos >= 0, near = front ? depth / 2 : -depth / 2;
  put(front ? p.back : p.face, -near);
  for (let i = 1; i < layers; i++) put(p.edge, -near + (2 * near * i) / layers);
  // The light on the near face slides across it as the logo turns.
  const t = p.tmp.getContext("2d")!, at = N * (0.5 - 0.9 * sin);
  t.globalCompositeOperation = "copy"; t.drawImage(front ? p.face : p.back, 0, 0);
  t.globalCompositeOperation = "source-atop";
  const g = t.createLinearGradient(at - N * 0.25, 0, at + N * 0.25, N * 0.5);
  g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.48, "rgba(255,255,255,0.55)"); g.addColorStop(0.52, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  t.fillStyle = g; t.fillRect(0, 0, N, N);
  put(p.tmp, near);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/**
 * One frame of the loop at `t` seconds on a W × H canvas: black, the four copies around the center, each mirrored so
 * its reflection in the plastic reads the right way round, and a faint square where the pyramid's small end goes.
 */
export function drawHologram(ctx: CanvasRenderingContext2D, p: Pieces, W: number, H: number, t: number, calm = false) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  const views = viewLayout(W, H), gap = Math.hypot(views[0].x - W / 2, views[0].y - H / 2) - views[0].side / 2;
  ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.lineWidth = Math.max(1, gap * 0.025);
  ctx.strokeRect(W / 2 - gap * 0.5, H / 2 - gap * 0.5, gap, gap);
  ctx.imageSmoothingQuality = "high";
  views.forEach((v, k) => {
    turnLogo(p, turnAt(t, k, calm));
    const s = v.side / 0.8 / 1.08; // the sprite holds the logo at 80% of its side; a little room for the float and the edge
    ctx.setTransform(1, 0, 0, 1, v.x, v.y);
    ctx.rotate(v.angle);
    ctx.scale(1, -1);
    ctx.translate(0, -floatAt(t, calm) * v.side);
    ctx.drawImage(p.sprite, -s / 2, -s / 2, s, s);
  });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
