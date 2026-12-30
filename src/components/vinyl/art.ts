"use client";

import { markOrder } from "@/lib/brand-material";
import { outlineOf } from "@/lib/brand-sound";
import { FIELD, logoShape } from "@/lib/cast";
import { contrast } from "@/lib/color";
import { picture } from "@/lib/picture";
import { HOLE, LABEL } from "@/lib/vinyl";
import type { Img } from "@/lib/embroider";

/** What is printed: the sleeve and the label, from the logo, a few of its colors and the words. */
export type Print = { logo: Img | HTMLCanvasElement; name: string; title: string; ground: string; ink: string; bands: string[]; label: string; labelInk: string; face: string };

const board = (n: number) => { const c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; return [c, x] as const; };
function stamp(x: CanvasRenderingContext2D, img: Img | HTMLCanvasElement, cx: number, cy: number, w: number, h: number) {
  let c: HTMLCanvasElement;
  if (img instanceof HTMLCanvasElement) c = img;
  else { c = document.createElement("canvas"); c.width = img.w; c.height = img.h; c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.w, img.h), 0, 0); }
  const k = Math.min(w / c.width, h / c.height);
  x.drawImage(c, cx - (c.width * k) / 2, cy - (c.height * k) / 2, c.width * k, c.height * k);
}

/** What the composer needs from a logo: the same two readings as readMark in sound/stage.ts, without the distance fields that /sound draws with and that take most of its time. */
export async function readShape(src: string): Promise<{ outline: number[] | null; order: number }> {
  const img = await picture(src), n = FIELD * 2, art = document.createElement("canvas"), x = art.getContext("2d", { willReadFrequently: true })!, fill = n * 0.72, iw = img.naturalWidth || n, ih = img.naturalHeight || n, k = fill / Math.max(iw, ih), w = iw * k, h = ih * k;
  art.width = art.height = n; x.imageSmoothingQuality = "high";
  const draw = (left: number, top: number, s: number) => { x.clearRect(0, 0, n, n); x.drawImage(img, left, top, w * s, h * s); return x.getImageData(0, 0, n, n).data; }, inked = (d: Uint8ClampedArray) => { const m = new Uint8Array(n * n); for (let i = 0; i < m.length; i++) m[i] = +(d[i * 4 + 3] > 127); return m; };
  let x0 = n, x1 = -1, y0 = n, y1 = -1;
  inked(draw((n - w) / 2, (n - h) / 2, 1)).forEach((v, i) => { if (!v) return; const a = i % n, b = (i / n) | 0; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); });
  if (x1 < 0) throw new Error("This logo is empty");
  const s = fill / Math.max(x1 - x0 + 1, y1 - y0 + 1), big = draw(n / 2 - ((x0 + x1 + 1) / 2 - (n - w) / 2) * s, n / 2 - ((y0 + y1 + 1) / 2 - (n - h) / 2) * s, s), [, t] = board(96);
  t.drawImage(art, 0, 0, 96, 96);
  return { outline: outlineOf(logoShape(big, n) ?? inked(big), n), order: markOrder(t.getImageData(0, 0, 96, 96).data, 96) };
}
/** Words at the largest size up to `size` that still fit in `room`. */
function words(x: CanvasRenderingContext2D, face: string, text: string, at: [number, number], size: number, room: number, align: CanvasTextAlign = "left", weight = 800) {
  let s = size;
  x.font = `${weight} ${s}px ${face}`; x.letterSpacing = `${-0.03 * s}px`;
  const w = x.measureText(text).width;
  if (w > room) { s *= room / w; x.font = `${weight} ${s}px ${face}`; x.letterSpacing = `${-0.03 * s}px`; }
  x.textAlign = align; x.textBaseline = "alphabetic"; x.fillText(text, ...at);
}
/** The strongest of `inks` on `ground`. */
export const inkOn = (ground: string, inks: string[]) => [...inks].sort((a, b) => contrast(b, ground) - contrast(a, ground))[0];

/** The front, `n` pixels square: the logo large, three printed bands down the spine side, the name and title at the foot. */
export function sleeveFront(p: Print, n: number): HTMLCanvasElement {
  const [c, x] = board(n), u = n / 100;
  x.fillStyle = p.ground; x.fillRect(0, 0, n, n);
  p.bands.forEach((b, i) => { x.fillStyle = b; x.fillRect((3.4 + i * 3) * u, 0, 2.1 * u, n); });
  const left = p.bands.length ? 3.4 + p.bands.length * 3 : 0, mid = (left + 100) / 2;
  stamp(x, p.logo, mid * u, 43 * u, 64 * u, 64 * u);
  x.fillStyle = p.ink;
  words(x, p.face, p.name, [(left + 4.4) * u, 92.5 * u], 9.4 * u, 46 * u);
  if (p.title) words(x, p.face, p.title, [95 * u, 92.5 * u], 5 * u, 30 * u, "right", 600);
  return c;
}

