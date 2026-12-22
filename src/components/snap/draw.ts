"use client";

import { hexToRgb, rgbToHex, type RGB } from "@/lib/color";
import type { FontKey } from "@/lib/kit";
import { onAccent, type Pairing, type Shape, type SnapPalette } from "@/lib/snap";
import { FONT_VAR } from "../render";

/** Everything here is drawn on canvases in this browser; the photo is never uploaded. */

export const sheet = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; };

export async function fontsFor(p: Pairing) {
  const css = getComputedStyle(document.documentElement), family = (f: FontKey) => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
  const display = family(p.display), body = family(p.body);
  await Promise.all([document.fonts.load(`800 100px ${display}`), document.fonts.load(`500 40px ${body}`)]).catch(() => {});
  return { display, body };
}

const shade = (hex: string, to: number, k: number) => rgbToHex(hexToRgb(hex).map((v) => v + (to - v) * k) as RGB);

/** A glossy face: a lit top, the color, a darker foot and one hard highlight band, so a flat shape reads as polished. */
function gloss(ctx: CanvasRenderingContext2D, hex: string, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.35, y + h);
  g.addColorStop(0, shade(hex, 255, 0.55));
  g.addColorStop(0.3, hex);
  g.addColorStop(0.46, hex);
  g.addColorStop(0.47, shade(hex, 255, 0.28));
  g.addColorStop(0.53, shade(hex, 255, 0.28));
  g.addColorStop(0.54, hex);
  g.addColorStop(1, shade(hex, 0, 0.45));
  return g;
}

/** A shape from the photo as a crisp stamp, `side` px square: the mask smoothed up, cut at half, painted glossy. */
export function stamp(s: Shape, hex: string, side: number): HTMLCanvasElement {
  const [m, mc] = sheet(s.w + 2, s.h + 2), img = mc.createImageData(s.w + 2, s.h + 2);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) img.data[((y + 1) * (s.w + 2) + x + 1) * 4 + 3] = s.mask[y * s.w + x] * 255;
  mc.putImageData(img, 0, 0);
  const [c, ctx] = sheet(side, side), k = (side * 0.86) / Math.max(s.w, s.h), w = (s.w + 2) * k, h = (s.h + 2) * k, x = (side - w) / 2, y = (side - h) / 2;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  // A blur before the cut rounds off the photo pixels the mask was read at; the cut keeps the edge hard.
  ctx.filter = `blur(${(k * 0.7).toFixed(1)}px)`;
  ctx.drawImage(m, x, y, w, h);
  ctx.filter = "none";
  const px = ctx.getImageData(0, 0, side, side);
  for (let i = 3; i < px.data.length; i += 4) px.data[i] = px.data[i] >= 128 ? 255 : 0;
  ctx.putImageData(px, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = gloss(ctx, hex, x, y, w, h);
  ctx.fillRect(0, 0, side, side);
  return c;
}

/** The pattern: the photo's shapes on the ground in a staggered grid, turned half a turn on every other row. */
export function drawPattern(ctx: CanvasRenderingContext2D, x0: number, y0: number, W: number, H: number, p: SnapPalette, stamps: HTMLCanvasElement[], cell: number, ground = p.ground) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, W, H); ctx.clip();
  ctx.fillStyle = ground; ctx.fillRect(x0, y0, W, H);
  const size = cell * 0.78;
  for (let row = -1, y = y0 - cell / 2; y < y0 + H + cell; row++, y += cell) {
    for (let col = -1, x = x0 - cell + (row % 2 ? cell / 2 : 0); x < x0 + W + cell; col++, x += cell) {
      const s = stamps[(row + col + 2) % stamps.length];
      ctx.save();
      ctx.translate(x + cell / 2, y + cell / 2);
      if (row % 2) ctx.rotate(Math.PI);
      ctx.drawImage(s, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** The kit's starter mark: the name's first letter on a glossy accent disc. A PNG, since a kit's logo is a picture. */
export function letterMark(name: string, p: SnapPalette, display: string): string {
  const S = 256, [c, ctx] = sheet(S, S);
  ctx.fillStyle = gloss(ctx, p.accent, 0, 0, S, S);
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = onAccent(p);
  ctx.font = `800 ${S * 0.6}px ${display}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const ch = [...(name.trim() || "S")][0].toUpperCase(), m = ctx.measureText(ch);
  ctx.fillText(ch, S / 2, S / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  return c.toDataURL("image/png");
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}

function fitFont(ctx: CanvasRenderingContext2D, lines: string[], weight: number, family: string, start: number, maxW: number) {
  let size = start;
  for (; size > 24; size -= 4) { ctx.font = `${weight} ${size}px ${family}`; if (lines.every((l) => ctx.measureText(l).width <= maxW)) break; }
  return size;
}

/** A first post in the new kit, 1600 x 900: the mark and name, a two-line headline, a line of body, a button, and the pattern. */
export function drawPost(ctx: CanvasRenderingContext2D, p: SnapPalette, pair: Pairing, fonts: { display: string; body: string }, name: string, mark: HTMLImageElement | null, stamps: HTMLCanvasElement[]) {
  const W = 1600, H = 900, pad = 88;
  ctx.fillStyle = p.ground; ctx.fillRect(0, 0, W, H);
  const px = 960, inset = 40;
  ctx.save();
  roundRect(ctx, px, inset, W - px - inset, H - inset * 2, 36); ctx.clip();
  drawPattern(ctx, px, inset, W - px - inset, H - inset * 2, p, stamps, 150, shade(p.ground, p.dark ? 255 : 0, 0.07));
  ctx.restore();

  if (mark) ctx.drawImage(mark, pad, pad, 64, 64);
  ctx.fillStyle = p.text; ctx.textBaseline = "middle"; ctx.textAlign = "left";
  ctx.font = `700 34px ${fonts.display}`;
  ctx.fillText(name, pad + 84, pad + 33);

  const maxW = px - pad * 2, size = fitFont(ctx, pair.lines, 800, fonts.display, 132, maxW), lh = size * 1.02;
  ctx.font = `800 ${size}px ${fonts.display}`; ctx.textBaseline = "alphabetic";
  const top = 430 - lh / 2;
  ctx.fillStyle = p.text; ctx.fillText(pair.lines[0], pad, top);
  ctx.fillStyle = p.accent; ctx.fillText(pair.lines[1], pad, top + lh);

  const body = "A whole kit from one photo, made with Lumeo.";
  ctx.font = `500 ${fitFont(ctx, [body], 500, fonts.body, 32, maxW)}px ${fonts.body}`; ctx.fillStyle = p.text;
  ctx.fillText(body, pad, top + lh + 76);

  const label = "See more", bh = 76;
  ctx.font = `700 30px ${fonts.body}`;
  const bw = ctx.measureText(label).width + 80, by = H - pad - bh;
  ctx.fillStyle = gloss(ctx, p.accent, pad, by, bw, bh);
  roundRect(ctx, pad, by, bw, bh, bh / 2); ctx.fill();
  ctx.fillStyle = onAccent(p); ctx.textBaseline = "middle"; ctx.textAlign = "center";
  ctx.fillText(label, pad + bw / 2, by + bh / 2 + 1);
}

export const pngOf = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
