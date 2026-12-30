"use client";

import type { Stereo } from "@/lib/brand-sound-render";
import { clipFrom, CLIP, clipAt } from "./shots";
import { openStage, type Vinyl } from "./stage";
import { RATE, soundAt, withDpi, type Side } from "@/lib/vinyl";
import { labelArt, sleeveFront, type Print } from "./art";

/** A canvas as a PNG that knows how many of its pixels make an inch. */
export async function pngOf(c: HTMLCanvasElement, dpi: number): Promise<Blob> {
  const b = await new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png"));
  return new Blob([withDpi(new Uint8Array(await b.arrayBuffer()), dpi)], { type: "image/png" });
}

/** What the needle hears in the video: silence until it lands, then the record from there. */
export function clipSound(side: Side, sounds: Stereo[]): AudioBuffer {
  const n = CLIP.all * RATE, land = CLIP.land * RATE, from = clipFrom(side), out = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: RATE });
  for (const c of [0, 1] as const) {
    const to = out.getChannelData(c);
    for (let i = land; i < n; i++) { const at = soundAt(side, from + i - land); if (at) to[i] = sounds[at.track][c][at.at] * Math.min(1, (i - land) / 200, (n - i) / (RATE * 0.6)); }
  }
  return out;
}

/** The 12 second film of the record as it is dressed now, in full HD, with its own sound. */
export async function vinylVideo(r: { side: Side; waves: Float32Array[]; sounds: Stereo[]; vinyl: Vinyl; print: Print; paper: string }, onProgress: (p: number) => void) {
  const { canMakeVideo, encode } = await import("../video");
  if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
  const c = document.createElement("canvas"), s = openStage(c, 1, 2048);
  try {
    await s.prepare({ styles: [r.vinyl.style], sleeves: true });
    s.size(1920, 1080); s.table(r.paper); s.sleeve(0, sleeveFront(r.print, 2048)); s.press(0, r.side, r.waves, r.vinyl, labelArt(r.print, 2048));
    const N = 8, view = (t: number) => clipAt(t, r.side, r.waves, 16 / 9);
    return await encode(c, CLIP.all, (t) => { const now = view(t); s.draw((i) => (now.still ? now.view : view(t + (i / N) * 0.5 / 30).view), N); }, onProgress, clipSound(r.side, r.sounds), 30, 16_000_000);
  } finally { s.close(); c.width = c.height = 1; }
}
