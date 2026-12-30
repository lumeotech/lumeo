"use client";

import { CARD, inksOf, plan, readable, type Design, type Fit, type Inks, type Measure } from "@/lib/lanyard";
import { contrast } from "@/lib/color";

/** What is printed on a badge. `logo`: the mark, cut out. `face`: the CSS family of the badge's typeface, which has widths. */
export type Print = { design: Design; name: string; brand: string; logo: HTMLCanvasElement; inks: Inks; face: string };
export { inksOf };

const STRETCH: Record<number, CanvasFontStretch> = { 62.5: "extra-condensed", 75: "condensed", 87.5: "semi-condensed", 100: "normal", 112.5: "semi-expanded", 125: "expanded" };
const board = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h); const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; return [c, x] as const; };
/** Set tight, as large signs are. */
const setFont = (x: CanvasRenderingContext2D, face: string, size: number, width: number) => { x.font = `900 ${size}px ${face}`; if ("fontStretch" in x) x.fontStretch = STRETCH[width]; x.letterSpacing = `${-0.03 * size}px`; if ("wordSpacing" in x) x.wordSpacing = `${0.09 * size}px`; };
const probe = () => board(8, 8)[1];
/** Reads the ink of a text from the typeface itself, so accents and other scripts keep their room. */
export function measureIn(face: string): Measure {
  const x = probe(), seen = new Map<string, { w: number; up: number; down: number }>();
  return (text, width) => {
    const key = width + text; let m = seen.get(key);
    // The ink may start left of the pen, so the text gets that much more room.
    if (!m) { setFont(x, face, 200, width); const t = x.measureText(text), over = Math.max(0, t.actualBoundingBoxLeft); m = { w: (Math.max(t.width - 0.03 * 200, t.actualBoundingBoxRight) + over) / 200, up: t.actualBoundingBoxAscent / 200, down: Math.max(0, t.actualBoundingBoxDescent) / 200 }; seen.set(key, m); }
    return m;
  };
}
/** The logo inside a box, as large as it goes. */
function stamp(x: CanvasRenderingContext2D, pic: HTMLCanvasElement, bx: number, by: number, bw: number, bh: number) {
  const k = Math.min(bw / pic.width, bh / pic.height), w = pic.width * k, h = pic.height * k;
  x.drawImage(pic, bx + (bw - w) / 2, by + (bh - h) / 2, w, h);
}
function set(x: CanvasRenderingContext2D, face: string, f: Fit | null, color: string) {
  if (!f) return;
  x.fillStyle = color; x.textBaseline = "alphabetic"; x.textAlign = "left";
  setFont(x, face, f.size, f.width);
  for (const l of f.lines) x.fillText(l.text, l.x, l.y);
}

/** The front, `inch` pixels to the inch. The foil is printed flat here; on the stage metal lies over it. `bleed` runs the colors past the edge, for the printer. */
export function front(p: Print, inch: number, bleed = 0): HTMLCanvasElement {
  const [c, x] = board((CARD.w + bleed * 2) * inch, (CARD.h + bleed * 2) * inch), a = plan(p.design, p.name, measureIn(p.face)), { inks } = p, ink = { ground: inks.onGround, panel: inks.onPanel };
  x.scale(inch, inch); x.fillStyle = inks.ground; x.fillRect(0, 0, 99, 99); x.translate(bleed, bleed);
  // A box that ends at the card's edge runs into the bleed.
  const full = (b: { x: number; y: number; w: number; h: number }, color: string) => { const l = b.x <= 0 ? -1 : b.x, t = b.y <= 0 ? -1 : b.y; x.fillStyle = color; x.fillRect(l, t, (b.x + b.w >= CARD.w - 1e-6 ? 9 : b.x + b.w) - l, (b.y + b.h >= CARD.h - 1e-6 ? 9 : b.y + b.h) - t); };
  full(a.panel, inks.panel);
  if (p.design.foil) full(a.foil, inks.accent);
  stamp(x, p.logo, a.logo.x, a.logo.y, a.logo.w, a.logo.h);
  set(x, p.face, a.mark, ink[a.on.mark]);
  x.save();
  if (a.turn) { x.translate(a.turn.x, a.turn.y); x.rotate(-Math.PI / 2); }
  set(x, p.face, a.name, ink[a.on.name]); set(x, p.face, a.role, ink[a.on.role]);
  x.restore();
  return c;
}
/** The back: the mark so large it runs off three edges, the brand's name at the foot. */
export function rear(p: Print, inch: number, bleed = 0): HTMLCanvasElement {
  const [c, x] = board((CARD.w + bleed * 2) * inch, (CARD.h + bleed * 2) * inch), { inks } = p, foot = 0.86, H = CARD.h - foot;
  x.scale(inch, inch); x.fillStyle = inks.ground; x.fillRect(0, 0, 99, 99); x.translate(bleed, bleed);
  const k = Math.max(4.9 / p.logo.width, 5.6 / p.logo.height), w = p.logo.width * k, h = p.logo.height * k;
  x.drawImage(p.logo, CARD.w * 0.58 - w / 2, H * 0.56 - h / 2, w, h);
  x.fillStyle = inks.panel; x.fillRect(-1, H, 9, 9);
  if (p.design.foil) { x.fillStyle = inks.accent; x.fillRect(-1, H - 0.09, 9, 0.09); }
  const m = measureIn(p.face), t = m(p.brand || " ", 112.5), size = Math.min(0.62, 2.9 / t.w, 0.42 / Math.max(0.1, t.up + t.down));
  if (p.brand) set(x, p.face, { size, width: 112.5, lines: [{ text: p.brand, x: 0.24, y: H + (foot + (t.up - t.down) * size) / 2 }] }, inks.onPanel);
  return c;
}
/** Where metal lies: white on black, the same size as the front. */
export function foilOf(p: Print, side: "front" | "rear", inch = 64): HTMLCanvasElement {
  const [c, x] = board(CARD.w * inch, CARD.h * inch), b = side === "front" ? plan(p.design, p.name, () => ({ w: 1, up: 1, down: 0 })).foil : { x: 0, y: CARD.h - 0.95, w: CARD.w, h: 0.09 };
  x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);
  if (p.design.foil) { x.fillStyle = "#fff"; x.fillRect(b.x * inch, b.y * inch, b.w * inch, b.h * inch); }
  return c;
}

/** The strap's width and how far apart its logos are. */
export const STRAP = { w: 0.86, every: 1.5 } as const;
/** One repeat of the strap: the logo in a single color, as webbing is printed. */
export function webbing({ inks, logo }: Pick<Print, "inks" | "logo">, inch = 340): { tile: HTMLCanvasElement; color: string } {
  const color = inks.panel, ink = contrast(inks.ground, color) >= 2.2 ? inks.ground : readable(color, [inks.accent], 3), [c, x] = board(STRAP.w * inch, STRAP.every * inch), [m, y] = board(logo.width, logo.height);
  y.drawImage(logo, 0, 0); y.globalCompositeOperation = "source-in"; y.fillStyle = ink; y.fillRect(0, 0, m.width, m.height);
  x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); x.scale(inch, inch);
  stamp(x, m, 0.19, (STRAP.every - 0.9) / 2, STRAP.w - 0.38, 0.9);
  // Two lines of stitching.
  x.fillStyle = ink; for (const at of [0.06, STRAP.w - 0.06 - 0.022]) x.fillRect(at, 0, 0.022, STRAP.every);
  return { tile: c, color };
}
