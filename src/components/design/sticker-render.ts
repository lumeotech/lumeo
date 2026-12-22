"use client";

import { surfaceSrc } from "@/lib/background";
import { openCast } from "@/lib/cast";
import { kitPalette } from "@/lib/design/flatten";
import { castBack, type CastLook } from "@/lib/design/materials";
import { paintHex } from "@/lib/design/model";
import { STICKER_PX, STICKER_SECONDS, STICKER_SIDE, TELEGRAM, animatedWebp, stickerBox, stickerPose, type Sticker, type StickerFile } from "@/lib/design/sticker";
import type { Kit, LogoInk } from "@/lib/kit";
import { logoInk } from "@/lib/palette-extract";
import { encodeGif } from "./gif-render";

/** Draws the logo sticker at any time of its loop, and makes its three files in this browser. */
export type StickerArt = { seconds: number; /** The flat logo's colors, read from its pixels when the kit has none. */ ink?: LogoInk; draw: (ctx: CanvasRenderingContext2D, t: number) => void; close: () => void };

const canvasOf = (side: number) => { const c = document.createElement("canvas"); c.width = c.height = side; return c.getContext("2d")!; };

const pixelsOf = (n: number, draw: (ctx: CanvasRenderingContext2D) => void) => { const ctx = canvasOf(n); draw(ctx); return ctx.getImageData(0, 0, n, n).data; };

