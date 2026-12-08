"use client";

import { mergeLines } from "@/lib/audit";
import { numericText, type Box, type OcrLine } from "@/lib/figure-read";

/**
 * Text on an image, read in this browser with tesseract.js. The library, its WebAssembly core and the English model
 * are loaded only when a check needs them, from lumeo.technology/ocr/ (copied from node_modules at build time), never
 * from a third-party CDN. The image never leaves the page.
 */

type Worker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;
type Tess = typeof import("tesseract.js");
let workerP: Promise<{ w: Worker; T: Tess }> | null = null;

function worker() {
  workerP ??= (async () => {
    const T = await import("tesseract.js");
    const base = `${window.location.origin}/ocr`;
    const w = await T.createWorker("eng", T.OEM.LSTM_ONLY, { workerPath: `${base}/worker.min.js`, corePath: base, langPath: base, gzip: true });
    return { w, T };
  })().catch((e) => {
    workerP = null;
    throw e;
  });
  return workerP;
}

type Word = { text: string; confidence: number; bbox: Box };
type Block = { paragraphs: { lines: { words: Word[]; bbox: Box }[] }[] };

/** Grey, stretched to the full range, with the text made dark on light (Lumeo visuals are often light on dark). */
function prepare(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, scale: number, invert?: boolean) {
  const cw = Math.max(1, Math.round(sw * scale)), ch = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, cw, ch);
  const img = ctx.getImageData(0, 0, cw, ch);
  const n = cw * ch;
  const grey = new Float32Array(n);
  let lo = 255, hi = 0, sum = 0;
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const v = 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2];
    grey[p] = v;
    sum += v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const flip = invert ?? sum / n < 128;
  const k = 255 / Math.max(1, hi - lo);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const v = (grey[p] - lo) * k;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = flip ? 255 - v : v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

const linesOf = (blocks: unknown, map: (b: Box) => Box): { words: Word[]; bbox: Box }[] =>
  ((blocks ?? []) as Block[]).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ bbox: map(l.bbox), words: l.words.map((x) => ({ text: x.text, confidence: x.confidence, bbox: map(x.bbox) })) }));

/** Heights in pixels the figure passes scale a line to: sizes the OCR model reads well. Two, so they can agree. */
const LINE_PX = [56, 38];

/**
 * The lines of text on an image, in the image's own pixels. First a sparse pass over the whole image finds the text;
 * then each line that holds a number (the largest first, at most three) is read again on its own, twice: cropped,
 * scaled to two sizes the model reads well, as a single line of digits, commas and dots. A large display figure is read far more
 * surely that way, separators included.
 */
export function readLines(src: CanvasImageSource, width: number, height: number): Promise<OcrLine[]> {
  // One reading at a time: the passes change the shared worker's settings, so two checks must not interleave.
  const p = queue.then(() => read(src, width, height));
  queue = p.catch(() => undefined);
  return p;
}
let queue: Promise<unknown> = Promise.resolve();

/** Every line of text on an image (one sparse pass, no figure passes), in the image's own pixels. For the brand audit. */
export function readText(src: CanvasImageSource, width: number, height: number): Promise<OcrLine[]> {
  const p = queue.then(async () => {
    const { w, T } = await worker();
    const scale = Math.min(2, Math.max(1, 1400 / Math.max(width, height)));
    const passes: OcrLine[][] = [];
    const pass = async (sy: number, sh: number) => {
      const page = await w.recognize(prepare(src, 0, sy, width, sh, scale), {}, { blocks: true, text: false });
      passes.push(linesOf(page.data.blocks, (b) => ({ x0: b.x0 / scale, y0: sy + b.y0 / scale, x1: b.x1 / scale, y1: sy + b.y1 / scale })).map((l) => ({ words: l.words })));
    };
    // The whole page laid out (display type reads best this way), then three overlapping bands of sparse text: a small
    // line set close under a large headline is otherwise swallowed into the headline's box.
    await w.setParameters({ tessedit_pageseg_mode: T.PSM.AUTO, tessedit_char_whitelist: "" });
    await pass(0, height);
    await w.setParameters({ tessedit_pageseg_mode: T.PSM.SPARSE_TEXT });
    for (const [t, b] of [[0, 0.4], [0.3, 0.7], [0.6, 1]]) await pass(Math.round(t * height), Math.round((b - t) * height));
    return mergeLines(passes);
  });
  queue = p.catch(() => undefined);
  return p;
}

async function read(src: CanvasImageSource, width: number, height: number): Promise<OcrLine[]> {
  const { w, T } = await worker();
  const scale = Math.min(2, Math.max(1, 1400 / Math.max(width, height)));
  await w.setParameters({ tessedit_pageseg_mode: T.PSM.SPARSE_TEXT, tessedit_char_whitelist: "" });
  const page = await w.recognize(prepare(src, 0, 0, width, height, scale), {}, { blocks: true, text: false });
  const back = (b: Box): Box => ({ x0: b.x0 / scale, y0: b.y0 / scale, x1: b.x1 / scale, y1: b.y1 / scale });
  const found = linesOf(page.data.blocks, back);

  const numeric = found
    .map((l) => {
      const nums = l.words.filter((x) => numericText(x.text) !== null && /\d/.test(x.text));
      if (!nums.length) return null;
      const box = nums.reduce((a, x) => ({ x0: Math.min(a.x0, x.bbox.x0), y0: Math.min(a.y0, x.bbox.y0), x1: Math.max(a.x1, x.bbox.x1), y1: Math.max(a.y1, x.bbox.y1) }), nums[0].bbox);
      return { box, h: Math.min(...nums.map((x) => x.bbox.y1 - x.bbox.y0)) };
    })
    .filter((x): x is { box: Box; h: number } => !!x && x.h >= 8)
    .sort((a, b) => b.h - a.h)
    .slice(0, 3);

  const out: OcrLine[] = found.map((l) => ({ words: l.words }));
  if (numeric.length) {
    await w.setParameters({ tessedit_pageseg_mode: T.PSM.SINGLE_LINE, tessedit_char_whitelist: "0123456789,." });
    for (const { box, h } of numeric) {
      // Room around the figure: half a line above and below, a line's height left and right.
      const sx = Math.max(0, box.x0 - h), sy = Math.max(0, box.y0 - h * 0.5);
      const sw = Math.min(width, box.x1 + h) - sx, sh = Math.min(height, box.y1 + h * 0.5) - sy;
      for (const px of LINE_PX) {
        const s = px / h;
        const r = await w.recognize(prepare(src, sx, sy, sw, sh, s), {}, { blocks: true, text: false });
        for (const l of linesOf(r.data.blocks, (b) => ({ x0: sx + b.x0 / s, y0: sy + b.y0 / s, x1: sx + b.x1 / s, y1: sy + b.y1 / s }))) out.push({ words: l.words });
      }
    }
    await w.setParameters({ tessedit_pageseg_mode: T.PSM.SPARSE_TEXT, tessedit_char_whitelist: "" });
  }
  return out;
}

