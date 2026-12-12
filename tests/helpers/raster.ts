import type { Px } from "../../src/lib/audit.ts";
import { hexToRgb } from "../../src/lib/color.ts";
import type { OcrLine } from "../../src/lib/figure-read.ts";
import { measure, mockBackground, type BgStyle, type Layer, type Layout } from "../../src/lib/layout.ts";

/**
 * A small software raster of a layout plan, for tests: fills, gradients and the preview background are painted with
 * real alpha blending; text is painted as vertical strokes of ink inside each line's box (like letters), and the
 * same boxes are returned as what an OCR pass would read. The logo is painted as a block of the kit text color.
 */
export function rasterize(l: Layout, palette: string[], style: BgStyle, seed: number, scale = 0.25): { px: Px; ocr: OcrLine[]; logo: { x0: number; y0: number; x1: number; y1: number } | null } {
  const w = Math.round(l.width * scale), h = Math.round(l.height * scale);
  const data = new Float32Array(w * h * 3);
  const blend = (x: number, y: number, hex: string, a: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h || a <= 0) return;
    const [r, g, b] = hexToRgb(hex), i = (y * w + x) * 3;
    data[i] += (r - data[i]) * a; data[i + 1] += (g - data[i + 1]) * a; data[i + 2] += (b - data[i + 2]) * a;
  };
  const stopAt = (stops: [number, number][], t: number) => {
    if (t <= stops[0][0]) return stops[0][1];
    for (let k = 1; k < stops.length; k++) {
      const [o1, a1] = stops[k], [o0, a0] = stops[k - 1];
      if (t <= o1) return o1 === o0 ? a1 : a0 + ((t - o0) / (o1 - o0)) * (a1 - a0);
    }
    return stops[stops.length - 1][1];
  };
  const paint = (x: Layer) => {
    if (x.type === "fill") {
      const r = x.rect, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      for (let py = Math.floor(r.y * scale); py < Math.ceil((r.y + r.h) * scale); py++) for (let px = Math.floor(r.x * scale); px < Math.ceil((r.x + r.w) * scale); px++) {
        const X = (px + 0.5) / scale, Y = (py + 0.5) / scale;
        if (X < r.x || X > r.x + r.w || Y < r.y || Y > r.y + r.h) continue;
        if (x.shape === "circle" && ((X - cx) / (r.w / 2)) ** 2 + ((Y - cy) / (r.h / 2)) ** 2 > 1) continue;
        blend(px, py, x.color, x.opacity);
      }
    } else if (x.type === "gradient") {
      const r = x.rect;
      for (let py = Math.max(0, Math.floor(r.y * scale)); py < Math.min(h, Math.ceil((r.y + r.h) * scale)); py++) for (let px = Math.max(0, Math.floor(r.x * scale)); px < Math.min(w, Math.ceil((r.x + r.w) * scale)); px++) {
        const X = (px + 0.5) / scale, Y = (py + 0.5) / scale;
        const t = x.dir === "x" ? (X - r.x) / r.w : x.dir === "y" ? (Y - r.y) / r.h : Math.hypot((X - r.x - r.w / 2) / (r.w / 2), (Y - r.y - r.h / 2) / (r.h / 2));
        if (t < 0 || t > 1) continue;
        blend(px, py, x.color, stopAt(x.stops, t));
      }
    } else if (x.type === "logo") {
      // A pattern tile stands in as its cell washed at the mark's opacity (a mark covers about half its cell).
      paint({ type: "fill", shape: "rect", rect: x.rect, color: palette[2] ?? palette[0], opacity: x.mark ? x.mark.opacity * 0.5 : 1, radius: 0 });
    } else if (x.type === "text") {
      const b = x.block;
      for (const ln of b.lines) {
        const lw = measure(ln.text, b.size, b.font, b.letterSpacing) * 0.92, x0 = b.anchor === "middle" ? ln.x - lw / 2 : ln.x;
        const top = ln.y - b.size * 0.72, bh = b.size * 0.72;
        for (let px = Math.floor(x0 * scale); px < (x0 + lw) * scale; px += 3) {
          for (let py = Math.floor(top * scale); py < (top + bh) * scale; py++) blend(px, py, b.color, 1);
        }
      }
    }
  };
  for (const x of l.layers) {
    if ("hidden" in x && x.hidden) continue;
    if (x.type === "background") mockBackground(palette, l.width, l.height, seed, style).forEach(paint);
    else paint(x);
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    out[p * 4] = Math.round(data[p * 3]); out[p * 4 + 1] = Math.round(data[p * 3 + 1]); out[p * 4 + 2] = Math.round(data[p * 3 + 2]); out[p * 4 + 3] = 255;
  }
  const ocr: OcrLine[] = l.layers.flatMap((x) => {
    if (x.type !== "text" || x.hidden) return [];
    const b = x.block;
    return b.lines.map((ln) => {
      const lw = measure(ln.text, b.size, b.font, b.letterSpacing) * 0.92, x0 = b.anchor === "middle" ? ln.x - lw / 2 : ln.x;
      return { words: [{ text: ln.text, confidence: 95, bbox: { x0: x0 * scale, y0: (ln.y - b.size * 0.72) * scale, x1: (x0 + lw) * scale, y1: ln.y * scale } }] };
    });
  });
  const lg = l.layers.find((x) => x.type === "logo");
  const logo = lg && lg.type === "logo" ? { x0: lg.rect.x * scale, y0: lg.rect.y * scale, x1: (lg.rect.x + lg.rect.w) * scale, y1: (lg.rect.y + lg.rect.h) * scale } : null;
  return { px: { data: out, width: w, height: h }, ocr, logo };
}
