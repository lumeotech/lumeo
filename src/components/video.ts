"use client";

import type { Layout } from "@/lib/layout";
import { VIDEO_FPS, frameAt, type MotionPreset } from "@/lib/motion";
import { drawLayout, loadAssets, type Background } from "./render";

export type VideoOptions = { preset: MotionPreset; seconds: number; onProgress?: (p: number) => void };
export type VideoResult = { blob: Blob; ext: "mp4" | "webm" };

/** H.264 needs even sides; every format already has them, this keeps it safe for edited sizes. */
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** True when this browser can encode video frame by frame (WebCodecs). */
export const canMakeVideo = () => typeof window !== "undefined" && "VideoEncoder" in window;

/**
 * Renders the layout as a short clip, frame by frame, in this browser: nothing is uploaded. MP4 (H.264) where the
 * browser can encode it, WebM (VP9) otherwise. Frames are timed exactly, so the clip is the same on every machine.
 */
export async function layoutToVideo(l: Layout, logoSrc: string, bg: Background, opts: VideoOptions): Promise<VideoResult> {
  if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
  const { Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, CanvasSource, QUALITY_HIGH, canEncodeVideo } = await import("mediabunny");
  const width = even(l.width), height = even(l.height);
  const mp4 = await canEncodeVideo("avc", { width, height, frameRate: VIDEO_FPS, quality: QUALITY_HIGH });
  if (!mp4 && !(await canEncodeVideo("vp9", { width, height, frameRate: VIDEO_FPS, quality: QUALITY_HIGH }))) throw new Error(`This browser cannot encode a ${width} × ${height} video.`);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const assets = await loadAssets(l, logoSrc, bg);

  const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec: mp4 ? "avc" : "vp9", quality: QUALITY_HIGH, keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: VIDEO_FPS });
  await output.start();

  const frames = Math.round(opts.seconds * VIDEO_FPS);
  for (let i = 0; i < frames; i++) {
    const t = i / VIDEO_FPS;
    ctx.setTransform(width / l.width, 0, 0, height / l.height, 0, 0);
    ctx.clearRect(0, 0, l.width, l.height);
    drawLayout(ctx, l, assets, bg, frameAt(l, opts.preset, t, opts.seconds));
    await source.add(t, 1 / VIDEO_FPS);
    opts.onProgress?.((i + 1) / frames);
  }
  await output.finalize();
  const buf = output.target.buffer;
  if (!buf) throw new Error("the video encoder returned nothing");
  return { blob: new Blob([buf], { type: mp4 ? "video/mp4" : "video/webm" }), ext: mp4 ? "mp4" : "webm" };
}
