"use client";

import { logoPicture } from "@/lib/cast";
import type { Pixels } from "@/lib/game/link";
import { N, pieceOf, type Piece } from "@/lib/game/shape";

type Source = { pic: CanvasImageSource; w: number; h: number };

/** A logo from the kit (a file of this browser or this site), or from the pixels a link carried. */
export async function openLogo(from: string | Pixels): Promise<Source> {
  if (typeof from === "string") { const pic = await logoPicture(from); return { pic, w: pic.naturalWidth || 512, h: pic.naturalHeight || 512 }; }
  const pic = document.createElement("canvas");
  pic.width = from.w; pic.height = from.h;
  pic.getContext("2d")!.putImageData(new ImageData(from.rgba, from.w, from.h), 0, 0);
  return { pic, w: from.w, h: from.h };
}

/** The logo's own pixels with its longer side `side` long, empty margins left out: what a link carries. */
export function logoPixels({ pic, w, h }: Source, side: number): Pixels {
  const draw = (box: { x: number; y: number; w: number; h: number }, W: number, H: number) => {
    const c = document.createElement("canvas"), k = Math.min(W / box.w, H / box.h);
    c.width = W; c.height = H;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(pic, -box.x * k, -box.y * k, w * k, h * k);
    return ctx.getImageData(0, 0, W, H).data;
  };
  const S = 256, k = S / Math.max(w, h), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), px = draw({ x: 0, y: 0, w, h }, W, H);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let i = 0; i < W * H; i++) if (px[i * 4 + 3] > 8) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
  const box = x1 > x0 ? { x: x0 / k, y: y0 / k, w: (x1 - x0) / k, h: (y1 - y0) / k } : { x: 0, y: 0, w, h }, z = side / Math.max(box.w, box.h), a = Math.max(1, Math.round(box.w * z)), b = Math.max(1, Math.round(box.h * z));
  return { w: a, h: b, rgba: draw(box, a, b) };
}

/** The game piece and its colors. A logo with nothing to cut out (all but empty) stands on a disc in the kit's accent. */
export function makePiece(src: Source, accent: string): { piece: Piece; ink: HTMLCanvasElement } {
  const n = 1024, cut = document.createElement("canvas"), ctx = cut.getContext("2d", { willReadFrequently: true })!, k = (n * 0.8) / Math.max(src.w, src.h);
  cut.width = cut.height = n;
  ctx.imageSmoothingQuality = "high";
  const paint = () => ctx.drawImage(src.pic, (n - src.w * k) / 2, (n - src.h * k) / 2, src.w * k, src.h * k);
  paint();
  let piece = pieceOf(ctx.getImageData(0, 0, n, n).data, n);
  if (!piece) {
    ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(n / 2, n / 2, n * 0.4, 0, Math.PI * 2); ctx.fill();
    piece = pieceOf(ctx.getImageData(0, 0, n, n).data, n)!;
    paint();
  }
  const ink = document.createElement("canvas");
  ink.width = ink.height = N;
  const c = piece.crop, out = ink.getContext("2d")!;
  out.imageSmoothingQuality = "high";
  out.drawImage(cut, (-c.x * N) / c.side, (-c.y * N) / c.side, (n * N) / c.side, (n * N) / c.side);
  return { piece, ink };
}
