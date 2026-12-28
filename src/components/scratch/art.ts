"use client";

import type { FontKey } from "@/lib/kit";
import { ASPECT, FRAME, type Card, type Look } from "@/lib/scratch";
import { FONT_VAR } from "../render";

/** The two printed sheets of a card: what is stamped into the foil, and the news under it. */
export type Logo = { pic: CanvasImageSource; w: number; h: number };
const TALL = 1200;
const sheet = (card: Card) => { const c = document.createElement("canvas"); c.width = Math.round(TALL * ASPECT[card.shape]); c.height = TALL; return { c, x: c.getContext("2d", { willReadFrequently: false })!, W: c.width, H: TALL }; };
/** The logo as one flat color, `side` pixels on its longer side. */
function flat(l: Logo, color: string, side: number) {
  const k = side / Math.max(l.w, l.h), c = document.createElement("canvas"), x = c.getContext("2d")!;
  c.width = Math.max(1, Math.round(l.w * k)); c.height = Math.max(1, Math.round(l.h * k));
  x.imageSmoothingQuality = "high"; x.drawImage(l.pic, 0, 0, c.width, c.height);
  x.globalCompositeOperation = "source-in"; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return c;
}
const family = (f: FontKey) => getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
export async function loadFonts(display: FontKey, words: string) {
  await Promise.all([document.fonts.load(`800 40px ${family(display)}`, `${words}Scratch here`), document.fonts.load(`500 20px ${family("text")}`, words)]).catch(() => null);
}

/** Red: the big logo, raised out of the foil. Blue: the words, printed flat. Green: the small logos in between. */
export function foilArt(card: Card, logo: Logo, display: FontKey): HTMLCanvasElement {
  const { c, x, W, H } = sheet(card), big = flat(logo, "#f00", H * 0.42), small = flat(logo, "#0f0", H * 0.075), gap = H * 0.15, cy = H * 0.45, words = "Scratch here", size = H * 0.078;
  x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
  for (let r = -1; r * gap < H + gap; r++) for (let i = -1; i * gap < W + gap; i++) {
    const a = W / 2 + (i - Math.round(W / gap / 2) + (r % 2 ? 0.5 : 0)) * gap, b = H / 2 + (r - Math.round(H / gap / 2)) * gap;
    if (Math.hypot(a - W / 2, b - cy) < H * 0.36 || (Math.abs(b - H * 0.84) < H * 0.1 && Math.abs(a - W / 2) < H * 0.36)) continue;
    x.drawImage(small, a - small.width / 2, b - small.height / 2);
  }
  x.drawImage(big, (W - big.width) / 2, cy - big.height / 2);
  x.fillStyle = "#00f"; x.font = `800 ${size}px ${family(display)}`; x.textAlign = "center"; x.textBaseline = "middle"; x.letterSpacing = `${-size * 0.02}px`;
  x.fillText(words, W / 2, H * 0.84);
  return c;
}

/** The words broken into the lines that let them be biggest. */
function fit(x: CanvasRenderingContext2D, font: (px: number) => string, text: string, w: number, h: number, most: number, lines: number) {
  const words = text.split(" "), wide = (s: string) => x.measureText(s).width / 100;
  x.font = font(100);
  let best = { size: 0, lines: [text] };
  // Every run of words is tried as the widest line; of two breaks that come out as big, the one with fewer lines stays.
  for (let i = 0; i < words.length; i++) for (let j = i + 1; j <= words.length; j++) {
      const cap = wide(words.slice(i, j).join(" ")), out: string[] = [];
      for (const word of words) { const t = out.length ? `${out.at(-1)} ${word}` : word; if (out.length && wide(t) <= cap + 1e-6) out[out.length - 1] = t; else out.push(word); }
      const size = Math.min(most, w / Math.max(...out.map(wide)), h / (out.length * 0.98));
      if (out.length <= lines && (size > best.size + 0.5 || (size > best.size - 0.5 && out.length < best.lines.length))) best = { size, lines: out };
  }
  return best;
}

export function newsArt(card: Card, name: string, logo: Logo, look: Look, display: FontKey): HTMLCanvasElement {
  const { c, x, W, H } = sheet(card), m = H * 0.115, cx = W / 2, cy = H * 0.52;
  x.fillStyle = look.paper; x.fillRect(0, 0, W, H);
  x.fillStyle = look.ray; x.beginPath();
  for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * W, cy + Math.sin(a) * W); x.lineTo(cx + Math.cos(a + Math.PI / 28) * W, cy + Math.sin(a + Math.PI / 28) * W); x.closePath(); }
  x.fill();
  // The frame the foil leaves open.
  x.fillStyle = look.ink; x.beginPath(); x.rect(0, 0, W, H); const f = H * FRAME; x.roundRect(f, f, W - 2 * f, H - 2 * f, H * 0.03); x.fill("evenodd");
  x.fillStyle = look.text; x.textBaseline = "alphabetic"; x.textAlign = "center";
  const mark = flat(logo, look.text, H * 0.13), under = (px: number) => `600 ${px}px ${family("text")}`, over = (px: number) => `800 ${px}px ${family(display)}`;
  x.font = over(H * 0.05); const label = name.length > 26 ? `${name.slice(0, 25)}…` : name, tw = x.measureText(label).width, gap = H * 0.03, left = cx - (mark.width + gap + tw) / 2;
  x.drawImage(mark, left, m + (H * 0.13 - mark.height) / 2); x.textAlign = "left"; x.fillText(label, left + mark.width + gap, m + H * 0.083); x.textAlign = "center";
  const foot = card.line ? fit(x, under, card.line, W - m * 2, H * 0.15, H * 0.062, 2) : null, top = H * 0.27, low = foot ? H * 0.72 : H * 0.88;
  x.letterSpacing = "0px";
  const head = fit(x, over, card.headline, W - m * 1.7, low - top, H * 0.3, 3);
  x.font = over(head.size * 0.99); x.letterSpacing = `${-head.size * 0.03}px`;
  const step = head.size * 0.96, first = (top + low) / 2 - ((head.lines.length - 1) * step) / 2 + head.size * 0.34;
  head.lines.forEach((l, i) => x.fillText(l, cx, first + i * step));
  if (foot) { x.letterSpacing = "0px"; x.font = under(foot.size); foot.lines.forEach((l, i) => x.fillText(l, cx, H * 0.825 + (i - (foot.lines.length - 1) / 2) * foot.size * 1.2)); }
  return c;
}
