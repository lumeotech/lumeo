import type { Img } from "@/lib/embroider";
import { draftOf, frontOf, popUp, shapeOf, type Front, type PopUp, type Shape } from "@/lib/popup";
import { cardPdf, cardSvg, type Job } from "@/lib/popup-files";

/** Works the card out, and writes its files, off the page's own thread. It keeps the last logo, so another number of layers is quick. */
export type PopupAsk = { id: number } & ({ img: Img | null; layers: number; /** First a draft to look at. */ draft?: boolean } | { svg: string } | { pdf: Job });
export type PopupAnswer = { id: number; card?: PopUp | null; /** Not the last answer: the real card follows. */ draft?: boolean; file?: Uint8Array; error?: string };
const post = postMessage as unknown as (message: PopupAnswer) => void;
let shape: Shape | null = null, front: Front | null = null, card: PopUp | null = null;

onmessage = ({ data }: MessageEvent<PopupAsk>) => {
  const { id } = data;
  try {
    if ("layers" in data) { if (data.img && data.draft) { const quick = draftOf(data.img, data.layers); if (quick) post({ id, card: quick, draft: true }); } if (data.img) { shape = shapeOf(data.img); front = frontOf(shape); } card = popUp(front, data.layers); if (!card && front && shape && !front.logo.plate) { front = frontOf(shape, 4, true); card = popUp(front, data.layers); } post({ id, card }); }
    else if (!card) throw new Error("There is no card yet.");
    else post({ id, file: "svg" in data ? new TextEncoder().encode(cardSvg(card, data.svg)) : cardPdf(card, data.pdf) });
  } catch (e) { post({ id, error: (e as Error).message }); }
};
