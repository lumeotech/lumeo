"use client";

import type { Layout } from "@/lib/layout";
import { openCast, type CastSurface } from "@/lib/cast";
import { openScene, type Scene } from "@/lib/finish";
import { drawIntro, INTRO_SECONDS, introFar, introTurn } from "@/lib/intro";
import { dotsOf, drawGather, gatherBox } from "@/lib/intro-gather";
import { openShader } from "@/lib/shader-scene";
import { VIDEO_FPS, frameAt, sceneProgress, type Frame, type MotionPreset } from "@/lib/motion";
import { STAGE, restAt } from "@/lib/motion3d";
import { openShot } from "@/lib/shot";
import { cardMotion, frameOf } from "./cards/motion";
import { drawLayout, loadAssets, type Assets, type Background } from "./render";

export type VideoDepth = "flat" | "3d";
export type VideoOptions = { preset: MotionPreset; seconds: number; depth?: VideoDepth; onProgress?: (p: number) => void };
export type VideoResult = { blob: Blob; ext: "mp4" | "webm"; width: number; height: number };

/** H.264 needs even sides; every format already has them, this keeps it safe for edited sizes. */
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** True when this browser can encode video frame by frame (WebCodecs). */
export const canMakeVideo = () => typeof window !== "undefined" && "VideoEncoder" in window;

/** True when this browser can also draw the 3D clip (WebGL 2). */
export function canMake3d() {
  if (!canMakeVideo()) return false;
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

/** Pixel size of the clip for a layout: its own size flat, full HD 16:9 in 3D. */
export const videoSize = (l: Layout, depth: VideoDepth = "flat") => (depth === "3d" ? { width: STAGE.width, height: STAGE.height } : { width: even(l.width), height: even(l.height) });

/**
 * Encodes `frames` frames drawn on `canvas` by draw(t): MP4 (H.264) where the browser can encode it, WebM (VP9)
 * otherwise. Frames are timed exactly, so the clip is the same on every machine. With `audio`, it is the sound track
 * (AAC or Opus, whichever this browser encodes), from the first frame. `fps`: more for motion that has to keep up with music. `bitrate`: a set size, for pictures with so much small detail that a set quality would make a huge file.
 */
export async function encode(canvas: HTMLCanvasElement, seconds: number, draw: (t: number) => void, onProgress?: (p: number) => void, audio?: AudioBuffer | null, fps = VIDEO_FPS, bitrate?: number): Promise<VideoResult> {
  const { Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, CanvasSource, AudioBufferSource, QUALITY_HIGH, canEncodeVideo, getFirstEncodableAudioCodec } = await import("mediabunny");
  const { width, height } = canvas;
  const mp4 = await canEncodeVideo("avc", { width, height, frameRate: fps, quality: QUALITY_HIGH });
  if (!mp4 && !(await canEncodeVideo("vp9", { width, height, frameRate: fps, quality: QUALITY_HIGH }))) throw new Error(`This browser cannot encode a ${width} × ${height} video.`);

  const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec: mp4 ? "avc" : "vp9", ...(bitrate ? { bitrate } : { quality: QUALITY_HIGH }), keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: fps });
  const codec = audio ? await getFirstEncodableAudioCodec(output.format.getSupportedAudioCodecs().filter((c) => c === "aac" || c === "opus"), { numberOfChannels: audio.numberOfChannels, sampleRate: audio.sampleRate }) : null;
  if (audio && !codec) throw new Error("This browser cannot encode the sound track. Try a recent Chrome or Edge.");
  const sound = codec ? new AudioBufferSource({ codec, bitrate: QUALITY_HIGH }) : null;
  if (sound) output.addAudioTrack(sound);
  await output.start();
  if (sound && audio) { await sound.add(audio); sound.close(); }

  const frames = Math.round(seconds * fps);
  for (let i = 0; i < frames; i++) {
    const t = i / fps;
    draw(t);
    await source.add(t, 1 / fps);
    onProgress?.((i + 1) / frames);
  }
  await output.finalize();
  const buf = output.target.buffer;
  if (!buf) throw new Error("the video encoder returned nothing");
  return { blob: new Blob([buf], { type: mp4 ? "video/mp4" : "video/webm" }), ext: mp4 ? "mp4" : "webm", width, height };
}

