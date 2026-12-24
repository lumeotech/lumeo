"use client";

import type { Img } from "@/lib/embroider";
import { againstItself } from "@/lib/hidden";
import type { FontKey } from "@/lib/kit";
import { FONT_VAR } from "../render";

export type Picture = { px: Uint32Array<ArrayBuffer>; w: number; h: number; repeat: number };

const sheet = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d", { willReadFrequently: true })!] as const; };

/** A short word in the kit's display face, as a logo of its own. */
export async function wordImage(word: string, font: FontKey): Promise<Img | null> {
  const family = getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[font]).trim() || "sans-serif", face = `900 240px ${family}`;
  await document.fonts.load(face).catch(() => {});
  const [, m] = sheet(1, 1);
  m.font = face;
  const box = m.measureText(word), l = Math.ceil(box.actualBoundingBoxLeft), up = Math.ceil(box.actualBoundingBoxAscent), w = l + Math.ceil(box.actualBoundingBoxRight), h = up + Math.ceil(box.actualBoundingBoxDescent);
  if (w < 2 || h < 2) return null;
  const [, ctx] = sheet(w, h);
  ctx.font = face; ctx.fillText(word, l, up);
  return { w, h, rgba: ctx.getImageData(0, 0, w, h).data };
}

/** The picture itself, with two dots one repeat apart when asked: looked through, two dots become three. */
export function paintPicture(p: Picture, dots: boolean): HTMLCanvasElement {
  const [c, ctx] = sheet(p.w, p.h);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(p.px.buffer), p.w, p.h), 0, 0);
  if (dots) for (const x of [p.w / 2 - p.repeat / 2, p.w / 2 + p.repeat / 2]) for (const [r, fill] of [[25, "#FFFFFF"], [18, "#0B0B0E"]] as const) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, 48, r, 0, Math.PI * 2); ctx.fill(); }
  return c;
}

/** Everything but the parts that do not match a copy of the picture moved by its own repeat, as a dark cover. The logo is not looked at. */
export function coverOf(p: Picture): HTMLCanvasElement {
  const a = againstItself(p.px, p.w, p.h, p.repeat), [c, ctx] = sheet(a.w, a.h), px = ctx.createImageData(a.w, a.h);
  a.off.forEach((v, i) => { px.data[i * 4] = 9; px.data[i * 4 + 1] = 9; px.data[i * 4 + 2] = 12; px.data[i * 4 + 3] = Math.max(0, Math.min(1, (60 - v) / 30 + 0.5)) * 246; });
  ctx.putImageData(px, 0, 0);
  return c;
}

/** `part` 0 to 1: the picture and a copy of it slide apart, showing only where they differ, until they are one repeat apart; from 1 to 2 the parts that match go dark and the rest shows as it is in the picture. */
export function paintReveal(ctx: CanvasRenderingContext2D, pic: HTMLCanvasElement, cover: HTMLCanvasElement, p: Picture, part: number) {
  const k = Math.min(1, part), s = p.repeat * k * k * (3 - 2 * k);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(pic, 0, 0);
  if (part <= 0) return;
  if (part < 2) {
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, p.w, p.h);
    ctx.drawImage(pic, s / 2, 0);
    ctx.globalCompositeOperation = "difference"; ctx.drawImage(pic, -s / 2, 0);
    ctx.globalCompositeOperation = "source-over";
  }
  if (part > 1) {
    ctx.globalAlpha = Math.min(1, part - 1);
    ctx.drawImage(pic, 0, 0);
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(cover, 0, 0, p.w, p.h);
    ctx.globalAlpha = 1;
  }
}
