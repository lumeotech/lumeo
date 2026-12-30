"use client";

import type { FontKey } from "@/lib/kit";
import { contrast } from "@/lib/color";
import type { Letter } from "@/lib/seal";
import { FONT_VAR } from "../render";
import { LETTER } from "./stage";

/** The letter's sheet, printed on a canvas. The words are drawn as they are: nothing in them can turn into a link or a tag. */
export type Logo = { pic: CanvasImageSource; w: number; h: number; /** In the wax's color instead of its own. */ flat: boolean };
const K = 230, INK = "#17120F", SIDE = 0.62;
const family = (f: FontKey) => getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
export const loadFonts = (display: FontKey, words: string) => Promise.all([600, 800].map((w) => document.fonts.load(`${w} 40px ${family(display)}`, words))).catch(() => null);

/** The words in lines no wider than `w`; a word longer than a line is cut. */
function lines(x: CanvasRenderingContext2D, text: string, w: number): string[] {
  const out: string[] = [];
  for (const part of text.split("\n")) {
    let line = "";
    for (const word of part.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (x.measureText(next).width <= w) { line = next; continue; }
      if (line) out.push(line);
      line = "";
      for (const c of word) { if (line && x.measureText(line + c).width > w) { out.push(line); line = ""; } line += c; }
    }
    out.push(line);
  }
  return out;
}

export function letterArt(letter: Letter, brand: string, logo: Logo, display: FontKey): HTMLCanvasElement {
  const c = document.createElement("canvas"), x = c.getContext("2d")!, w = LETTER.w - 2 * SIDE, face = family(display), accent = contrast(letter.wax, "#FFFFFF") >= 3 ? letter.wax : INK;
  c.width = Math.round(LETTER.w * K); c.height = Math.round(LETTER.h * K); x.scale(K, K); x.imageSmoothingQuality = "high";
  x.fillStyle = "#FFFDFB"; x.fillRect(0, 0, LETTER.w, LETTER.h);
  // A logo that is a line of words already says the name.
  const words = logo.w > logo.h * 2.4, k = Math.min((words ? 3.4 : 1.5) / logo.w, 0.74 / logo.h), lw = logo.w * k, lh = logo.h * k, flat = document.createElement("canvas"), f = flat.getContext("2d")!;
  flat.width = Math.max(1, Math.round(lw * K)); flat.height = Math.max(1, Math.round(lh * K)); f.imageSmoothingQuality = "high";
  f.drawImage(logo.pic, 0, 0, flat.width, flat.height); if (logo.flat) { f.globalCompositeOperation = "source-in"; f.fillStyle = accent; f.fillRect(0, 0, flat.width, flat.height); }
  x.drawImage(flat, SIDE, 0.92 - lh / 2, lw, lh);
  const font = (weight: number, size: number) => { x.font = `${weight} ${size}px ${face}`; x.letterSpacing = `${-size * 0.02}px`; };
  /** One line that gives way in size, never in length. */
  const one = (text: string, at: number, y: number, room: number, size: number, weight: number) => { font(weight, size); const long = x.measureText(text).width; if (long > room) font(weight, (size * room) / long); x.fillText(text, at, y); };
  x.textBaseline = "alphabetic"; x.fillStyle = accent; if (!words) one(brand, SIDE + lw + 0.2, 1.06, w - lw - 0.2, 0.42, 800);
  x.fillStyle = INK;
  const foot = letter.from ? 0.55 : 0; let y = 2.02;
  if (letter.to) { one(`For ${letter.to}`, SIDE, y, w, 0.34, 600); y += 0.36; }
  const room = LETTER.h - 0.42 - foot - y;
  let size = 0.8, set: string[] = [];
  for (; ; size -= 0.02) { font(600, size); set = lines(x, letter.text, w); if (set.length * size * 1.2 <= room || size < 0.2) break; }
  set.forEach((l, i) => x.fillText(l, SIDE, y + (i + 0.86) * size * 1.2));
  if (letter.from) { x.fillStyle = accent; one(`From ${letter.from}`, SIDE, LETTER.h - 0.5, w, 0.34, 600); }
  return c;
}
