"use client";

import type { FontKey } from "@/lib/kit";
import { mockBackground, type BgStyle, type GradientLayer, type Layer, type Layout } from "@/lib/layout";

/** CSS variable that holds each kit font (set by next/font in the root layout). */
export const FONT_VAR: Record<FontKey, string> = { display: "--font-display", text: "--font-text", mono: "--font-jetbrains" };

export type Background = { imageUrl: string | null; palette: string[]; seed: number; style?: BgStyle };

/** Background layers for a layout: the generated image, or (mock mode) a seeded scene from the palette. */
export function backgroundLayers(l: Layout, bg: Background): Layer[] | "image" {
  if (!l.usesBackground) return [];
  if (bg.imageUrl) return "image";
  return mockBackground(bg.palette, l.width, l.height, bg.seed, bg.style);
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error(`could not load ${src.slice(0, 60)}`));
    img.src = src;
  });

function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/**
 * PNG export: draws the same layout plan on a canvas at the format's full pixel size. Text uses the page's own
 * fonts, so the download matches the preview.
 */
export type ExportOptions = { type?: "png" | "jpeg"; scale?: 1 | 2 };

export const layoutToPng = (l: Layout, logoSrc: string, bg: Background) => layoutToBlob(l, logoSrc, bg);

/** Draws the layout at its full size (or twice it) and encodes it as PNG or JPEG. */
export async function layoutToBlob(l: Layout, logoSrc: string, bg: Background, opts: ExportOptions = {}): Promise<Blob> {
  const scale = opts.scale ?? 1;
  const canvas = document.createElement("canvas");
  canvas.width = l.width * scale;
  canvas.height = l.height * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  const css = getComputedStyle(document.documentElement);
  const family = (f: FontKey) => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";

  const fill = (x: Extract<Layer, { type: "fill" }>) => {
    ctx.globalAlpha = x.opacity;
    ctx.fillStyle = x.color;
    ctx.beginPath();
    if (x.shape === "circle") ctx.ellipse(x.rect.x + x.rect.w / 2, x.rect.y + x.rect.h / 2, x.rect.w / 2, x.rect.h / 2, 0, 0, Math.PI * 2);
    else ctx.roundRect(x.rect.x, x.rect.y, x.rect.w, x.rect.h, x.radius);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  const gradient = (x: GradientLayer) => {
    const r = x.rect;
    if (x.dir === "r") {
      // An ellipse filling the rect, like SVG radialGradient in objectBoundingBox units.
      ctx.save();
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
      ctx.scale(r.w / 2, r.h / 2);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [o, a] of x.stops) rg.addColorStop(o, rgba(x.color, a));
      ctx.fillStyle = rg;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      return;
    }
    const g = x.dir === "x" ? ctx.createLinearGradient(r.x, 0, r.x + r.w, 0) : ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    for (const [o, a] of x.stops) g.addColorStop(o, rgba(x.color, a));
    ctx.fillStyle = g;
    ctx.fillRect(r.x, r.y, r.w, r.h);
  };
  const paint = (x: Layer) => (x.type === "fill" ? fill(x) : x.type === "gradient" ? gradient(x) : null);

  const back = backgroundLayers(l, bg);
  if (back === "image") {
    const img = await loadImage(bg.imageUrl!);
    // object-fit: cover, centred, as the SVG preview's xMidYMid slice.
    const s = Math.max(l.width / img.naturalWidth, l.height / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    ctx.drawImage(img, (l.width - w) / 2, (l.height - h) / 2, w, h);
  } else back.forEach(paint);

  const logo = await loadImage(logoSrc);
  for (const layer of l.layers) {
    if ("hidden" in layer && layer.hidden) continue;
    if (layer.type === "fill" || layer.type === "gradient") paint(layer);
    else if (layer.type === "logo") ctx.drawImage(logo, layer.rect.x, layer.rect.y, layer.rect.w, layer.rect.h);
    else if (layer.type === "text") {
      const b = layer.block;
      const font = `${b.weight} ${b.size}px ${family(b.font)}`;
      await document.fonts.load(font).catch(() => null);
      ctx.font = font;
      ctx.fillStyle = b.color;
      ctx.textAlign = b.anchor === "middle" ? "center" : "left";
      ctx.textBaseline = "alphabetic";
      if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${b.letterSpacing * b.size}px`;
      for (const line of b.lines) ctx.fillText(line.text, line.x, line.y);
    }
  }
  return new Promise((ok, fail) => canvas.toBlob((blob) => (blob ? ok(blob) : fail(new Error("canvas export failed"))), opts.type === "jpeg" ? "image/jpeg" : "image/png", 0.92));
}
