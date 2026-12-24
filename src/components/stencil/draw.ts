"use client";

import { logoShape } from "@/lib/cast";
import type { FontKey } from "@/lib/kit";
import { BRIDGE_MM, cutBox, MARGIN_MM, stencilFor, type BridgeWidth, type StencilWall } from "@/lib/stencil";
import { traceMask, type Loop } from "@/lib/neon";
import { paintWall } from "../neon/draw";
import { FONT_VAR } from "../render";

export type Cut = { mask: Uint8Array; w: number; h: number };

const sheet = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d", { willReadFrequently: true })!] as const;
};

/** A mask cropped to what it covers. */
function crop(m: Uint8Array, w: number, h: number): Cut | null {
  const b = cutBox(m, w, h);
  if (!b.w) return null;
  const out = new Uint8Array(b.w * b.h);
  for (let y = 0; y < b.h; y++) out.set(m.subarray((b.y + y) * w + b.x, (b.y + y) * w + b.x + b.w), y * b.w);
  return { mask: out, w: b.w, h: b.h };
}

async function wordMask(word: string, font: FontKey, width: number, most: number): Promise<Cut | null> {
  const family = getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[font]).trim() || "sans-serif";
  await document.fonts.load(`800 200px ${family}`).catch(() => {});
  const draw = (size: number) => {
    const [, m] = sheet(1, 1);
    m.font = `800 ${size}px ${family}`;
    const w = Math.ceil(m.measureText(word).width + size * 0.4), h = Math.ceil(size * 1.6), [c, ctx] = sheet(w, h);
    ctx.font = m.font; ctx.textBaseline = "middle"; ctx.fillText(word, size * 0.2, h / 2);
    const px = ctx.getImageData(0, 0, w, h).data;
    c.width = 0;
    return crop(Uint8Array.from({ length: w * h }, (_, i) => (px[i * 4 + 3] > 127 ? 1 : 0)), w, h);
  };
  const first = draw(200);
  if (!first) return null;
  return draw(200 * Math.min(width / first.w, most / first.h));
}

/** The logo's shape and the word under it as one cut mask, or null when there is nothing to cut. */
export async function cutMask(logo: { pic: CanvasImageSource; w: number; h: number } | null, word: string, font: FontKey): Promise<Cut | null> {
  let art: Cut | null = null;
  if (logo) {
    const n = 1024, [c, ctx] = sheet(n, n), k = (n * 0.8) / Math.max(logo.w, logo.h, 1);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(logo.pic, (n - logo.w * k) / 2, (n - logo.h * k) / 2, logo.w * k, logo.h * k);
    const shape = logoShape(ctx.getImageData(0, 0, n, n).data, n);
    c.width = 0;
    art = shape && crop(shape, n, n);
  }
  const text = word.trim() ? await wordMask(word.trim(), font, art ? art.w * 0.92 : 560, art ? art.h * 0.4 : 220) : null;
  if (!art && !text) return null;
  const pad = 4, gap = art && text ? Math.round(art.h * 0.12) : 0, W = Math.max(art?.w ?? 0, text?.w ?? 0) + pad * 2, H = (art?.h ?? 0) + gap + (text?.h ?? 0) + pad * 2;
  const mask = new Uint8Array(W * H);
  let top = pad;
  for (const part of [art, text]) {
    if (!part) continue;
    const left = Math.round((W - part.w) / 2);
    for (let y = 0; y < part.h; y++) mask.set(part.mask.subarray(y * part.w, (y + 1) * part.w), (top + y) * W + left);
    top += part.h + gap;
  }
  return { mask, w: W, h: H };
}

/** The stencil at a width, with the art as it was (before bridges) traced the same way for the plan view. */
export function buildStencil(cut: Cut, widthCm: number, bridge: BridgeWidth) {
  const s = stencilFor(cut.mask, cut.w, cut.h, widthCm * 10, BRIDGE_MM[bridge]);
  const art = traceMask(cut.mask, cut.w, cut.h).map((l) => l.map((p) => ({ x: (p.x - s.box.x) * s.mmPx + MARGIN_MM, y: (p.y - s.box.y) * s.mmPx + MARGIN_MM })));
  return { ...s, art };
}
export type Built = ReturnType<typeof buildStencil>;

