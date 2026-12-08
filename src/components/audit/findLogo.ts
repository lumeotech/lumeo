"use client";

import { grey, LOGO_MIN, matchTemplate, type LogoHit, type Px } from "@/lib/audit";
import type { Box } from "@/lib/figure-read";
import type { Kit } from "@/lib/kit";

/**
 * Looks for the kit logo on an image, in this browser: the image shrunk to 240 px on its long side, the logo drawn on
 * the kit's ground at seven sizes (5 to 28 % of the short side), and the best shape match kept when it is sure enough
 * and not just a letter of the text. "Where detectable": a recolored or tiny logo can be missed.
 */

const SIZES = [0.05, 0.07, 0.09, 0.12, 0.16, 0.21, 0.28];
const SMALL = 240;
const logos = new Map<string, Promise<HTMLImageElement>>();

function loadLogo(src: string) {
  let p = logos.get(src);
  if (!p) {
    p = new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error("logo")); i.src = src; });
    p.catch(() => logos.delete(src));
    logos.set(src, p);
  }
  return p;
}

function shrink(src: CanvasImageSource, w: number, h: number, k: number): Px {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return { data: ctx.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height };
}

export async function findLogo(image: CanvasImageSource, width: number, height: number, kit: Kit, text: Box[]): Promise<LogoHit | null> {
  let logo: HTMLImageElement;
  try { logo = await loadLogo(kit.logo.src); } catch { return null; }
  const k = SMALL / Math.max(width, height);
  const small = shrink(image, width, height, k);
  const g = grey(small);
  const ground = kit.colors[0]?.value ?? "#000000";
  const short = Math.min(small.width, small.height);
  const aspect = kit.logo.aspect || logo.naturalWidth / Math.max(1, logo.naturalHeight) || 1;
  let best: LogoHit | null = null;
  for (const s of SIZES) {
    const th = Math.round(short * s), tw = Math.round(th * aspect);
    if (th < 7 || tw < 7 || tw > small.width || th > small.height) continue;
    const c = document.createElement("canvas");
    c.width = tw; c.height = th;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, tw, th);
    ctx.drawImage(logo, 0, 0, tw, th);
    const tpl = grey({ data: ctx.getImageData(0, 0, tw, th).data, width: tw, height: th });
    const hit = matchTemplate(g, small.width, small.height, tpl, tw, th);
    if (hit.score < LOGO_MIN || (best && hit.score <= best.score)) continue;
    const box = { x0: hit.x / k, y0: hit.y / k, x1: (hit.x + tw) / k, y1: (hit.y + th) / k };
    const a = (box.x1 - box.x0) * (box.y1 - box.y0);
    // A letter or word of the text is not the logo.
    const onText = text.some((t) => Math.max(0, Math.min(t.x1, box.x1) - Math.max(t.x0, box.x0)) * Math.max(0, Math.min(t.y1, box.y1) - Math.max(t.y0, box.y0)) > a * 0.4);
    if (!onText) best = { box, score: hit.score };
    await new Promise((r) => setTimeout(r, 0)); // let the page breathe between sizes
  }
  return best;
}
