"use client";

import { logoPicture, logoShape } from "@/lib/cast";
import { contrast, type RGB } from "@/lib/color";
import type { Pixels } from "@/lib/game/link";
import type { FontKey } from "@/lib/kit";
import { openLogo } from "../play/piece";
import { FONT_VAR } from "../render";

type Px = Uint8ClampedArray<ArrayBuffer>;
const sheet = (w: number, h: number, ground?: string) => {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  if (ground) { ctx.fillStyle = ground; ctx.fillRect(0, 0, w, h); }
  return [c, ctx] as const;
};
const read = (ctx: CanvasRenderingContext2D, w: number, h: number) => ctx.getImageData(0, 0, w, h).data as Px;

/** The logo in the middle of a white sheet: its shape in black, or in color its own pixels (in `ink` when they are too pale to see on white). Null when it has no shape. */
export async function logoSide(logo: string | Pixels, color: boolean, ink: string, w: number, h: number): Promise<Px | null> {
  const src = await openLogo(logo), n = 1024, [mark, m] = sheet(n, n), k = (n * 0.96) / Math.max(src.w, src.h);
  m.drawImage(src.pic, (n - src.w * k) / 2, (n - src.h * k) / 2, src.w * k, src.h * k);
  const img = m.getImageData(0, 0, n, n), px = img.data, mask = logoShape(px, n);
  if (!mask) return null;
  let x0 = n, y0 = n, x1 = 0, y1 = 0, many = 0;
  const sum = [0, 0, 0];
  for (let i = 0; i < n * n; i++) {
    if (!mask[i]) { px[i * 4 + 3] = 0; continue; }
    const x = i % n, y = (i / n) | 0;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
    for (let c = 0; c < 3; c++) sum[c] += px[i * 4 + c];
    px[i * 4 + 3] = 255; many++;
  }
  m.putImageData(img, 0, 0);
  if (!color || contrast(sum.map((v) => v / many) as RGB, "#FFFFFF") < 1.8) { m.globalCompositeOperation = "source-in"; m.fillStyle = color ? ink : "#000000"; m.fillRect(0, 0, n, n); }
  const [, ctx] = sheet(w, h, "#FFFFFF"), z = Math.min((w * 0.78) / (x1 - x0), (h * 0.72) / (y1 - y0)), W = (x1 - x0) * z, H = (y1 - y0) * z;
  ctx.drawImage(mark, x0, y0, x1 - x0, y1 - y0, (w - W) / 2, (h - H) / 2, W, H);
  return read(ctx, w, h);
}

/** A message in white on black, broken into the lines that let it be largest. */
export async function wordSide(words: string, font: FontKey, w: number, h: number): Promise<Px> {
  const family = getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[font]).trim() || "sans-serif", face = (s: number) => `800 ${s}px ${family}`;
  await document.fonts.load(face(100), words).catch(() => {});
  const [, ctx] = sheet(w, h, "#000000"), parts = words.split(" ").filter(Boolean), wide = (s: string) => ctx.measureText(s).width;
  ctx.font = face(100);
  let best = { size: 0, lines: [] as string[] };
  // Every longest-line width a break could give is tried once: filling lines up to it gives the breaks for it.
  for (let i = 0; i < parts.length; i++) for (let j = i; j < parts.length; j++) {
    const most = wide(parts.slice(i, j + 1).join(" ")) + 0.01, lines: string[] = [];
    for (const p of parts) { const on = lines.at(-1); if (on !== undefined && wide(`${on} ${p}`) <= most) lines[lines.length - 1] = `${on} ${p}`; else lines.push(p); }
    const size = Math.min((w * 0.84 * 100) / Math.max(...lines.map(wide)), (h * 0.78) / (lines.length * 0.98));
    if (size > best.size) best = { size, lines };
  }
  ctx.font = face(best.size); ctx.fillStyle = "#FFFFFF"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const line = best.size * 0.98, top = (h - line * best.lines.length) / 2;
  best.lines.forEach((s, i) => ctx.fillText(s, w / 2, top + line * i + best.size * 0.84));
  return read(ctx, w, h);
}

/** An uploaded picture on white or black: one with see-through parts is shown whole with a margin, any other fills the sheet. */
export async function pictureSide(src: string, ground: "#FFFFFF" | "#000000", w: number, h: number): Promise<Px> {
  const pic = await logoPicture(src), pw = pic.naturalWidth || 512, ph = pic.naturalHeight || 512, [, t] = sheet(64, 64);
  t.drawImage(pic, 0, 0, 64, 64);
  const px = read(t, 64, 64);
  let clear = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 128) clear++;
  const k = clear > 40 ? Math.min((w * 0.78) / pw, (h * 0.78) / ph) : Math.max(w / pw, h / ph), [, ctx] = sheet(w, h, ground);
  ctx.drawImage(pic, (w - pw * k) / 2, (h - ph * k) / 2, pw * k, ph * k);
  return read(ctx, w, h);
}