const pathOf = (loops: Loop[], k: number, ox: number, oy: number) => {
  const p = new Path2D();
  for (const l of loops) { l.forEach((q, i) => (i ? p.lineTo(q.x * k + ox, q.y * k + oy) : p.moveTo(q.x * k + ox, q.y * k + oy))); p.closePath(); }
  return p;
};
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * The stencil sprayed on a wall at its real size: bricks 65 mm high, cast concrete panels. The paint takes the wall's
 * texture, has a soft overspray halo and a scatter of droplets along its edges.
 */
export function paintSpray(ctx: CanvasRenderingContext2D, b: Built, wall: StencilWall, color: string, W: number, H: number) {
  const span = Math.max(b.sheet.w * 2.3, (b.sheet.h * 2.3 * W) / H, 520), k = W / span;
  paintWall(ctx, wall, W, H, 12.5 * k);
  // The light falls from the top left: a little darker towards the far corner.
  const shade = ctx.createLinearGradient(0, 0, W, H);
  shade.addColorStop(0, "rgba(255,248,235,0.10)"); shade.addColorStop(1, "rgba(0,0,0,0.28)");
  ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
  const ox = (W - b.sheet.w * k) / 2, oy = (H - b.sheet.h * k) / 2, path = pathOf(b.loops, k, ox, oy);
  const [paint, p] = sheet(W, H);
  const halo = Math.max(1.5, 2.2 * k);
  p.fillStyle = color;
  p.filter = `blur(${halo}px)`; // shortcut: Safari before 18 ignores canvas filters, so its halo is plain; fine for a preview
  p.globalAlpha = 0.5; p.fill(path);
  p.filter = "none";
  // Droplets where the halo is thin: the spray that got past the stencil's edge.
  const x0 = Math.max(0, Math.floor(ox)), y0 = Math.max(0, Math.floor(oy)), x1 = Math.min(W, Math.ceil(ox + b.sheet.w * k)), y1 = Math.min(H, Math.ceil(oy + b.sheet.h * k));
  if (x1 > x0 && y1 > y0) {
    const a = p.getImageData(x0, y0, x1 - x0, y1 - y0).data, step = Math.max(2, Math.round(Math.min(W, H) / 360));
    p.globalAlpha = 0.7;
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
      const al = a[((y - y0) * (x1 - x0) + (x - x0)) * 4 + 3] / 255, r = hash(x, y);
      if (al > 0.04 && al < 0.45 && r < 0.22) { p.beginPath(); p.arc(x + hash(y, x) * step, y + r * step * 4, Math.max(0.6, hash(x + 1, y) * 1.3 * Math.max(1, k * 0.5)), 0, Math.PI * 2); p.fill(); }
    }
  }
  p.globalAlpha = 1; p.fill(path);
  // The wall shows through the paint.
  p.globalCompositeOperation = "source-atop"; p.globalAlpha = 0.24; p.drawImage(ctx.canvas, 0, 0);
  ctx.globalAlpha = 0.95; ctx.drawImage(paint, 0, 0); ctx.globalAlpha = 1;
  paint.width = 0;
}

/** The cut plan: the sheet, the cuts in ink and the bridges Lumeo added in orange, each ringed so a thin one still shows. */
export function paintPlan(ctx: CanvasRenderingContext2D, b: Built, W: number, H: number) {
  ctx.fillStyle = "#0d0d10"; ctx.fillRect(0, 0, W, H);
  const k = Math.min((W * 0.86) / b.sheet.w, (H * 0.86) / b.sheet.h), ox = (W - b.sheet.w * k) / 2, oy = (H - b.sheet.h * k) / 2;
  ctx.fillStyle = "#F3EFE6"; ctx.fillRect(ox, oy, b.sheet.w * k, b.sheet.h * k);
  ctx.save();
  ctx.clip(pathOf(b.art, k, ox, oy), "evenodd");
  ctx.fillStyle = "#FF7A1A"; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  ctx.fillStyle = "#17171C"; ctx.fill(pathOf(b.loops, k, ox, oy));
  ctx.strokeStyle = "#FF7A1A"; ctx.lineWidth = Math.max(1.5, W / 700);
  for (const br of b.stencil.bridges) {
    const x = ((br.a.x + br.b.x) / 2 - b.box.x) * b.mmPx + MARGIN_MM, y = ((br.a.y + br.b.y) / 2 - b.box.y) * b.mmPx + MARGIN_MM;
    ctx.beginPath(); ctx.arc(x * k + ox, y * k + oy, Math.max(9, W / 70), 0, Math.PI * 2); ctx.stroke();
  }
}
