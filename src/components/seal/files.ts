"use client";

import type { Point } from "@/lib/seal";
import { encode } from "../video";
import { OPEN, openShow, PRESS, type Sealed } from "./show";

/** The letter as files, on a stage of their own that is finer than the one on the page. */
const FPS = 60, SHEEN = 1, W = 1920, H = 1080;
/** `more`: how many times larger it is drawn before it is brought down to size, so that sharp highlights stay smooth. */
function set(sealed: Sealed, w: number, h: number, more: number) {
  const big = document.createElement("canvas"), c = document.createElement("canvas"), x = c.getContext("2d")!, show = openShow(big, { grid: 640, shade: 1280 });
  c.width = w; c.height = h; x.imageSmoothingQuality = "high"; show.size(Math.round(w * more), Math.round(h * more)); show.wear(sealed); show.settle();
  return { c, show, copy() { x.clearRect(0, 0, w, h); x.drawImage(big, 0, 0, w, h); } };
}
const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));

export async function picture(sealed: Sealed): Promise<Blob> {
  const { c, show, copy } = set(sealed, W, H, 2);
  try { show.draw(); copy(); return await png(c); } finally { show.close(); }
}
export async function sealOnly(sealed: Sealed): Promise<Blob> {
  const { c, show, copy } = set(sealed, 1200, 1200, 2);
  try { show.drawAlone(); copy(); return await png(c); } finally { show.close(); }
}
/** Poured, pressed, broken at `at`, and the letter for as long as it takes to read. */
export async function video(sealed: Sealed, at: Point, words: number, onProgress: (p: number) => void) {
  const { c, show, copy } = set(sealed, W, H, 1.5), snapAt = PRESS + SHEEN, seconds = snapAt + OPEN + Math.min(8, Math.max(2.4, 1.2 + words * 0.24));
  let next = 0; show.press();
  try {
    return await encode(c, seconds, (t) => {
      for (const i = Math.round(t * FPS); next < i; next++) { if (next === Math.round(PRESS * FPS)) show.greet(); if (next === Math.round(snapAt * FPS)) { show.snap(at); show.settle(); } show.step(1 / FPS); }
      show.draw(); copy();
    }, onProgress, null, FPS, 14_000_000);
  } finally { show.close(); }
}