/** The box around everything drawn on a square of `n` pixels, or null when nothing shows. */
function boundsOf(n: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const px = pixelsOf(n, draw);
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (let i = 0; i < n * n; i++) if (px[i * 4 + 3] > 8) { const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export async function openSticker(kit: Kit, kind: Sticker, side = STICKER_SIDE, look: CastLook = "holo"): Promise<StickerArt> {
  if (!kit.logo.src) throw new Error("Add a logo to this kit first.");
  const seconds = STICKER_SECONDS[kind];
  if (kind === "turn") {
    // Rendered at twice the size and cut to where the logo is at any point of its turn, so it fills the square.
    const cast = await openCast(kit.logo.src, { src: surfaceSrc(look), look, back: castBack(27) }, kitPalette(kit), side * 2, 0.62, true);
    const n = 128, seen = boundsOf(n, (ctx) => { for (let i = -4; i <= 4; i++) { cast.draw(i / 4); ctx.drawImage(cast.canvas, 0, 0, n, n); } }) ?? { x: 0, y: 0, w: n, h: n };
    const reach = Math.max(n / 2 - seen.x, n / 2 - seen.y, seen.x + seen.w - n / 2, seen.y + seen.h - n / 2);
    const cut = (Math.min(n / 2, reach * 1.04) / n) * 2 * cast.canvas.width, at = (cast.canvas.width - cut) / 2;
    return {
      seconds, close: cast.close,
      draw: (ctx, t) => {
        cast.draw(stickerPose(kind, t).turn);
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(cast.canvas, at, at, cut, cut, 0, 0, ctx.canvas.width, ctx.canvas.height);
      },
    };
  }

  const img = new Image();
  img.src = kit.logo.src;
  await img.decode();
  // The logo's empty margins are left out, so its visible part fills the square.
  const n = 256, h = n / Math.max(1, kit.logo.aspect), w = h * kit.logo.aspect, seen = boundsOf(n, (ctx) => ctx.drawImage(img, 0, 0, w, h)) ?? { x: 0, y: 0, w, h };
  const ink = kit.logo.ink ?? logoInk(pixelsOf(n, (ctx) => ctx.drawImage(img, 0, 0, w, h)), n, n);
  const box = stickerBox(seen.w / seen.h, side), k = box.w / seen.w, layer = canvasOf(side), accent = paintHex(kit, "accent");
  // Along the logo's diagonal, from its top left corner (0) to its bottom right one (1).
  const across = () => layer.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
  const edge = 2 / Math.hypot(box.w, box.h);
  /** Only [from, to] of the diagonal, with an edge two pixels soft. */
  const band = (from: number, to: number, color: string) => {
    const g = across(), stop = (x: number, c: string) => g.addColorStop(Math.min(1, Math.max(0, x)), c);
    if (from > 0) { stop(from - edge, "transparent"); }
    stop(from, color); stop(to, color);
    if (to < 1) { stop(to + edge, "transparent"); }
    return g;
  };
  const fill = (how: GlobalCompositeOperation, style: string | CanvasGradient) => { layer.globalCompositeOperation = how; layer.fillStyle = style; layer.fillRect(0, 0, side, side); layer.globalCompositeOperation = "source-over"; };
  const logo = () => { layer.clearRect(0, 0, side, side); layer.imageSmoothingQuality = "high"; layer.drawImage(img, box.x - seen.x * k, box.y - seen.y * k, w * k, h * k); };
  return {
    seconds, ink, close: () => {},
    draw: (ctx, t) => {
      const p = stickerPose(kind, t), S = ctx.canvas.width;
      ctx.clearRect(0, 0, S, S);
      ctx.save();
      ctx.imageSmoothingQuality = "high";
      ctx.translate(S / 2, S / 2); ctx.scale((p.scale * S) / side, (p.scale * S) / side); ctx.translate(-side / 2, -side / 2);
      if (p.to > p.from) {
        logo();
        if (p.glint !== null) { fill("source-atop", band(p.glint, p.glint + 0.12, "rgba(255,255,255,.8)")); fill("source-atop", band(p.glint + 0.16, p.glint + 0.19, "rgba(255,255,255,.8)")); }
        if (p.from > 0 || p.to < 1) fill("destination-in", band(p.from, p.to, "#000"));
        ctx.drawImage(layer.canvas, 0, 0);
      }
      if (p.band > 0) { logo(); fill("source-in", accent); fill("destination-in", band(p.to, Math.min(1, p.to + p.band), "#000")); ctx.drawImage(layer.canvas, 0, 0); }
      ctx.restore();
    },
  };
}

const FPS: Record<StickerFile, number> = { webm: TELEGRAM.fps, webp: 20, gif: 15 };

/** Whether this browser can make a see-through VP9 clip, which Telegram asks for. */
export async function canTelegram(): Promise<boolean> {
  if (typeof VideoEncoder === "undefined") return false;
  const { canEncodeVideo, Quality } = await import("mediabunny");
  return canEncodeVideo("vp9", { width: TELEGRAM.side, height: TELEGRAM.side, frameRate: TELEGRAM.fps, quality: new Quality({ bitrate: 500_000 }), alpha: "keep" });
}

/** The clip for Telegram: made again at a lower rate until it is under 256 KB. */
export async function webm(art: Pick<StickerArt, "seconds" | "draw">, onProgress?: (p: number) => void): Promise<Blob> {
  const { Output, WebMOutputFormat, BufferTarget, CanvasSource, Quality } = await import("mediabunny");
  const ctx = canvasOf(TELEGRAM.side), frames = Math.round(art.seconds * TELEGRAM.fps);
  let bitrate = (TELEGRAM.bytes * 8 * 0.8) / art.seconds / 2; // half for the colors, half for the see-through part
  for (let round = 0; round < 5; round++) {
    const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
    const source = new CanvasSource(ctx.canvas, { codec: "vp9", quality: new Quality({ bitrate: Math.round(bitrate) }), keyFrameInterval: 10, alpha: "keep" });
    output.addVideoTrack(source, { frameRate: TELEGRAM.fps });
    await output.start();
    for (let i = 0; i < frames; i++) {
      art.draw(ctx, i / TELEGRAM.fps);
      await source.add(i / TELEGRAM.fps, 1 / TELEGRAM.fps);
      onProgress?.((i + 1) / frames);
    }
    await output.finalize();
    const size = output.target.buffer!.byteLength;
    if (size <= TELEGRAM.bytes) return new Blob([output.target.buffer!], { type: "video/webm" });
    bitrate *= (0.85 * TELEGRAM.bytes) / size;
  }
  throw new Error("This logo has too much detail for Telegram's 256 KB. Try another motion.");
}

async function webp(art: StickerArt, onProgress?: (p: number) => void): Promise<Blob> {
  const ctx = canvasOf(STICKER_SIDE), count = Math.round(art.seconds * FPS.webp), frames: { still: Uint8Array; ms: number }[] = [];
  for (let i = 0; i < count; i++) {
    art.draw(ctx, i / FPS.webp);
    const still = await new Promise<Blob | null>((ok) => ctx.canvas.toBlob(ok, "image/webp", 0.75));
    if (still?.type !== "image/webp") throw new Error("This browser cannot make WebP pictures. Use a recent Chrome, Edge or Firefox, or take the GIF.");
    // A held picture is stored once and shown longer.
    const now = new Uint8Array(await still.arrayBuffer()), last = frames.at(-1);
    if (last && last.still.length === now.length && last.still.every((b, j) => b === now[j])) last.ms += 1000 / FPS.webp;
    else frames.push({ still: now, ms: 1000 / FPS.webp });
    onProgress?.((i + 1) / count);
  }
  return new Blob([animatedWebp(frames, STICKER_SIDE, STICKER_SIDE) as Uint8Array<ArrayBuffer>], { type: "image/webp" });
}

export async function makeSticker(kit: Kit, kind: Sticker, look: CastLook, file: StickerFile, onProgress?: (p: number) => void): Promise<Blob> {
  const art = await openSticker(kit, kind, STICKER_SIDE, look);
  try {
    if (file === "webm") return await webm(art, onProgress);
    if (file === "webp") return await webp(art, onProgress);
    return await encodeGif({ width: STICKER_PX.gif, height: STICKER_PX.gif, frames: Math.round(art.seconds * FPS.gif), fps: FPS.gif, transparent: true, paint: (ctx, i) => art.draw(ctx, i / FPS.gif) }, onProgress);
  } finally {
    art.close();
  }
}
