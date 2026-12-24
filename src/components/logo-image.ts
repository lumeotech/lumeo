"use client";

import { logoShape } from "@/lib/cast";
import type { Img } from "@/lib/embroider";
import type { Pixels } from "@/lib/game/link";
import { openLogo } from "./play/piece";

/**
 * The logo cut out the way /print and /cast do it (a mark on a solid plate loses the plate), on a square big enough
 * for 0.1 mm stitches, with its empty margins left out.
 */
export async function logoImage(logo: string | Pixels): Promise<Img | null> {
  const src = await openLogo(logo), n = 768, c = document.createElement("canvas"), ctx = c.getContext("2d", { willReadFrequently: true })!, k = (n * 0.92) / Math.max(src.w, src.h);
  c.width = c.height = n;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src.pic, (n - src.w * k) / 2, (n - src.h * k) / 2, src.w * k, src.h * k);
  const data = ctx.getImageData(0, 0, n, n).data, mask = logoShape(data, n);
  if (!mask) return null;
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (let i = 0; i < n * n; i++) {
    data[i * 4 + 3] = mask[i] && data[i * 4 + 3] >= 128 ? 255 : 0;
    if (data[i * 4 + 3]) { const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  if (x1 < x0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) rgba.set(data.subarray(((y + y0) * n + x0) * 4, ((y + y0) * n + x0 + w) * 4), y * w * 4);
  return { w, h, rgba };
}