/** A clip of the given seconds whose frame at t is at(t): a layout and its motion frame (a card's entrance, update 40). */
async function framesToVideo(l: Layout, logoSrc: string, bg: Background, seconds: number, at: (t: number) => { layout: Layout; frame: Frame }, onProgress?: (p: number) => void): Promise<VideoResult> {
  if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
  const { assets, close } = await movingAssets(l, logoSrc, bg, seconds - 0.5);
  const canvas = document.createElement("canvas");
  const { width, height } = videoSize(l);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  return encode(canvas, seconds, (t) => {
    const f = at(t);
    assets.scene?.(t);
    ctx.setTransform(width / l.width, 0, 0, height / l.height, 0, 0);
    ctx.clearRect(0, 0, l.width, l.height);
    drawLayout(ctx, f.layout, assets, bg, f.frame);
  }, onProgress).finally(close);
}

/** A card's entrance as a video, drawn frame by frame from the same anime.js timeline as its preview, then held 2 s. */
export async function cardToVideo(l: Layout, logoSrc: string, bg: Background, onProgress?: (p: number) => void): Promise<VideoResult> {
  const m = cardMotion(l, { autoplay: false });
  const end = m.tl.duration;
  return framesToVideo(l, logoSrc, bg, Math.ceil(end / 1000 + 2), (t) => {
    m.tl.seek(Math.min(t * 1000, end));
    return frameOf(m, l);
  }, onProgress);
}

/**
 * Renders the layout as a short clip, frame by frame, in this browser: nothing is uploaded. Flat: the layout at its
 * own size with its layers animating in. 3D: the layout as a card on a 16:9 full HD stage in the kit's colors, which
 * flies in and comes to rest flat; the last 1.6 s or more are the checked layout, pixel for pixel on the card.
 */
export async function layoutToVideo(l: Layout, logoSrc: string, bg: Background, opts: VideoOptions): Promise<VideoResult> {
  if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
  const { assets, close } = await movingAssets(l, logoSrc, bg, opts.depth === "3d" ? restAt(opts.seconds) : opts.seconds - 0.5);
  try {
    return await clip(l, assets, bg, opts);
  } finally {
    close();
  }
}

/** What a layout needs to be drawn at any time of its clip: its still picture gives way to the same scene drawn per frame, which comes to rest on that picture at `end`. */
export async function movingAssets(l: Layout, logoSrc: string, bg: Background, end: number, size?: number): Promise<{ assets: Assets; close: () => void }> {
  const assets = await loadAssets(l, logoSrc, bg), cast = bg.cast && assets.images?.has(bg.cast.url) ? bg.cast : null, src = cast?.url ?? bg.imageUrl;
  if (!src || !(cast || (bg.scene && (assets.bgImage || assets.images?.has(src))))) return { assets, close: () => {} };
  const made = cast?.surface;
  const scene: Scene = !made ? await openScene(bg.scene!, bg.palette, size) : "shot" in made ? await openShot(made, bg.palette, size) : size ? await openCast(logoSrc, made, bg.palette, size) : await castFor(logoSrc, made, bg.palette);
  if (assets.bgImage && !cast) assets.bgImage = scene.canvas;
  if (assets.images?.has(src)) assets.images.set(src, scene.canvas);
  assets.scene = (t) => { const at = sceneProgress(t, end); scene.draw(at); return at < 1; };
  return { assets, close: scene.close };
}

