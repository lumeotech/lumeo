"use client";

import type { CastSurface } from "@/lib/cast";
import { isDeviceKey, nearDevice } from "@/lib/design/devices";
import type { Shot } from "@/lib/shot";
import type { FontKey } from "@/lib/kit";
import { mockBackground, qrModule, type BgStyle, type Fx, type GradientLayer, type Layer, type Layout } from "@/lib/layout";
import { qrFor, qrRuns } from "@/lib/qr";
import type { Frame, LayerPose } from "@/lib/motion";
import { drawnText, isRtl, trackingFor, withScriptFallback } from "@/lib/scripts";
import { loadScriptFonts } from "./script-fonts";

/** CSS variable that holds each kit font (set by next/font in the root layout). */
export const FONT_VAR: Record<FontKey, string> = { display: "--font-display", text: "--font-text", mono: "--font-jetbrains" };

/** `scene` is the GPU picture as it came, when imageUrl is that picture in the kit's colors: a video moves light across it. `cast` is the picture of a solid object, the cast logo or a product shot, and what it is made of: a video moves it. */
export type Background = { imageUrl: string | null; palette: string[]; seed: number; style?: BgStyle; scene?: string | null; cast?: { url: string; surface: CastSurface | Shot } | null };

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

/** Images and fonts a layout needs, loaded once and reused for every frame. */
type Picture = HTMLImageElement | HTMLCanvasElement;
/** `scene` draws the GPU scene for time t and says whether it is still moving. */
export type Assets = { logo: HTMLImageElement; bgImage: Picture | null; family: (f: FontKey) => string; images?: Map<string, Picture>; scene?: (t: number) => boolean };
const sizeOf = (p: Picture) => ("naturalWidth" in p ? [p.naturalWidth, p.naturalHeight] : [p.width, p.height]);

/** `scale`: the export's pixels per layout pixel, so a brand material is drawn sharp at that size. */
export async function loadAssets(l: Layout, logoSrc: string, bg: Background, scale = 1): Promise<Assets> {
  const css = getComputedStyle(document.documentElement);
  const family = (f: FontKey) => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
  const srcs = [...new Set(l.layers.flatMap((x) => (x.type === "image" && !x.src.startsWith("material:") ? [x.src] : [])))];
  // Brand materials (Design) are drawn by code, loaded only when a layout has one.
  const materials = l.layers.some((x) => x.type === "image" && x.src.startsWith("material:"))
    ? import("./design/material-render").then((m) => m.materialPictures(l, logoSrc, scale))
    : Promise.resolve(new Map<string, HTMLCanvasElement>());
  const [logo, bgImage, pics] = await Promise.all([
    loadImage(logoSrc),
    l.usesBackground && bg.imageUrl ? loadImage(bg.imageUrl) : Promise.resolve(null),
    Promise.all(srcs.map((s) => loadImage(s).then((img) => [s, img] as const).catch(() => null))),
  ]);
  const images = new Map<string, Picture>([...pics.filter((p): p is readonly [string, HTMLImageElement] => !!p), ...(await materials)]);
  // The words themselves go with each load, so the slices that draw them (extended Latin, a Noto script) are in.
  const texts = l.layers.flatMap((x) => (x.type === "text" ? [x.block.lines.map((ln) => ln.text).join(" ")] : []));
  await loadScriptFonts(texts);
  for (const x of l.layers) if (x.type === "text") await document.fonts.load(blockFont(x.block, family), x.block.lines.map((ln) => ln.text).join(" ") || " ").catch(() => null);
  return { logo, bgImage, family, images };
}

/** The canvas font of a text block: the kit face, then the Noto family its script needs (update 34). */
export const blockFont = (b: Extract<Layer, { type: "text" }>["block"], family: (f: FontKey) => string) =>
  `${b.weight} ${b.size}px ${withScriptFallback(family(b.font), b.lines.map((ln) => ln.text).join(" "))}`;

const centre = (r: { x: number; y: number; w: number; h: number }) => [r.x + r.w / 2, r.y + r.h / 2] as const;

/**
 * Draws one layout on a canvas context in layout pixels (the caller scales the context). With a motion frame, each
 * layer is drawn at its pose; without one, the still layout is drawn exactly as planned.
 */