/** The back: the tracks with their lengths, large, and the same bands at the spine, which is on the right from here. */
export function sleeveBack(p: Print, tracks: { name: string; time: string }[], n: number): HTMLCanvasElement {
  const [c, x] = board(n), u = n / 100, edge = p.bands.length ? 100 - 3.4 - p.bands.length * 3 : 100, left = 6 * u, right = (edge - 5) * u;
  x.fillStyle = p.ground; x.fillRect(0, 0, n, n);
  p.bands.forEach((b, i) => { x.fillStyle = b; x.fillRect((100 - 5.5 - i * 3) * u, 0, 2.1 * u, n); });
  x.fillStyle = p.ink;
  tracks.forEach((t, i) => {
    const y = (15.5 + i * 15.5) * u;
    x.fillStyle = p.ink;
    words(x, p.face, String(i + 1), [left, y], 10 * u, 9 * u);
    words(x, p.face, t.name, [left + 11 * u, y], 10 * u, right - left - 24 * u);
    words(x, p.face, t.time, [right, y], 5 * u, 11 * u, "right", 600);
    x.fillRect(left, y + 4 * u, right - left, 0.35 * u);
  });
  stamp(x, p.logo, left + 8 * u, 85 * u, 16 * u, 16 * u);
  words(x, p.face, p.name, [left + 21 * u, 85.6 * u], 6.4 * u, 40 * u);
  if (p.title) words(x, p.face, p.title, [left + 21 * u, 91.6 * u], 4 * u, 40 * u, "left", 600);
  words(x, p.face, "33⅓", [right, 91.6 * u], 4 * u, 14 * u, "right", 600);
  return c;
}

/** The spine, `w` pixels long and `h` high, lying down: its left end is the head of the sleeve. */
export function spineArt(p: Print, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas"), x = c.getContext("2d")!;
  c.width = w; c.height = h;
  x.fillStyle = p.ground; x.fillRect(0, 0, w, h);
  x.fillStyle = p.ink;
  words(x, p.face, p.name, [w * 0.05, h * 0.76], h * 0.78, w * 0.4);
  if (p.title) words(x, p.face, p.title, [w * 0.95, h * 0.76], h * 0.7, w * 0.4, "right", 600);
  return c;
}

/** One sheet to print, wrap around the record and glue: back, spine and front side by side, `inch` pixels to the inch. Null when this browser has no room for it. */
export function sleeveSheet(p: Print, tracks: { name: string; time: string }[], inch: number): HTMLCanvasElement | null {
  const n = Math.round(12.375 * inch), s = Math.round(0.125 * inch), c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = n * 2 + s; c.height = n;
  if (!x) return null;
  x.drawImage(sleeveBack(p, tracks, n), 0, 0);
  x.save(); x.translate(n + s, 0); x.rotate(Math.PI / 2); x.drawImage(spineArt(p, n, s), 0, 0); x.restore();
  x.drawImage(sleeveFront(p, n), n + s, 0);
  // A canvas that is too big for the browser stays blank without saying so.
  return x.getImageData(c.width - 2, n - 2, 1, 1).data[3] && x.getImageData(2, 2, 1, 1).data[3] ? c : null;
}

/** The label cut round, with its hole, as it goes on the record. */
export function labelCut(p: Print, n: number): HTMLCanvasElement {
  const c = labelArt(p, n), x = c.getContext("2d")!;
  x.globalCompositeOperation = "destination-in"; x.beginPath(); x.arc(n / 2, n / 2, n / 2, 0, 7); x.arc(n / 2, n / 2, (HOLE / (LABEL * 2)) * n, 0, 7); x.fill("evenodd");
  return c;
}

/** The label, `n` pixels across: the logo over the hole, the name and title under it. */
export function labelArt(p: Print, n: number): HTMLCanvasElement {
  const [c, x] = board(n), u = n / 100;
  x.fillStyle = p.label; x.fillRect(0, 0, n, n);
  x.strokeStyle = p.labelInk; x.lineWidth = 0.7 * u;
  x.beginPath(); x.arc(n / 2, n / 2, 46.6 * u, 0, 7); x.stroke();
  stamp(x, p.logo, 50 * u, 28 * u, 46 * u, 31 * u);
  x.fillStyle = p.labelInk;
  words(x, p.face, p.name, [50 * u, 68 * u], 12.5 * u, 74 * u, "center");
  if (p.title) words(x, p.face, p.title, [50 * u, 77.5 * u], 6.4 * u, 66 * u, "center", 600);
  words(x, p.face, "33⅓", [50 * u, 87 * u], 4.6 * u, 30 * u, "center", 600);
  return c;
}
