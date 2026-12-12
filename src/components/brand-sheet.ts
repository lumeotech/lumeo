"use client";

import { brandSheet, jpegPdf } from "@/lib/brand-sheet";
import type { FontKey, Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import { markPattern, PATTERN_LABEL, PATTERN_PRESETS } from "@/lib/pattern";
import { drawLayout, FONT_VAR, loadAssets, type Background } from "./render";

const family = (f: FontKey) => getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";

const canvasOf = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
};

/** A layout drawn into `r` of the canvas, clipped to it (the sheet's swatches and applications). */
async function scene(ctx: CanvasRenderingContext2D, l: Layout, r: { x: number; y: number; w: number; h: number }, logo: string, bg: Background, radius = 10) {
  const assets = await loadAssets(l, logo, bg);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, radius);
  ctx.clip();
  ctx.translate(r.x, r.y);
  ctx.scale(r.w / l.width, r.h / l.height);
  drawLayout(ctx, l, assets, bg);
  ctx.restore();
}

const loadLogo = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error("could not load the logo")); i.src = src; });

/** The brand sheet on a canvas at its full size (2400 × 1700). */
export async function drawBrandSheet(kit: Kit, seed = 1): Promise<HTMLCanvasElement> {
  const p = brandSheet(kit, seed);
  const [canvas, ctx] = canvasOf(p.width, p.height);
  ctx.fillStyle = p.ground;
  ctx.fillRect(0, 0, p.width, p.height);
  for (const b of p.boxes) {
    ctx.globalAlpha = b.alpha;
    ctx.beginPath();
    ctx.roundRect(b.rect.x, b.rect.y, b.rect.w, b.rect.h, b.radius);
    if (b.stroke) { ctx.strokeStyle = b.color; ctx.lineWidth = 2; ctx.stroke(); } else { ctx.fillStyle = b.color; ctx.fill(); }
  }
  for (const x of p.lines) {
    ctx.globalAlpha = x.alpha;
    ctx.strokeStyle = x.color;
    ctx.lineWidth = x.width;
    ctx.setLineDash(x.dash ? [x.dash, x.dash * 0.7] : []);
    ctx.beginPath();
    ctx.moveTo(x.x1, x.y1);
    ctx.lineTo(x.x2, x.y2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  const logo = await loadLogo(kit.logo.src);
  // The logo whole, in a rect of its own proportions: never redrawn.
  for (const r of p.logos) ctx.drawImage(logo, r.x, r.y, r.w, r.h);
  for (const s of p.scenes) await scene(ctx, s.layout, s.rect, kit.logo.src, { imageUrl: null, palette: s.palette, seed, style: s.style ?? undefined });
  for (const t of p.texts) {
    const font = `${t.weight} ${t.size}px ${family(t.font)}`;
    await document.fonts.load(font, t.text).catch(() => null);
    ctx.font = font;
    ctx.globalAlpha = t.alpha;
    ctx.fillStyle = t.color;
    ctx.textAlign = t.anchor === "middle" ? "center" : t.anchor === "end" ? "right" : "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
  return canvas;
}

/** The four pattern presets at full strength, two by two on a 1920 × 1080 page, each labelled. */
export async function drawPatternSheet(kit: Kit, seed = 1): Promise<HTMLCanvasElement> {
  const W = 1920, H = 1080, g = 24, w = (W - 3 * g) / 2, h = (H - 3 * g) / 2;
  const pal = kit.colors.map((c) => c.value.toUpperCase());
  const ink = kit.colors.find((c) => c.role === "text")?.value ?? "#FFFFFF";
  const [canvas, ctx] = canvasOf(W, H);
  ctx.fillStyle = pal[0];
  ctx.fillRect(0, 0, W, H);
  for (const [i, p] of PATTERN_PRESETS.entries()) {
    const r = { x: g + (i % 2) * (w + g), y: g + Math.floor(i / 2) * (h + g), w, h };
    const l: Layout = { id: p, variant: "mark", format: "post-16x9", width: w, height: h, ground: pal[0], usesBackground: false, layers: markPattern(pal, w, h, seed + i, p, false), safe: { x: 0, y: 0, w, h }, logoClear: { x: 0, y: 0, w: 0, h: 0 }, checks: [], pass: true };
    await scene(ctx, l, r, kit.logo.src, { imageUrl: null, palette: pal, seed }, 16);
    const font = `500 20px ${family("mono")}`;
    await document.fonts.load(font).catch(() => null);
    ctx.font = font;
    const label = PATTERN_LABEL[p].toUpperCase(), tw = ctx.measureText(label).width;
    ctx.fillStyle = pal[0];
    ctx.beginPath();
    ctx.roundRect(r.x + 20, r.y + r.h - 64, tw + 36, 44, 22);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.textBaseline = "middle";
    ctx.fillText(label, r.x + 38, r.y + r.h - 41);
  }
  return canvas;
}

const blobOf = (c: HTMLCanvasElement, type: "image/png" | "image/jpeg") =>
  new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("canvas export failed"))), type, 0.92));

export const brandSheetPng = async (kit: Kit) => blobOf(await drawBrandSheet(kit), "image/png");
export const patternPng = async (kit: Kit) => blobOf(await drawPatternSheet(kit), "image/png");

/** The sheet as a one-page PDF (the sheet as a JPEG, 16 × 11.3 in at 150 dpi). */
export async function brandSheetPdf(kit: Kit): Promise<Blob> {
  const c = await drawBrandSheet(kit);
  const jpeg = new Uint8Array(await (await blobOf(c, "image/jpeg")).arrayBuffer());
  return new Blob([jpegPdf(jpeg, c.width, c.height).buffer as ArrayBuffer], { type: "application/pdf" });
}