export function drawLayout(ctx: CanvasRenderingContext2D, l: Layout, a: Assets, bg: Background, frame?: Frame) {
  /** A left-to-right sweep of colors across [x0, x1] (the kit's accent into extra). */
  const sweepOf = (colors: string[], x0: number, x1: number) => {
    const g = ctx.createLinearGradient(x0, 0, Math.max(x1, x0 + 1), 0);
    colors.forEach((c, i) => g.addColorStop(colors.length > 1 ? i / (colors.length - 1) : 0, c));
    return g;
  };
  /** Runs draw() turned about the effect's pivot, casting its shadow, then strokes outline() (update 37). */
  const withFx = (fx: Fx | undefined, draw: () => void, outline?: () => void) => {
    if (!fx) return draw();
    ctx.save();
    const r = fx.rotate;
    if (r?.deg) { ctx.translate(r.cx, r.cy); ctx.rotate((r.deg * Math.PI) / 180); ctx.translate(-r.cx, -r.cy); }
    if (fx.shadow) {
      // Shadow sizes are in device pixels, outside the transform: scale them with the context (zoom, 2x export).
      const m = ctx.getTransform(), k = Math.hypot(m.a, m.b);
      ctx.shadowColor = rgba(fx.shadow.color, fx.shadow.alpha);
      ctx.shadowBlur = fx.shadow.blur * k;
      ctx.shadowOffsetY = fx.shadow.dy * k;
    }
    draw();
    ctx.shadowColor = "transparent";
    if (fx.stroke && outline) {
      ctx.globalAlpha = fx.stroke.opacity;
      ctx.strokeStyle = fx.stroke.color;
      ctx.lineWidth = fx.stroke.width;
      outline();
    }
    ctx.restore();
  };
  const fillPath = (x: Extract<Layer, { type: "fill" }>) => {
    ctx.beginPath();
    if (x.shape === "circle") ctx.ellipse(x.rect.x + x.rect.w / 2, x.rect.y + x.rect.h / 2, x.rect.w / 2, x.rect.h / 2, 0, 0, Math.PI * 2);
    else ctx.roundRect(x.rect.x, x.rect.y, x.rect.w, x.rect.h, x.radius);
  };
  const fill = (x: Extract<Layer, { type: "fill" }>) => {
    const base = ctx.globalAlpha;
    withFx(x.fx, () => {
      ctx.globalAlpha = base * x.opacity;
      ctx.fillStyle = x.sweep ? sweepOf(x.sweep, x.rect.x, x.rect.x + x.rect.w) : x.color;
      fillPath(x);
      ctx.fill();
    }, () => { ctx.globalAlpha *= base; fillPath(x); ctx.stroke(); });
  };
  const gradient = (x: GradientLayer) => withFx(x.fx, () => gradientFill(x));
  const gradientFill = (x: GradientLayer) => {
    const r = x.rect;
    if (x.dir === "r") {
      // An ellipse filling the rect, like SVG radialGradient in objectBoundingBox units.
      ctx.save();
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
      ctx.scale(r.w / 2, r.h / 2);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [o, al] of x.stops) rg.addColorStop(o, rgba(x.color, al));
      ctx.fillStyle = rg;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      return;
    }
    const g = x.dir === "x" ? ctx.createLinearGradient(r.x, 0, r.x + r.w, 0) : ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    for (const [o, al] of x.stops) g.addColorStop(o, rgba(x.color, al));
    ctx.fillStyle = g;
    ctx.fillRect(r.x, r.y, r.w, r.h);
  };
  const drawPath = (layer: Extract<Layer, { type: "path" }>) => {
    const shape = new Path2D(layer.d), base = ctx.globalAlpha;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (layer.fill) { ctx.globalAlpha = base * layer.opacity * layer.fillOpacity; ctx.fillStyle = layer.fill; ctx.fill(shape); }
    if (layer.stroke && layer.strokeWidth > 0) { ctx.globalAlpha = base * layer.opacity; ctx.strokeStyle = layer.stroke; ctx.lineWidth = layer.strokeWidth; ctx.stroke(shape); }
    ctx.restore();
  };
  /** A logo pattern's tile: the whole mark contain-fit in its square cell, turned and mirrored about the centre. */
  const drawMark = (x: Layer) => {
    if (x.type !== "logo" || !x.mark) return;
    const r = x.rect, img = a.logo, nw = img.naturalWidth || 1, nh = img.naturalHeight || 1, k = Math.min(r.w / nw, r.h / nh);
    ctx.globalAlpha *= x.mark.opacity;
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.rotate((x.mark.turn * Math.PI) / 2);
    ctx.scale(x.mark.flip ? -1 : 1, 1);
    ctx.drawImage(img, (-nw * k) / 2, (-nh * k) / 2, nw * k, nh * k);
  };
  // Backgrounds are fills, gradients, (grid, halftone) paths and the tiles of a logo pattern.
  const paint = (x: Layer) => (x.type === "fill" ? fill(x) : x.type === "gradient" ? gradient(x) : x.type === "path" ? drawPath(x) : x.type === "logo" ? drawMark(x) : null);
  /** Runs draw() with a pose applied: alpha, offset, scale about (cx, cy), and a wipe across [x0, x0 + w]. */
  const posed = (p: LayerPose | undefined, cx: number, cy: number, wipe: [number, number] | null, draw: () => void) => {
    if (!p) return draw();
    if (p.alpha <= 0 || p.wipe <= 0) return;
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.translate(p.dx + cx, p.dy + cy);
    ctx.scale(p.scale, p.scale);
    ctx.translate(-cx, -cy);
    if (wipe && p.wipe < 1) {
      ctx.beginPath();
      ctx.rect(wipe[0], 0, wipe[1] * p.wipe, l.height);
      ctx.clip();
    }
    draw();
    ctx.restore();
  };

  // Background, with the slow drift of a motion frame.
  ctx.save();
  if (frame) {
    ctx.translate(l.width / 2 + frame.bg.dx, l.height / 2 + frame.bg.dy);
    ctx.scale(frame.bg.scale, frame.bg.scale);
    ctx.translate(-l.width / 2, -l.height / 2);
  }
  const back = backgroundLayers(l, bg);
  if (back === "image" && a.bgImage) {
    // object-fit: cover, centred, as the SVG preview's xMidYMid slice.
    const img = a.bgImage, [iw, ih] = sizeOf(img);
    const s = Math.max(l.width / iw, l.height / ih);
    const w = iw * s, h = ih * s;
    ctx.drawImage(img, (l.width - w) / 2, (l.height - h) / 2, w, h);
  } else if (back !== "image") back.forEach((x) => { ctx.save(); paint(x); ctx.restore(); });
  ctx.restore();

  l.layers.forEach((layer, i) => {
    if ("hidden" in layer && layer.hidden) return;
    const p = frame?.layers[i];
    const wipe = frame?.wipeLayers && layer.type !== "text" && "rect" in layer ? ([layer.rect.x, layer.rect.w] as [number, number]) : null;
    if (layer.type === "fill" || layer.type === "gradient") {
      const [cx, cy] = centre(layer.rect);
      posed(p, cx, cy, wipe, () => { ctx.save(); paint(layer); ctx.restore(); });
    } else if (layer.type === "image") {
      const img = a.images?.get(layer.src) ?? nearDevice(a.images, layer.src);
      if (!img) return;
      const [cx, cy] = centre(layer.rect);
      posed(p, cx, cy, wipe, () => {
        // Saved like a fill, so the picture's opacity (the grain's 0.14) does not carry over to the layers above it.
        ctx.save();
        // object-fit: cover inside the rect, clipped to its rounded corners.
        const [iw, ih] = sizeOf(img), r = layer.rect, s = Math.max(r.w / iw, r.h / ih);
        const w = iw * s, h = ih * s;
        const base = ctx.globalAlpha;
        const outline = () => { ctx.globalAlpha *= base; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, layer.radius); ctx.stroke(); };
        withFx(layer.fx, () => {
          ctx.globalAlpha = base * layer.opacity;
          // A device casts the shadow of its own outline.
          if (isDeviceKey(layer.src)) { ctx.drawImage(img, r.x, r.y, r.w, r.h); return; }
          // The shadow is cast by the picture's own rounded rect, before the clip that would cut it off.
          if (layer.fx?.shadow) { ctx.fillStyle = layer.fx.shadow.color; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, layer.radius); ctx.fill(); ctx.shadowColor = "transparent"; }
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(r.x, r.y, r.w, r.h, layer.radius);
          ctx.clip();
          ctx.drawImage(img, r.x + (r.w - w) / 2, r.y + (r.h - h) / 2, w, h);
          ctx.restore();
        }, outline);
        ctx.restore();
      });
    } else if (layer.type === "path") {
      const [cx, cy] = centre(layer.rect);
      posed(p, cx, cy, wipe, () => drawPath(layer));
    } else if (layer.type === "logo") {
      const [cx, cy] = centre(layer.rect);
      posed(p, cx, cy, wipe, () => { if (layer.mark) { ctx.save(); drawMark(layer); ctx.restore(); } else ctx.drawImage(a.logo, layer.rect.x, layer.rect.y, layer.rect.w, layer.rect.h); });
    } else if (layer.type === "qr") {
      // The tile and its modules on whole pixels (the tile is a whole number of modules), so the code stays sharp.
      const [cx, cy] = centre(layer.rect);
      const r = layer.rect, m = qrModule(layer);
      posed(p, cx, cy, null, () => {
        ctx.fillStyle = layer.light;
        ctx.beginPath();
        ctx.roundRect(r.x, r.y, r.w, r.h, m);
        ctx.fill();
        ctx.fillStyle = layer.dark;
        for (const [x, y, w] of qrRuns(qrFor(layer.data))) ctx.fillRect(r.x + x * m, r.y + y * m, w * m, m);
      });
    } else if (layer.type === "text") {
      const b = layer.block;
      ctx.save();
      const turn = layer.fx?.rotate;
      if (turn?.deg) { ctx.translate(turn.cx, turn.cy); ctx.rotate((turn.deg * Math.PI) / 180); ctx.translate(-turn.cx, -turn.cy); }
      ctx.font = blockFont(b, a.family);
      ctx.fillStyle = b.color;
      if (b.sweep) {
        // One sweep across the whole block, as CSS background-clip: text over the widest line.
        const spans = b.lines.map((ln) => { const w = ctx.measureText(ln.text).width; const x0 = b.anchor === "middle" ? ln.x - w / 2 : b.dir === "rtl" ? b.box.x + b.box.w - w : ln.x; return [x0, x0 + w]; });
        ctx.fillStyle = sweepOf(b.sweep, Math.min(...spans.map((q) => q[0])), Math.max(...spans.map((q) => q[1])));
      }
      // Right to left (update 34): an Arabic line runs rtl; a block of an rtl composition sits flush right in its box.
      const flushRight = b.dir === "rtl" && b.anchor === "start";
      ctx.textAlign = b.anchor === "middle" ? "center" : flushRight ? "right" : "left";
      ctx.textBaseline = "alphabetic";
      b.lines.forEach((line, j) => {
        ctx.direction = isRtl(line.text) ? "rtl" : "ltr";
        if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${trackingFor(line.text, b.letterSpacing) * b.size}px`;
        const text = drawnText(line.text), w = ctx.measureText(text).width;
        const x = flushRight ? b.box.x + b.box.w : line.x;
        const x0 = b.anchor === "middle" ? x - w / 2 : flushRight ? x - w : x;
        posed(frame?.lines[i]?.[j], x0 + w / 2, line.y - b.size * 0.35, [x0 - b.size * 0.1, w + b.size * 0.2], () => ctx.fillText(text, x, line.y));
      });
      ctx.restore();
    }
  });
}

/** Draws the layout at its full size (or twice it) and encodes it as PNG or JPEG. */
export async function layoutToBlob(l: Layout, logoSrc: string, bg: Background, opts: ExportOptions = {}): Promise<Blob> {
  const scale = opts.scale ?? 1;
  const canvas = document.createElement("canvas");
  canvas.width = l.width * scale;
  canvas.height = l.height * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  drawLayout(ctx, l, await loadAssets(l, logoSrc, bg, scale), bg);
  return new Promise((ok, fail) => canvas.toBlob((blob) => (blob ? ok(blob) : fail(new Error("canvas export failed"))), opts.type === "jpeg" ? "image/jpeg" : "image/png", 0.92));
}
