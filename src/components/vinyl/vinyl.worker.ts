import type { Score } from "@/lib/brand-sound";
import { render, type Stereo } from "@/lib/brand-sound-render";
import { loudOf, press } from "@/lib/vinyl";

/** Plays one track into samples and cuts its groove, off the page's thread. */
export type Track = { sound: Stereo; wave: Float32Array<ArrayBuffer>; loud: Float32Array<ArrayBuffer> };
self.onmessage = ({ data }: MessageEvent<Score>) => {
  const sound = render(data), wave = press(...sound), loud = loudOf(wave), out: Track = { sound, wave, loud };
  self.postMessage(out, { transfer: [...sound, wave, loud].map((a) => a.buffer) });
};
