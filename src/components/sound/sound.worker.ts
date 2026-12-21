import type { Score } from "@/lib/brand-sound";
import { render, type Stereo } from "@/lib/brand-sound-render";

/** Plays scores into samples off the page's thread: a loop takes a few seconds. One answer for each score, in order. */
self.onmessage = ({ data }: MessageEvent<Score>) => {
  const sound: Stereo = render(data);
  self.postMessage(sound, { transfer: sound.map((c) => c.buffer) });
};
