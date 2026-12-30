"use client";

import { logoShape } from "@/lib/cast";
import type { Pixels } from "@/lib/game/link";
import { openLogo } from "./play/piece";

const board = (n: number) => { const c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; return [c, x] as const; };

/**
 * The logo for print, its longer side up to `side` pixels, margins left out: drawn afresh from its file, so a vector stays sharp
 * on paper. A logo on a solid plate loses the plate. Null when nothing is left.
 */
export async function printLogo(logo: string | Pixels, side = 2400): Promise<HTMLCanvasElement | null> {
  const src = await openLogo(logo), n = 1024, k = (n * 0.92) / Math.max(src.w, src.h), [small, s] = board(n), ox = (n - src.w * k) / 2, oy = (n - src.h * k) / 2;
  s.drawImage(src.pic, ox, oy, src.w * k, src.h * k);
  const img = s.getImageData(0, 0, n, n), mask = logoShape(img.data, n);
  if (!mask) return null;
  let x0 = n, y0 = n, x1 = -1, y1 = -1, ink = 0, cut = 0;
  for (let i = 0; i < n * n; i++) {
    if (img.data[i * 4 + 3] >= 128) { ink++; if (!mask[i]) cut++; }
    if (!mask[i] || img.data[i * 4 + 3] < 128) { img.data[i * 4 + 3] = 0; continue; }
    const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < x0) return null;
  // A pixel of room, so a soft edge is not cut.
  x0--; y0--; x1++; y1++;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, z = side / Math.max(w, h), c = document.createElement("canvas"), x = c.getContext("2d")!;
  c.width = Math.round(w * z); c.height = Math.round(h * z); x.imageSmoothingQuality = "high";
  x.drawImage(src.pic, (ox - x0) * z, (oy - y0) * z, src.w * k * z, src.h * k * z);
  if (cut > ink * 0.01) { s.putImageData(img, 0, 0); x.globalCompositeOperation = "destination-in"; x.drawImage(small, -x0 * z, -y0 * z, n * z, n * z); }
  return c;
}
