/**
 * A small GIF encoder: one palette per file (the flat brand colors kept exactly, the rest split by variance), a light
 * ordered dither that does not crawl between frames, only the part of a frame that changed, and LZW. Pure, so the
 * worker and the tests run the same code.
 */

/** What X takes as a GIF (docs.x.com, media best practices). */
export const X_GIF = { bytes: 15_000_000, width: 1280, height: 1080, frames: 350 };
export const GIF_WIDTHS = [480, 640, 800] as const;
export const GIF_FPS = [10, 12, 15] as const;
export const GIF_DEFAULT = { width: 800, fps: 12 };

/** A GIF's pixels for a frame of this shape: `width` wide, less when that would be taller than X takes. */
export function gifSize(w: number, h: number, width: number) {
  const k = Math.min(width / w, X_GIF.height / h);
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/** Each frame's time in hundredths of a second, GIF's own unit: 12 a second comes out as 8, 9, 8, so the length stays right. */
export const gifDelays = (frames: number, fps: number) =>
  Array.from({ length: frames }, (_, i) => Math.round(((i + 1) * 100) / fps) - Math.round((i * 100) / fps));

/** "lumeo-sample-800x450-video.gif": the kit, the size, what it is. */
export const exportName = (kit: string, size: { width: number; height: number }, kind: string, ext: string) =>
  `${kit.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "kit"}-${size.width}x${size.height}-${kind}.${ext}`;

// ---- palette ---------------------------------------------------------------------------------------------------

type Pixels = Uint8ClampedArray | Uint8Array;
/** Colors as 0xRRGGBB; `exact` are the first ones, taken from the picture as they are. */
export type Palette = { colors: number[]; exact: number };

/** At most this many pixels are counted, spread over every sample. */
const COUNTED = 4_000_000;

/**
 * The colors of a GIF, from sample frames (RGBA). A color that covers half a percent of the picture or more is kept
 * exactly: the kit's flat areas must not shift. The others are split where they spread the most until `max` is reached.
 */
export function buildPalette(samples: Pixels[], max = 255): Palette {
  const total = samples.reduce((s, p) => s + p.length / 4, 0), step = Math.ceil(total / COUNTED) | 1; // odd, so it does not fall on the same columns of every row
  const count = new Map<number, number>();
  let seen = 0;
  for (const p of samples) for (let i = 0; i < p.length; i += 4 * step) {
    if (p[i + 3] < 128) continue;
    const c = (p[i] << 16) | (p[i + 1] << 8) | p[i + 2];
    count.set(c, (count.get(c) ?? 0) + 1);
    seen++;
  }
  if (!count.size) return { colors: [0], exact: 1 };
  if (count.size <= max) return { colors: [...count.keys()], exact: count.size };
  const flat = [...count].filter(([, n]) => n >= seen * 0.005).sort((a, b) => b[1] - a[1]).slice(0, Math.min(48, max >> 1)).map(([c]) => c);
  for (const c of flat) count.delete(c);
  // By its square root, so a small logo's colors are not outvoted by a large soft background.
  for (const [c, n] of count) count.set(c, Math.sqrt(n));

  type Box = { px: [number, number][]; axis: number; mean: number; spread: number; avg: number };
  const box = (px: [number, number][]): Box => {
    let n = 0; const sum = [0, 0, 0], sq = [0, 0, 0];
    for (const [c, k] of px) { n += k; for (let a = 0; a < 3; a++) { const v = (c >> (16 - 8 * a)) & 255; sum[a] += v * k; sq[a] += v * v * k; } }
    const vs = sum.map((s, a) => sq[a] - (s * s) / n), axis = vs.indexOf(Math.max(...vs)), m = sum.map((s) => s / n);
    return { px, axis, mean: m[axis], spread: px.length > 1 ? vs[0] + vs[1] + vs[2] : 0, avg: (Math.round(m[0]) << 16) | (Math.round(m[1]) << 8) | Math.round(m[2]) };
  };
  const boxes = [box([...count])];
  while (boxes.length < max - flat.length) {
    let at = 0;
    boxes.forEach((b, i) => { if (b.spread > boxes[at].spread) at = i; });
    const b = boxes[at];
    if (b.spread <= 0) break;
    const low: [number, number][] = [], high: [number, number][] = [], shift = 16 - 8 * b.axis;
    for (const x of b.px) (((x[0] >> shift) & 255) <= b.mean ? low : high).push(x);
    if (!low.length || !high.length) { b.spread = 0; continue; }
    boxes[at] = box(low);
    boxes.push(box(high));
  }
  return { colors: [...flat, ...boxes.map((b) => b.avg)], exact: flat.length };
}

// prettier-ignore
const BAYER = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21].map((v) => (v + 0.5) / 64 - 0.5);

