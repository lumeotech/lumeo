import { contrast, hexToRgb, hsl, rgbToHex, type RGB } from "./color.ts";
import type { FontKey } from "./kit.ts";
import { dominantColors } from "./palette-extract.ts";

/**
 * /snap: a brand kit from one photo, worked out on the device (the photo is never uploaded). The photo's main colors
 * become a palette with roles that pass contrast, its edges, color and light pick a type pairing from the kit fonts,
 * and the cleanest solid shape in it becomes the pattern's motif.
 */

export const TEXT_MIN = 4.5;
/** Accent and extra stand as buttons and large type on the ground: WCAG's 3:1 for large text and UI parts. */
export const UI_MIN = 3;

export type Swatch = { hex: string; share: number };
export type SnapPalette = { ground: string; accent: string; text: string; extra: string; dark: boolean; from: Swatch[] };

function fromHsl(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
const withL = (hex: string, l: number, maxS = 1) => { const [h, s] = hsl(hexToRgb(hex)); return rgbToHex(fromHsl(h, Math.min(s, maxS), l)); };

/** The color moved in lightness, hue kept, away from the ground until it reads at `min`: the closest step that passes. */
export function fitContrast(hex: string, ground: string, min: number, maxS = 1): string {
  const [, s0, l0] = hsl(hexToRgb(hex)), up = hsl(hexToRgb(ground))[2] < 0.5;
  const capped = s0 > maxS ? withL(hex, l0, maxS) : hex.toUpperCase();
  if (contrast(capped, ground) >= min) return capped;
  for (let i = 1; i <= 100; i++) {
    const l = up ? l0 + ((1 - l0) * i) / 100 : l0 - (l0 * i) / 100, c = withL(hex, l, maxS);
    if (contrast(c, ground) >= min) return c;
  }
  return up ? "#FFFFFF" : "#000000";
}

const sat = (hex: string) => hsl(hexToRgb(hex))[1];
const hueGap = (a: string, b: string) => { const d = Math.abs(hsl(hexToRgb(a))[0] - hsl(hexToRgb(b))[0]) % 360; return Math.min(d, 360 - d); };

/** Ground, accent, text and extra from a photo's RGBA pixels. Text passes 4.5:1 on the ground, accent and extra 3:1. */
export function snapPalette(px: Uint8ClampedArray): SnapPalette {
  const from = dominantColors(px, 6);
  if (!from.length) return { ground: "#0B0A0A", accent: "#FF6B35", text: "#F4F1EA", extra: "#FFB38F", dark: true, from };
  const light = from.reduce((sum, c) => sum + hsl(hexToRgb(c.hex))[2] * c.share, 0) / from.reduce((sum, c) => sum + c.share, 0);
  const dark = light < 0.55;
  // The photo's biggest color, made deep or pale enough to carry text, tinted rather than loud.
  const base = from[0].hex, [, , bl] = hsl(hexToRgb(base));
  const ground = withL(base, dark ? Math.min(bl, 0.09) : Math.max(bl, 0.95), dark ? 0.45 : 0.6);
  // The most colorful part of the photo, weighted a little by how much of it there is.
  const vivid = [...from].sort((a, b) => sat(b.hex) * (0.35 + b.share) - sat(a.hex) * (0.35 + a.share));
  const pick = vivid.find((c) => c.hex !== base && sat(c.hex) > 0.18) ?? vivid.find((c) => c.hex !== base) ?? vivid[0];
  const accent = fitContrast(pick.hex, ground, UI_MIN);
  const textFrom = [...from].sort((a, b) => contrast(b.hex, ground) - contrast(a.hex, ground))[0].hex;
  const text = fitContrast(textFrom, ground, 7, 0.25);
  const second = vivid.find((c) => c !== pick && c.hex !== base && sat(c.hex) > 0.15 && hueGap(c.hex, pick.hex) > 30);
  const extra = second ? fitContrast(second.hex, ground, UI_MIN) : fitContrast(withL(accent, hsl(hexToRgb(accent))[2] + (dark ? 0.18 : -0.18)), ground, UI_MIN);
  return { ground, accent, text, extra, dark, from };
}

/** The label color on an accent button: the ground or the text color, whichever reads better on it. */
export const onAccent = (p: Pick<SnapPalette, "ground" | "text" | "accent">) => (contrast(p.ground, p.accent) >= contrast(p.text, p.accent) ? p.ground : p.text);

export type Mood = { detail: number; color: number; light: number };
export type Pairing = { name: "Engineered" | "Loud" | "Bold" | "Quiet"; display: FontKey; body: FontKey; why: string; lines: [string, string] };

/** How busy (share of pixels on a hard edge), how colorful (mean saturation) and how light (mean lightness) a photo is, 0 to 1. */
export function photoMood(px: Uint8ClampedArray, w: number, h: number): Mood {
  const g = new Float32Array(w * h);
  let color = 0, light = 0;
  for (let i = 0; i < w * h; i++) {
    const r = px[i * 4] / 255, gr = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255, mx = Math.max(r, gr, b), mn = Math.min(r, gr, b);
    g[i] = 0.299 * r + 0.587 * gr + 0.114 * b;
    color += mx === 0 ? 0 : (mx - mn) / mx;
    light += (mx + mn) / 2;
  }
  let edges = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const at = (dx: number, dy: number) => g[(y + dy) * w + x + dx];
    const sx = at(1, -1) + 2 * at(1, 0) + at(1, 1) - at(-1, -1) - 2 * at(-1, 0) - at(-1, 1);
    const sy = at(-1, 1) + 2 * at(0, 1) + at(1, 1) - at(-1, -1) - 2 * at(0, -1) - at(1, -1);
    n++;
    if (Math.hypot(sx, sy) > 0.35) edges++;
  }
  const all = w * h || 1;
  return { detail: n ? edges / n : 0, color: color / all, light: light / all };
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Fonts from the kit's three (Bricolage Grotesque, Instrument Sans, JetBrains Mono) that fit the photo's mood. */
export function pairing(m: Mood): Pairing {
  // Cut-offs set on textured renders (0.14 to 0.52 of pixels on an edge) and flat test shots; a plain product shot lands under both.
  const busy = m.detail >= 0.25, vivid = m.color >= 0.32;
  const seen = `${pct(m.detail)} of it sits on a hard edge and its color runs at ${pct(m.color)}`;
  if (busy && !vivid) return { name: "Engineered", display: "mono", body: "text", lines: ["Built to", "the millimeter."], why: `Lots of lines and muted color read as built and exact (${seen}), so headlines are set in JetBrains Mono over Instrument Sans.` };
  if (busy) return { name: "Loud", display: "display", body: "mono", lines: ["Louder than", "the feed."], why: `Busy and colorful (${seen}), so a heavy Bricolage Grotesque headline leads and JetBrains Mono keeps the small print sharp.` };
  if (vivid) return { name: "Bold", display: "display", body: "text", lines: ["Made to", "be noticed."], why: `A few big areas of strong color (${seen}), so Bricolage Grotesque headlines with Instrument Sans for reading.` };
  return { name: "Quiet", display: "text", body: "text", lines: ["Less noise.", "More you."], why: `Soft and calm (${seen}), so one clean face, Instrument Sans, does both jobs.` };
}

export type Shape = { w: number; h: number; mask: Uint8Array; box: { x: number; y: number; w: number; h: number }; hex: string };

/**
 * Solid shapes from the photo: pixels sorted into its main colors, joined into areas, and the areas that are a clear
 * shape kept (not a sliver, not the whole frame, not cut off by the edge if it can be helped), best first. Each mask is
 * cropped to the shape's box; `box` is where it sits in the photo, as a share of its width and height.
 */
export function photoShapes(px: Uint8ClampedArray, w: number, h: number, colors: string[], most = 2): Shape[] {
  if (!colors.length) return [];
  const ink = colors.map(hexToRgb), label = new Int8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    let best = 0, bd = Infinity;
    ink.forEach((c, j) => { const d = (px[i * 4] - c[0]) ** 2 + (px[i * 4 + 1] - c[1]) ** 2 + (px[i * 4 + 2] - c[2]) ** 2; if (d < bd) { bd = d; best = j; } });
    label[i] = best;
  }
  const seen = new Uint8Array(w * h), found: (Shape & { score: number; color: number })[] = [], stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (seen[s]) continue;
    const lab = label[s], cells: number[] = [];
    let x0 = w, y0 = h, x1 = 0, y1 = 0, edge = false;
    stack.push(s); seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i - x) / w;
      cells.push(i);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (j >= 0 && !seen[j] && label[j] === lab) { seen[j] = 1; stack.push(j); }
      }
    }
    const area = cells.length / (w * h), bw = x1 - x0 + 1, bh = y1 - y0 + 1, solid = cells.length / (bw * bh);
    if (area < 0.01 || area > 0.4 || bw < 6 || bh < 6 || Math.max(bw / bh, bh / bw) > 4) continue;
    // A plain rectangle or a scatter of specks says little; a shape with some outline says more.
    const score = Math.sqrt(area) * (edge ? 0.35 : 1) * (1 - Math.abs(solid - 0.62));
    const mask = new Uint8Array(bw * bh);
    for (const i of cells) mask[((i - (i % w)) / w - y0) * bw + (i % w) - x0] = 1;
    found.push({ w: bw, h: bh, mask, box: { x: x0 / w, y: y0 / h, w: bw / w, h: bh / h }, hex: colors[lab], score, color: lab });
  }
  found.sort((a, b) => b.score - a.score);
  // One shape per color first, so two motifs differ.
  const out = found.filter((f, i) => found.findIndex((g) => g.color === f.color) === i).slice(0, most);
  return out.map(({ w, h, mask, box, hex }) => ({ w, h, mask, box, hex }));
}