/** The cast for a clip: at a quarter of the pixels on a machine that needs long for one frame, where a clip would take minutes. */
async function castFor(logo: string, surface: CastSurface, palette: string[], far = 1) {
  const full = await openCast(logo, surface, palette, 1600, far), probe = document.createElement("canvas").getContext("2d")!;
  full.draw(1);
  const start = performance.now();
  full.draw(0);
  probe.drawImage(full.canvas, 0, 0, 1, 1);
  probe.getImageData(0, 0, 1, 1);
  if (performance.now() - start < 350) return full;
  full.close();
  return openCast(logo, surface, palette, 800, far);
}

/** The logo intro (lib/intro.ts) as a file, at full HD. */
export async function introToVideo(logo: string, surface: CastSurface, palette: string[], size: { w: number; h: number }, name: string | null, font: string, onProgress?: (p: number) => void): Promise<VideoResult> {
  if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
  const canvas = document.createElement("canvas");
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext("2d", { alpha: false })!, cast = await castFor(logo, surface, palette, introFar(size));
  ctx.imageSmoothingQuality = "high";
  let turned = -1;
  return encode(canvas, INTRO_SECONDS, (t) => {
    const at = introTurn(t);
    if (at !== turned) cast.draw((turned = at));
    drawIntro(ctx, size.w, size.h, cast.canvas, t, name, font);
  }, onProgress).finally(cast.close);
}

/** The Gather intro (lib/intro-gather.ts) as a file: the logo's dots fly in over a moving shader scene. */
export async function gatherToVideo(logo: string, scene: string, palette: string[], size: { w: number; h: number }, name: string | null, font: string, onProgress?: (p: number) => void): Promise<VideoResult> {
  if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
  const img = new Image();
  img.decoding = "async";
  img.src = logo;
  await img.decode();
  // The logo drawn into a square at its own aspect; its solid pixels become the dots.
  const side = 512, mark = document.createElement("canvas"), m = mark.getContext("2d", { willReadFrequently: true })!, a = img.naturalWidth / Math.max(1, img.naturalHeight);
  mark.width = mark.height = side;
  const [lw, lh] = a >= 1 ? [side, side / a] : [side * a, side];
  m.drawImage(img, (side - lw) / 2, (side - lh) / 2, lw, lh);
  const box = gatherBox(size.w, size.h, !!name), step = side / 64, dots = dotsOf(m.getImageData(0, 0, side, side).data, side, step, box, size.w, size.h);
  const canvas = document.createElement("canvas");
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext("2d", { alpha: false })!, back = openShader(scene, palette, [size.w, size.h]);
  return encode(canvas, INTRO_SECONDS, (t) => {
    back.draw(t / INTRO_SECONDS, false);
    ctx.drawImage(back.canvas, 0, 0);
    drawGather(ctx, size.w, size.h, t, dots, (box.side / side) * step * 0.8, mark, name, font);
  }, onProgress).finally(back.close);
}

async function clip(l: Layout, assets: Assets, bg: Background, opts: VideoOptions): Promise<VideoResult> {
  const canvas = document.createElement("canvas");
  const { width, height } = videoSize(l, opts.depth);
  canvas.width = width;
  canvas.height = height;

  if (opts.depth === "3d") {
    if (!canMake3d()) throw new Error("This browser cannot draw the 3D clip (WebGL 2). Choose Flat.");
    const { createStage3D } = await import("./stage3d");
    const stage = createStage3D(canvas, l, assets, bg, { width, height, preset: opts.preset, seconds: opts.seconds });
    try {
      return await encode(canvas, opts.seconds, stage.render, opts.onProgress);
    } finally {
      stage.dispose();
    }
  }

  const ctx = canvas.getContext("2d", { alpha: false })!;
  return encode(canvas, opts.seconds, (t) => {
    ctx.setTransform(width / l.width, 0, 0, height / l.height, 0, 0);
    ctx.clearRect(0, 0, l.width, l.height);
    assets.scene?.(t);
    drawLayout(ctx, l, assets, bg, frameAt(l, opts.preset, t, opts.seconds));
  }, opts.onProgress);
}
