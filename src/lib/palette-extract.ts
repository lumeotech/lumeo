import { contrast, hexToRgb, luminance, rgbToHex, type RGB } from "./color.ts";
import type { LogoInk } from "./kit.ts";
import { LOGO_MIN_CONTRAST } from "./layout.ts";

/**
 * Colors from a logo, computed on the device (k-means over the logo's opaque pixels; the file never leaves the
 * browser). suggestKit turns the clusters into a starting kit: a dark or light ground, the most vivid color as the
 * accent, and the text color with the best contrast on that ground.
 */

export function dominantColors(pixels: Uint8ClampedArray, k = 5, iterations = 12): { hex: string; share: number }[] {
  const pts: RGB[] = [];
  for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 3] >= 128) pts.push([pixels[i], pixels[i + 1], pixels[i + 2]]);
  if (!pts.length) return [];
  const step = Math.max(1, Math.floor(pts.length / 4000));
  const sample = pts.filter((_, i) => i % step === 0);
  // Deterministic seeds: spread across the sorted-by-luminance sample.
  const sorted = [...sample].sort((a, b) => luminance(a) - luminance(b));
  let centers: RGB[] = Array.from({ length: Math.min(k, sorted.length) }, (_, i) => sorted[Math.floor(((i + 0.5) / Math.min(k, sorted.length)) * sorted.length)]);
  let counts: number[] = [];
  for (let it = 0; it < iterations; it++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const p of sample) {
      let best = 0, bd = Infinity;
      centers.forEach((c, j) => { const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (d < bd) { bd = d; best = j; } });
      const s = sums[best];
      s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    centers = sums.map((s, j) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : centers[j]) as RGB);
    counts = sums.map((s) => s[3]);
  }
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  return centers
    .map((c, i) => ({ hex: rgbToHex(c.map((v) => Math.round(v)) as RGB).toUpperCase(), share: counts[i] / total }))
    .filter((c) => c.share > 0.02)
    .sort((a, b) => b.share - a.share);
}

const saturation = ([r, g, b]: RGB) => { const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255; return mx === 0 ? 0 : (mx - mn) / mx; };

/** `bare`: the logo has no plate of its own, so at least half of it has to show on the ground (as logoCheck asks). */
export function suggestKit(colors: { hex: string; share?: number }[], minContrast = 4.5, bare = false): string[] {
  const rgb = colors.map((c) => ({ hex: c.hex, share: c.share ?? 1 / colors.length, c: hexToRgb(c.hex) }));
  const dark = rgb.filter((x) => luminance(x.c) < 0.06).sort((a, b) => luminance(a.c) - luminance(b.c))[0];
  // A logo that is dark all over would vanish on its own color: it stands on a light ground.
  const seen = rgb.filter((x) => contrast(x.hex, dark?.hex ?? "#0B0A0A") > 1.8).reduce((sum, x) => sum + x.share, 0);
  const ground = seen < (bare ? 0.5 : 0.15) ? "#F4F1EA" : dark?.hex ?? "#0B0A0A";
  const vivid = [...rgb].filter((x) => x.hex !== ground).sort((a, b) => saturation(b.c) - saturation(a.c))[0];
  const accent = vivid && saturation(vivid.c) > 0.25 ? vivid.hex : (vivid?.hex ?? "#FF6B35");
  const textOptions = ["#F4F1EA", "#FFFFFF", "#0B0A0A", ...rgb.map((x) => x.hex)];
  const text = textOptions.sort((a, b) => contrast(b, ground) - contrast(a, ground))[0];
  return contrast(text, ground) >= minContrast ? [ground, accent, text] : [ground, accent, "#F4F1EA"];
}

/** suggestKit with the fourth color: the logo's second vivid color, or a lighter or darker shade of the accent. */
export function logoKit(colors: { hex: string; share?: number }[], minContrast = 4.5, bare = false): string[] {
  const kit = suggestKit(colors, minContrast, bare), at = hexToRgb(kit[1]);
  const second = colors.filter((x) => saturation(hexToRgb(x.hex)) > 0.25 && Math.hypot(...hexToRgb(x.hex).map((v, i) => v - at[i])) > 90 && contrast(x.hex, kit[0]) > 1.5).sort((a, b) => saturation(hexToRgb(b.hex)) - saturation(hexToRgb(a.hex)))[0];
  const to = luminance(at) > 0.6 ? 0 : 255;
  return [...kit, second?.hex ?? rgbToHex(at.map((v) => Math.round(v + (to - v) * 0.4)) as RGB).toUpperCase()];
}

/** The background a logo file brings with it (an app icon's square, a round avatar): its color when the middle of all four edges is the same solid color, else null. */
export function plateOf(px: Uint8ClampedArray, w: number, h: number): string | null {
  const at = (x: number, y: number) => { const i = (Math.floor(y) * w + Math.floor(x)) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]]; };
  const e = [at(w / 2, 2), at(w - 3, h / 2), at(w / 2, h - 3), at(2, h / 2)];
  if (e.some((p) => !(p[3] > 250) || Math.hypot(p[0] - e[0][0], p[1] - e[0][1], p[2] - e[0][2]) > 24)) return null;
  return rgbToHex([e[0][0], e[0][1], e[0][2]]);
}

/**
 * The colors the logo check measures against the ground (logoCheck in layout.ts). A logo on its own plate (a filled
 * square, squircle or disc with a mark that reads on it, like an app icon) has none: its mark never meets the ground.
 */
export function logoInk(px: Uint8ClampedArray, w: number, h: number): LogoInk {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, area = 0;
  for (let i = 0; i < w * h; i++) {
    if (px[i * 4 + 3] < 128) continue;
    const x = i % w, y = Math.floor(i / w);
    area++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const colors = dominantColors(px);
  // A disc fills 79% of its box. Two colors this far apart cannot both be lost on one ground.
  const filled = area / ((x1 - x0 + 1) * (y1 - y0 + 1)) >= 0.75;
  if (filled && colors.some((a) => colors.some((b) => contrast(a.hex, b.hex) >= LOGO_MIN_CONTRAST ** 2))) return [];
  return colors.map((c) => ({ hex: c.hex, share: Math.round(c.share * 1000) / 1000 }));
}
