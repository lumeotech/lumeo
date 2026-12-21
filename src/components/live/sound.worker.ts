import { blur, FIELD, outlineOf, puffField } from "@/lib/cast";
import { demoTrack } from "@/lib/live/demo";
import { analyse } from "@/lib/live/sound";

/** Makes the demo track, listens to songs and measures logos off the page's own thread, so the picture never stops for them. */
const post = postMessage as unknown as (message: unknown, transfer: Transferable[]) => void;

onmessage = (e: MessageEvent<{ mono?: Float32Array<ArrayBuffer>; rate: number } | { pixels: Uint8ClampedArray; n: number; grain: number }>) => {
  if ("pixels" in e.data) {
    const read = outlineOf(e.data.pixels, e.data.n, e.data.grain);
    return post({ read, puff: read && blur(puffField(read.field, FIELD), FIELD, FIELD, 2) }, []);
  }
  const { rate } = e.data;
  if (e.data.mono) { const track = analyse(e.data.mono, rate); return post({ track }, [track.data.buffer]); }
  const [l, r] = demoTrack(rate), track = analyse(l.map((v, i) => (v + r[i]) / 2), rate);
  post({ track, l, r }, [track.data.buffer, l.buffer, r.buffer]);
};
