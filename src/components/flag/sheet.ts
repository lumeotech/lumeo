"use client";

import { contrast } from "@/lib/color";
import type { FlagDesign } from "@/lib/flag";
import { HEADER, layersOf, RING, type Art } from "@/lib/flag-print";

export { HEADER };

/** One color out of a logo: its shape filled with `ink`. */
function inOne(logo: CanvasImageSource, w: number, h: number, ink: string) {
  const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h);
  const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(logo, 0, 0, c.width, c.height);
  g.globalCompositeOperation = "source-in"; g.fillStyle = ink; g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** The flat flag as it is printed, `long` pixels on its longer side. `sewn` adds the header, its rings and the seams. */
export function drawFlag(d: FlagDesign, logo: CanvasImageSource | Art | null, long: number, sewn = true): HTMLCanvasElement {
  const c = document.createElement("canvas"), k = long / Math.max(d.w, d.h), g = c.getContext("2d")!;
  c.width = Math.round(d.w * k); c.height = Math.round(d.h * k); g.scale(k, k); g.imageSmoothingQuality = "high";
  g.fillStyle = d.field; g.fillRect(0, 0, d.w, d.h);
  for (const b of d.bands) { g.fillStyle = b.color; g.fillRect(b.x, b.y, b.w, b.h); }
  const { x, y, w, h } = d.logo;
  if (logo && "shapes" in logo) {
    g.save(); g.translate(x, y); g.scale(w / logo.w, h / logo.h); g.lineJoin = "round";
    for (const { d: path, color, line } of layersOf(d, logo)) { const p = new Path2D(path); g.fillStyle = g.strokeStyle = color; g.fill(p, "evenodd"); if (line) { g.lineWidth = line; g.stroke(p); } }
    g.restore();
  } else if (logo) g.drawImage(d.ink ? inOne(logo, w * k, h * k, d.ink) : logo, x, y, w, h);
  if (!sewn) return c;
  // Two rows of stitches run round the edge, where the cloth is folded over.
  const thread = contrast(d.field, "#FFFFFF") > contrast(d.field, "#000000") ? "rgba(255,255,255,.3)" : "rgba(0,0,0,.26)";
  g.strokeStyle = thread; g.lineWidth = 0.0022; g.setLineDash([0.0085, 0.0045]);
  for (const e of [0.012, 0.022]) { g.beginPath(); g.moveTo(HEADER, e); g.lineTo(d.w - e, e); g.lineTo(d.w - e, d.h - e); g.lineTo(HEADER, d.h - e); g.stroke(); }
  g.setLineDash([]);
  g.fillStyle = "#F4F1EA"; g.fillRect(0, 0, HEADER, d.h);
  g.fillStyle = "rgba(0,0,0,.16)"; g.fillRect(HEADER - 0.0015, 0, 0.0015, d.h);
  for (const at of [RING.y, d.h - RING.y]) { g.fillStyle = "#C79A3C"; g.beginPath(); g.arc(RING.x, at, RING.r, 0, 7); g.fill(); g.fillStyle = "#3A2A12"; g.beginPath(); g.arc(RING.x, at, RING.r * 0.5, 0, 7); g.fill(); }
  return c;
}
