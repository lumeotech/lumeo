"use client";

import { contrast } from "@/lib/color";

/**
 * What hangs in the world, drawn on flat canvases from the kit alone: three posters, the name in the display font, and
 * the tagline as a long band. Nothing comes from a server, so a world opened from a link looks the same as its maker's.
 */

export type Brand = { name: string; line: string; colors: string[]; logo: CanvasImageSource & { width: number; height: number }; scene: HTMLCanvasElement | null; display: string; body: string };

type Ctx = CanvasRenderingContext2D;
const sheet = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return { c, g: c.getContext("2d")! }; };
/** The kit color that reads best on `ground`. */
export const inkOn = (ground: string, colors: string[]) => [...colors, "#FFFFFF", "#0B0A0A"].reduce((best, c) => (contrast(c, ground) > contrast(best, ground) ? c : best));

function logo(g: Ctx, b: Brand, cx: number, cy: number, box: number) {
  const k = box / Math.max(b.logo.width, b.logo.height, 1);
  g.imageSmoothingQuality = "high";
  g.drawImage(b.logo, cx - (b.logo.width * k) / 2, cy - (b.logo.height * k) / 2, b.logo.width * k, b.logo.height * k);
}
/** The largest size up to `size` at which `text` fits in `most` pixels. */
function fit(g: Ctx, text: string, font: (px: number) => string, size: number, most: number) {
  g.font = font(size);
  const w = g.measureText(text).width;
  if (w > most) g.font = font((size * most) / w);
}
function wrap(g: Ctx, text: string, most: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) { const last = lines[lines.length - 1]; if (last !== undefined && g.measureText(`${last} ${word}`).width <= most) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
  return lines;
}

const W = 640, H = 960;

/** The kit's scene with the logo and the name. */
function scenePoster(b: Brand) {
  const { c, g } = sheet(W, H), [ground] = b.colors;
  g.fillStyle = ground; g.fillRect(0, 0, W, H);
  if (b.scene) { const k = Math.max(W / b.scene.width, H / b.scene.height); g.drawImage(b.scene, (W - b.scene.width * k) / 2, (H - b.scene.height * k) / 2, b.scene.width * k, b.scene.height * k); }
  logo(g, b, W / 2, H * 0.42, W * 0.5);
  g.fillStyle = inkOn(ground, b.colors.slice(1)); g.textAlign = "center"; g.textBaseline = "alphabetic";
  fit(g, b.name, (px) => `800 ${px}px ${b.display}`, 104, W - 96);
  g.fillText(b.name, W / 2, H - 92);
  return c;
}

/** The tagline set big on the accent. */
function linePoster(b: Brand) {
  const { c, g } = sheet(W, H), ground = b.colors[1], ink = inkOn(ground, [b.colors[0], b.colors[2]]);
  g.fillStyle = ground; g.fillRect(0, 0, W, H);
  logo(g, b, 104, 104, 112);
  const words = b.line || b.name;
  g.fillStyle = ink; g.textAlign = "left"; g.textBaseline = "alphabetic";
  let size = 108, lines: string[] = [];
  for (; size > 40; size -= 6) { g.font = `800 ${size}px ${b.display}`; lines = wrap(g, words, W - 112); if (lines.length * size * 1.02 <= H * 0.56 && lines.every((l) => g.measureText(l).width <= W - 112)) break; }
  lines.forEach((l, i) => g.fillText(l, 56, H - 120 - (lines.length - 1 - i) * size * 1.02));
  g.font = `600 26px ${b.body}`; g.fillText(b.name.toUpperCase(), 56, H - 56);
  return c;
}

/** The palette as hard-edged bands, with a type specimen. */
function palettePoster(b: Brand) {
  const { c, g } = sheet(W, H), [ground] = b.colors, band = (H * 0.5) / b.colors.length;
  g.fillStyle = ground; g.fillRect(0, 0, W, H);
  b.colors.forEach((col, i) => {
    g.fillStyle = col; g.fillRect(0, H * 0.5 + i * band, W, band + 1);
    g.fillStyle = inkOn(col, b.colors); g.font = `500 24px ${b.body}`; g.textAlign = "right"; g.fillText(col.toUpperCase(), W - 40, H * 0.5 + (i + 1) * band - 22);
  });
  g.fillStyle = inkOn(ground, b.colors.slice(1)); g.textAlign = "left";
  g.font = `800 260px ${b.display}`; g.fillText("Aa", 40, H * 0.36);
  fit(g, b.name, (px) => `700 ${px}px ${b.display}`, 48, W - 80); g.fillText(b.name, 44, H * 0.45);
  return c;
}

export const posters = (b: Brand) => [scenePoster(b), linePoster(b), palettePoster(b)];

/** The name as a sign: the display font on a see-through ground, `ink` colored. */
export function nameSign(b: Brand, ink: string) {
  const { c, g } = sheet(2048, 320);
  g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
  fit(g, b.name, (px) => `800 ${px}px ${b.display}`, 240, 1960);
  g.fillText(b.name, 1024, 170);
  return c;
}

/** The tagline (or the name) repeated along a band, for a ring or a banner. `times`: how often it repeats across. */
export function band(b: Brand, ground: string, ink: string, times: number) {
  const { c, g } = sheet(4096, 256), words = (b.line || b.name).toUpperCase(), cell = 4096 / times;
  g.fillStyle = ground; g.fillRect(0, 0, 4096, 256);
  g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
  fit(g, words, (px) => `800 ${px}px ${b.display}`, 150, cell - 160);
  for (let i = 0; i < times; i++) {
    g.fillText(words, cell * (i + 0.5), 134);
    // A square mark between repeats, hard-edged.
    g.fillRect(cell * (i + 1) - 14, 114, 28, 28);
  }
  return c;
}
