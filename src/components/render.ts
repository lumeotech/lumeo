"use client";

import type { FontKey } from "@/lib/kit";
import { mockBackground, type Layer, type Layout } from "@/lib/layout";

/** CSS variable that holds each kit font (set by next/font in the root layout). */
export const FONT_VAR: Record<FontKey, string> = { display: "--font-display", text: "--font-text", mono: "--font-mono" };

/** Background layers for a layout: the generated image, or (mock mode) seeded shapes from the palette. */
export function backgroundLayers(l: Layout, bg: { imageUrl: string | null; palette: string[]; seed: number }): Layer[] | "image" {
  if (!l.usesBackground) return [];
  if (bg.imageUrl) return "image";
  return mockBackground(bg.palette, l.width, l.height, bg.seed);
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error(`could not load ${src.slice(0, 60)}`));
    img.src = src;
  });

/**
 * PNG export: draws the same layout plan on a canvas at the format's full pixel size. Text uses the page's own
 * fonts, so the download matches the preview.
 */
export async function layoutToPng(l: Layout, logoSrc: string, bg: { imageUrl: string | null; palette: string[]; seed: number }): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = l.width;
  canvas.height = l.height;
  const ctx = canvas.getContext("2d")!;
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

  const back = backgroundLayers(l, bg);
  if (back === "image") {
    const img = await loadImage(bg.imageUrl!);
    // object-fit: cover, centred, as the SVG preview's xMidYMid slice.
    const s = Math.max(l.width / img.naturalWidth, l.height / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    ctx.drawImage(img, (l.width - w) / 2, (l.height - h) / 2, w, h);
  } else back.forEach((x) => x.type === "fill" && fill(x));

  const logo = await loadImage(logoSrc);
  for (const layer of l.layers) {
    if (layer.type === "fill") fill(layer);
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
  return new Promise((ok, fail) => canvas.toBlob((blob) => (blob ? ok(blob) : fail(new Error("canvas export failed"))), "image/png"));
}
