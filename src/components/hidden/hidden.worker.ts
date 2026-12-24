import { findRepeat, FORMATS, reliefOf, stereogram, type Look } from "@/lib/hidden";
import type { Mark } from "@/lib/logo-mark";

/** Makes the picture off the page's own thread. `px` is null when the logo is too fine to hide. */
export type HiddenAsk = { mark: Mark; word: Mark | null; look: Look; colors: string[] };
export type HiddenAnswer = { px: Uint32Array<ArrayBuffer> | null; bolder: boolean; /** Read back from the finished picture. */ repeat: number };
const post = postMessage as unknown as (message: HiddenAnswer, transfer?: Transferable[]) => void;

onmessage = ({ data: { mark, word, look, colors } }: MessageEvent<HiddenAsk>) => {
  const relief = reliefOf(mark, word, look), f = FORMATS[look.format];
  if (!relief) return post({ px: null, bolder: false, repeat: 0 });
  const px = stereogram(relief, look, colors) as Uint32Array<ArrayBuffer>;
  post({ px, bolder: relief.bolder, repeat: findRepeat(px, f.w, f.h) }, [px.buffer]);
};
