"use client";

import { GIF_WIDTHS, X_GIF, estimateFrames, gifDelays, gifSize } from "@/lib/design/gif";
import type { GifAnswer, GifAsk } from "./gif.worker";
import type { Player } from "./video-render";

/** Draws a GIF's frames on the page and has them encoded in a worker. */
type Paint = (ctx: CanvasRenderingContext2D, frame: number) => void;
type Clip = { width: number; height: number; frames: number; fps: number; transparent?: boolean; paint: Paint };

function openWorker() {
  const worker = new Worker(new URL("./gif.worker.ts", import.meta.url), { type: "module" });
  const ask = (m: GifAsk, transfer: Transferable[] = []) => new Promise<GifAnswer>((ok, fail) => {
    worker.onmessage = ({ data }: MessageEvent<GifAnswer>) => (data.error ? fail(new Error(data.error)) : ok(data));
    worker.onerror = () => fail(new Error("The GIF encoder could not start in this browser."));
    worker.postMessage(m, transfer);
  });
  return { ask, close: () => worker.terminate() };
}

function shooter({ width, height, paint }: Clip) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  return (i: number) => { ctx.clearRect(0, 0, width, height); paint(ctx, i); return ctx.getImageData(0, 0, width, height).data; };
}
/** Lets the page draw and answer between frames. */
const breathe = () => new Promise((ok) => setTimeout(ok, 0));

export async function encodeGif(clip: Clip, onProgress?: (p: number) => void): Promise<Blob> {
  const { width, height, frames, fps } = clip, shot = shooter(clip), delays = gifDelays(frames, fps), worker = openWorker();
  try {
    const samples: Uint8ClampedArray[] = [];
    for (const i of [0, ...estimateFrames(frames, 16)]) { samples.push(shot(i)); await breathe(); }
    let sent = worker.ask({ op: "open", width, height, transparent: !!clip.transparent, samples }, samples.map((s) => s.buffer));
    for (let i = 0; i < frames; i++) {
      const rgba = shot(i);
      await sent;
      sent = worker.ask({ op: "frame", rgba, delay: delays[i] }, [rgba.buffer]);
      onProgress?.((i + 1) / frames);
      await breathe();
    }
    await sent;
    const { file } = await worker.ask({ op: "close" });
    return new Blob([file!], { type: "image/gif" });
  } finally {
    worker.close();
  }
}

const clipOf = (p: Player, width: number, fps: number): Clip => ({ ...gifSize(p.width, p.height, width), frames: Math.max(1, Math.round(p.total * fps)), fps, paint: (ctx, i) => p.draw(ctx, i / fps) });

/** About how many bytes the video is as a GIF: a sample of its frames encoded for real. `live` false stops it. */
export async function estimateVideoGif(p: Player, width: number, fps: number, live: () => boolean): Promise<number | null> {
  const clip = clipOf(p, width, fps), shot = shooter(clip), pairs: [Uint8ClampedArray, Uint8ClampedArray][] = [], first = shot(0);
  for (const i of estimateFrames(clip.frames)) {
    pairs.push([shot(i - 1), shot(i)]);
    await breathe();
    if (!live()) return null;
  }
  const worker = openWorker();
  try {
    return (await worker.ask({ op: "estimate", width: clip.width, height: clip.height, frames: clip.frames, first, pairs }, [first.buffer, ...pairs.flatMap(([a, b]) => [a.buffer, b.buffer])])).bytes!;
  } finally {
    worker.close();
  }
}

/** The video as a looping GIF, silent. `fit`: made again narrower while it is over X's 15 MB. */
export async function videoGif(p: Player, width: number, fps: number, onProgress?: (p: number) => void, fit = false): Promise<{ blob: Blob; width: number; height: number }> {
  for (const w of [width, ...[...GIF_WIDTHS].reverse().filter((x) => fit && x < width)]) {
    const clip = clipOf(p, w, fps), blob = await encodeGif(clip, onProgress);
    if (!fit || blob.size <= X_GIF.bytes || w === GIF_WIDTHS[0]) return { blob, width: clip.width, height: clip.height };
  }
  throw new Error("unreachable");
}