/** Turns RGBA frames into palette indices. `clear` is the index for see-through pixels. */
function mapper({ colors, exact }: Palette, clear: number) {
  const known = new Map(colors.slice(0, exact).map((c, i) => [c, i]));
  const near = new Int16Array(1 << 18).fill(-1); // 6 bits a channel, filled as colors come
  const nearest = (r: number, g: number, b: number) => {
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    if (near[key] >= 0) return near[key];
    let best = 0, d = Infinity;
    for (let i = 0; i < colors.length; i++) {
      const c = colors[i], dr = r - (c >> 16), dg = g - ((c >> 8) & 255), db = b - (c & 255), e = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (e < d) { d = e; best = i; }
    }
    return (near[key] = best);
  };
  let spread = -1; // how strong the dither is: from how far the palette is from the first frame's colors
  const measure = (px: Pixels) => {
    let sum = 0, n = 0;
    for (let i = 0; i < px.length; i += 4 * 97) {
      if (px[i + 3] < 128 || known.has((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])) continue;
      const c = colors[nearest(px[i], px[i + 1], px[i + 2])];
      sum += Math.abs(px[i] - (c >> 16)) + Math.abs(px[i + 1] - ((c >> 8) & 255)) + Math.abs(px[i + 2] - (c & 255)); n++;
    }
    return n ? Math.min(14, sum / n) : 0;
  };
  const byte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
  return (px: Pixels, width: number): Uint8Array => {
    if (spread <= 0) spread = measure(px);
    const out = new Uint8Array(px.length / 4);
    let last = -1, flat = -1; // the color before, and its index when it is an exact one
    for (let i = 0, o = 0; i < out.length; i++, o += 4) {
      if (px[o + 3] < 128) { out[i] = clear; continue; }
      const r = px[o], g = px[o + 1], b = px[o + 2], c = (r << 16) | (g << 8) | b;
      if (c !== last) { last = c; flat = known.get(c) ?? -1; }
      if (flat >= 0) { out[i] = flat; continue; }
      const d = BAYER[(((i / width) & 7) << 3) | (i % width & 7)] * spread;
      out[i] = nearest(byte(r + d), byte(g + d), byte(b + d));
    }
    return out;
  };
}

// ---- LZW -------------------------------------------------------------------------------------------------------

/** GIF's LZW: codes from `min` + 1 bits up to 12, packed low bit first, the table started over when it is full. */
export function lzw(px: Uint8Array, min: number): Uint8Array {
  const clear = 1 << min, end = clear + 1;
  let out = new Uint8Array(Math.max(64, px.length >> 2)), at = 0, acc = 0, bits = 0, size = min + 1, next = end + 1, gen = 1;
  // (prefix code, next pixel) to code; an entry counts only in the generation that wrote it, so a restart costs nothing.
  const table = new Int32Array(4096 << 8);
  const put = (code: number) => {
    acc |= code << bits; bits += size;
    while (bits >= 8) {
      if (at === out.length) { const more = new Uint8Array(out.length * 2); more.set(out); out = more; }
      out[at++] = acc & 255; acc >>>= 8; bits -= 8;
    }
  };
  put(clear);
  let code = px[0];
  for (let i = 1; i < px.length; i++) {
    const key = (code << 8) | px[i], hit = table[key];
    if (hit >>> 12 === gen) { code = hit & 4095; continue; }
    put(code);
    if (next < 4096) {
      if (next === 1 << size) size++;
      table[key] = (gen << 12) | next++;
    } else { put(clear); gen++; size = min + 1; next = end + 1; }
    code = px[i];
  }
  put(code);
  if (next === 1 << size && size < 12) size++;
  put(end);
  size = 8; if (bits > 0) put(0);
  return out.slice(0, at);
}

// ---- the file --------------------------------------------------------------------------------------------------

type Box = { x: number; y: number; w: number; h: number };

