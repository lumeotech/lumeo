import { contrasts, off, over, pngOf, solveDuo, type Off, type Pages } from "@/lib/duo";

export type DuoJob = { id: number; a: Uint8ClampedArray<ArrayBuffer>; b: Uint8ClampedArray<ArrayBuffer>; w: number; h: number; pages: Pages; color: boolean; bold: number };
export type DuoDone = { id: number; png: Uint8Array<ArrayBuffer>; light: Off; dark: Off; contrast: { light: number; dark: number } };

// About a second of work for a full-size picture, so it runs beside the page.
self.onmessage = ({ data: j }: MessageEvent<DuoJob>) => {
  const r = solveDuo(j.a, j.b, j.pages, j), png = pngOf(r.rgba, j.w, j.h);
  const done: DuoDone = { id: j.id, png, light: off(over(r.rgba, j.pages.light), r.wantLight), dark: off(over(r.rgba, j.pages.dark), r.wantDark), contrast: contrasts(r.tones, j.pages) };
  self.postMessage(done, { transfer: [png.buffer] });
};
