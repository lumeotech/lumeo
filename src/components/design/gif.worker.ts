import { buildPalette, estimateGif, gifWriter } from "@/lib/design/gif";

/** Encodes a GIF off the page's thread (lib/design/gif.ts). Every message gets one answer, so the page sends a frame when there is room for it. */
export type GifAsk =
  | { op: "open"; width: number; height: number; transparent: boolean; samples: Uint8ClampedArray[] }
  | { op: "frame"; rgba: Uint8ClampedArray; delay: number }
  | { op: "close" }
  | { op: "estimate"; width: number; height: number; frames: number; first: Uint8ClampedArray; pairs: [Uint8ClampedArray, Uint8ClampedArray][] };
export type GifAnswer = { bytes?: number; file?: Uint8Array<ArrayBuffer>; error?: string };

let file: ReturnType<typeof gifWriter> | null = null;

self.onmessage = ({ data: m }: MessageEvent<GifAsk>) => {
  const answer = (a: GifAnswer, transfer: Transferable[] = []) => self.postMessage(a, { transfer });
  try {
    if (m.op === "open") { file = gifWriter(m.width, m.height, buildPalette(m.samples), { transparent: m.transparent }); answer({}); }
    else if (m.op === "frame") { file!.add(m.rgba, m.delay); answer({ bytes: file!.bytes }); }
    else if (m.op === "close") { const out = file!.finish() as Uint8Array<ArrayBuffer>; answer({ file: out }, [out.buffer]); }
    else answer({ bytes: estimateGif(m.width, m.height, m.frames, m.first, m.pairs) });
  } catch (e) {
    answer({ error: (e as Error).message });
  }
};