/** A disc, for photos with no clear shape (fog, a flat wall). */
export function discShape(side = 24): Shape {
  const mask = new Uint8Array(side * side), r = side / 2;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) mask[y * side + x] = Math.hypot(x + 0.5 - r, y + 0.5 - r) <= r ? 1 : 0;
  return { w: side, h: side, mask, box: { x: 0, y: 0, w: 0, h: 0 }, hex: "#000000" };
}

/** The kit in the studio's stored form: ground, accent, text, extra (the order of the roles). */
export const snapColors = (p: SnapPalette) => [p.ground, p.accent, p.text, p.extra];

const SAMPLE_STORED = { id: "kit_sample", name: "Lumeo sample", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false, logo: { src: "/lumeo-icon.svg", aspect: 1, name: "lumeo-icon.svg" }, display: "display", body: "text" };
const MAX_KITS = 40;

/**
 * The studio's kit library (its localStorage value) with this kit added and made active, so /studio and /design open
 * on it. Everything else in the library is left as it was. Null when the library is full.
 */
export function addToLibrary(raw: string | null, kit: { id: string; name: string; colors: string[]; logo: { src: string; aspect: number; name: string }; display: FontKey; body: FontKey }): string | null {
  let store: { kits?: unknown[]; activeId?: string; doc?: unknown } = {};
  try { const o = raw ? JSON.parse(raw) : null; if (o && typeof o === "object" && Array.isArray(o.kits)) store = o; } catch { /* a broken value is replaced */ }
  const kits = store.kits?.length ? store.kits : [SAMPLE_STORED];
  if (kits.length >= MAX_KITS) return null;
  return JSON.stringify({ ...store, doc: store.doc ?? { text: "Weekend update: v2 is live", formatId: "post-16x9", style: "glow" }, kits: [...kits, { ...kit, useExtra: true }], activeId: kit.id });
}

export const NAME_MAX = 24;
export const cleanSnapName = (v: string) => v.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
