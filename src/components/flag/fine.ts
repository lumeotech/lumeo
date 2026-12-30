"use client";

import { logoShape } from "@/lib/cast";
import type { Img } from "@/lib/embroider";
import { FINER } from "@/lib/flag-print";
import type { Pixels } from "@/lib/game/link";
import { openLogo } from "../play/piece";

/**
 * The same cut-out as `logoImage`, with `FINER` times as many pixels: a print is looked at from close up. Null for a
 * logo cut from a solid plate, whose edge is only known in the small picture.
 */
export async function fineLogo(logo: string | Pixels): Promise<Img | null> {
  const src = await openLogo(logo), n = 768, k = (n * 0.92) / Math.max(src.w, src.h);
  const at = (f: number) => {
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!; c.width = c.height = n * f; g.imageSmoothingQuality = "high";
    g.drawImage(src.pic, ((n - src.w * k) / 2) * f, ((n - src.h * k) / 2) * f, src.w * k * f, src.h * k * f);
    return g;
  };
  const data = at(1).getImageData(0, 0, n, n).data, mask = logoShape(data, n);
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (let i = 0; i < n * n; i++) {
    if (data[i * 4 + 3] < 128) continue;
    if (!mask?.[i]) return null;
    const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < x0) return null;
  const w = (x1 - x0 + 1) * FINER, h = (y1 - y0 + 1) * FINER;
  return { w, h, rgba: at(FINER).getImageData(x0 * FINER, y0 * FINER, w, h).data };
}