/** The smallest box holding every index for which `on` is true; one pixel when there is none. */
function boxOf(width: number, height: number, on: (i: number) => boolean): Box | null {
  let x0 = width, x1 = -1, y0 = height, y1 = -1;
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) if (on(i)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Writes a GIF frame by frame. An opaque one draws only what changed since the frame before; a see-through one clears
 * each frame before the next. A frame like the one before only makes that one last longer.
 */
export function gifWriter(width: number, height: number, palette: Palette, opts: { transparent?: boolean; loop?: boolean } = {}) {
  const clear = palette.colors.length, depth = Math.max(2, Math.ceil(Math.log2(clear + 1))), map = mapper(palette, clear);
  const parts: Uint8Array[] = [];
  let size = 0, before: Uint8Array | null = null, held: { px: Uint8Array; box: Box; delay: number } | null = null;
  const push = (p: Uint8Array | number[]) => { const b = p instanceof Uint8Array ? p : Uint8Array.from(p); parts.push(b); size += b.length; };
  const u16 = (n: number) => [n & 255, n >> 8];

  push([...new TextEncoder().encode("GIF89a"), ...u16(width), ...u16(height), 0xf0 | (depth - 1), clear, 0]);
  const table = new Uint8Array(3 << depth);
  palette.colors.forEach((c, i) => table.set([c >> 16, (c >> 8) & 255, c & 255], i * 3));
  push(table);
  if (opts.loop !== false) push([0x21, 0xff, 11, ...new TextEncoder().encode("NETSCAPE2.0"), 3, 1, 0, 0, 0]);

  const flush = () => {
    if (!held) return;
    const { px, box, delay } = held;
    push([0x21, 0xf9, 4, ((opts.transparent ? 2 : 1) << 2) | 1, ...u16(Math.min(65535, delay)), clear, 0]);
    push([0x2c, ...u16(box.x), ...u16(box.y), ...u16(box.w), ...u16(box.h), 0, depth]);
    const data = lzw(px, depth);
    for (let i = 0; i < data.length; i += 255) { const b = data.subarray(i, i + 255); push([b.length]); push(b); }
    push([0]);
    held = null;
  };
  return {
    get bytes() { return size; },
    /** `delay` in hundredths of a second. */
    add(rgba: Pixels, delay: number) {
      const px = map(rgba, width), was = before;
      const changed = was ? boxOf(width, height, (i) => px[i] !== was[i]) : { x: 0, y: 0, w: width, h: height };
      before = px;
      if (!changed && held) { held.delay += delay; return; }
      flush();
      const box = (opts.transparent ? boxOf(width, height, (i) => px[i] !== clear) : changed) ?? { x: 0, y: 0, w: 1, h: 1 };
      const cut = new Uint8Array(box.w * box.h);
      for (let y = 0, o = 0; y < box.h; y++) for (let x = 0, i = (box.y + y) * width + box.x; x < box.w; x++, i++, o++) cut[o] = !opts.transparent && was && px[i] === was[i] ? clear : px[i];
      held = { px: cut, box, delay };
    },
    finish(): Uint8Array {
      flush();
      push([0x3b]);
      const out = new Uint8Array(size);
      let o = 0;
      for (const p of parts) { out.set(p, o); o += p.length; }
      return out;
    },
  };
}

// ---- size before the export --------------------------------------------------------------------------------------

/** Which frames an estimate looks at: the first, and up to `max` of the others spread evenly, each with the one before it. */
export function estimateFrames(frames: number, max = 24): number[] {
  const n = Math.min(max, frames - 1);
  return Array.from({ length: Math.max(0, n) }, (_, i) => 1 + Math.floor(((i + 0.5) * (frames - 1)) / n));
}

/** The size of a GIF of `frames` frames, from its first frame and `pairs` of neighbours ([frame before, frame]) encoded for real. */
export function estimateGif(width: number, height: number, frames: number, first: Pixels, pairs: [Pixels, Pixels][]): number {
  const palette = buildPalette([first, ...pairs.map((p) => p[1])]);
  const one = (list: Pixels[]) => { const w = gifWriter(width, height, palette); for (const p of list) w.add(p, 8); return w.finish().length; };
  const head = one([first]);
  const added = pairs.reduce((s, [a, b]) => s + one([a, b]) - one([a]), 0);
  return Math.round(head + (pairs.length ? (added / pairs.length) * (frames - 1) : 0));
}

/** What to change when a GIF is more than X takes: a smaller width that fits, else a shorter length. Null when it is fine. */
export function gifAdvice(g: { bytes: number; frames: number; width: number; seconds: number; fps: number }): string | null {
  const mb = (n: number) => (n / 1e6).toFixed(1);
  if (g.bytes > X_GIF.bytes) {
    const smaller = [...GIF_WIDTHS].reverse().find((w) => w < g.width && g.bytes * (w / g.width) ** 2 < X_GIF.bytes * 0.95);
    const secs = Math.max(1, Math.floor((g.seconds * X_GIF.bytes * 0.95) / g.bytes));
    return `About ${mb(g.bytes)} MB, and X stops at 15 MB. ${smaller ? `Try ${smaller} px, or` : "Try"} a video of ${secs} s or less.`;
  }
  if (g.frames > X_GIF.frames) return `${g.frames} frames, and X takes ${X_GIF.frames}. Keep it under ${Math.floor(X_GIF.frames / g.fps)} s${g.fps > GIF_FPS[0] ? `, or use ${GIF_FPS[0]} fps` : ""}.`;
  return null;
}
