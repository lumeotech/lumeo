/** Color helpers: WCAG contrast, blending and rough names for prompts. Pure, no dependencies. */

export type RGB = [number, number, number];

export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const rgbToHex = ([r, g, b]: RGB) =>
  "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();

function channel(v: number) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(c: RGB) {
  return 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
}

export function contrast(a: RGB | string, b: RGB | string) {
  const la = luminance(typeof a === "string" ? hexToRgb(a) : a);
  const lb = luminance(typeof b === "string" ? hexToRgb(b) : b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** `top` at `alpha` over `under`. */
export const blend = (top: RGB, under: RGB, alpha: number): RGB =>
  [0, 1, 2].map((i) => top[i] * alpha + under[i] * (1 - alpha)) as RGB;

/**
 * Worst-case contrast of `text` on a scrim of `scrim` at `alpha` laid over an unknown image: the image pixel can be
 * anything from black to white, so both extremes are checked and the lower ratio is returned.
 */
export function worstContrastOnScrim(text: string, scrim: string, alpha: number) {
  const t = hexToRgb(text), s = hexToRgb(scrim);
  return Math.min(contrast(t, blend(s, [0, 0, 0], alpha)), contrast(t, blend(s, [255, 255, 255], alpha)));
}

export function hsl([r, g, b]: RGB): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}

const HUES: [number, string][] = [
  [15, "red"], [40, "orange"], [55, "amber"], [70, "yellow"], [95, "lime"], [150, "green"], [180, "teal"],
  [200, "cyan"], [235, "blue"], [255, "indigo"], [280, "violet"], [300, "purple"], [330, "magenta"], [350, "pink"], [360, "red"],
];

/** A rough English name for a color ("deep purple", "pale pink", "cream"), since image models read words, not hex. */
export function colorName(hex: string) {
  const [h, s, l] = hsl(hexToRgb(hex));
  if (s < 0.12) return l < 0.12 ? "black" : l > 0.92 ? "white" : l > 0.7 ? "light grey" : l < 0.35 ? "charcoal" : "grey";
  if (l > 0.85 && h >= 25 && h <= 60) return "cream";
  const hue = HUES.find(([lim]) => h < lim)![1];
  const tone = l < 0.25 ? "deep " : l < 0.4 ? "dark " : l > 0.82 ? "pale " : l > 0.68 ? "light " : "";
  return tone + hue;
}
