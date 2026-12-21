import { cleanSpec, STYLES, type StyleId, type TypeSpec } from "./spec.ts";

/** Looks at a logo the way a type designer would (corners, curves, stroke, pieces) and picks where its font starts. */

export type Traits = {
  /** Share of the outline that bends, and share that is straight but neither level nor upright. */
  curved: number; slanted: number;
  /** Hard corners, and separate pieces. */
  corners: number; pieces: number;
  /** Mean stroke, as a share of the logo's longer side. */
  stroke: number;
  aspect: number;
};
export type Start = { style: StyleId; spec: TypeSpec; reasons: string[] };

const far = (d: Uint8ClampedArray, i: number, c: number[]) => Math.abs(d[i] - c[0]) + Math.abs(d[i + 1] - c[1]) + Math.abs(d[i + 2] - c[2]) > 90;

/** Which pixels are logo. A mark on a filled tile or an opaque picture is read as the mark, not the tile. */
function ink(d: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const m = new Uint8Array(w * h), box = [w, h, 0, 0], tones = new Map<number, number>();
  let n = 0;
  for (let i = 0; i < w * h; i++) {
    if (d[i * 4 + 3] < 128) continue;
    const x = i % w, y = (i - x) / w, tone = ((d[i * 4] >> 4) << 8) | ((d[i * 4 + 1] >> 4) << 4) | (d[i * 4 + 2] >> 4);
    m[i] = 1; n++;
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    tones.set(tone, (tones.get(tone) ?? 0) + 1);
  }
  if (n < 0.7 * (box[2] - box[0] + 1) * (box[3] - box[1] + 1)) return m;
  const t = [...tones].sort((a, b) => b[1] - a[1])[0][0], ground = [(t >> 8) * 16 + 8, ((t >> 4) & 15) * 16 + 8, (t & 15) * 16 + 8];
  const mark = m.map((v, i) => (v && far(d, i * 4, ground) ? 1 : 0));
  return mark.reduce((a, b) => a + b, 0) > n * 0.02 ? mark : m;
}

/** The outlines of the ink, as closed runs of points on the pixel grid. */
function outlines(m: Uint8Array, w: number, h: number): [number, number][][] {
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1, W = w + 1, next = new Map<number, number[]>();
  const edge = (x0: number, y0: number, x1: number, y1: number) => { const k = y0 * W + x0, l = next.get(k), v = y1 * W + x1; if (l) l.push(v); else next.set(k, [v]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!at(x, y)) continue;
    if (!at(x, y - 1)) edge(x, y, x + 1, y);
    if (!at(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
    if (!at(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
    if (!at(x - 1, y)) edge(x, y + 1, x, y);
  }
  const runs: [number, number][][] = [];
  for (const first of next.keys()) {
    const run: [number, number][] = [];
    for (let k = first; next.get(k)?.length; ) { run.push([k % W, Math.floor(k / W)]); k = next.get(k)!.pop()!; }
    if (run.length > 24) runs.push(run);
  }
  return runs;
}

export function readLogo(d: Uint8ClampedArray, w: number, h: number): Traits | null {
  const m = ink(d, w, h), area = m.reduce((a, b) => a + b, 0);
  if (area < 60) return null;
  const runs = outlines(m, w, h);
  let length = 0, curved = 0, slanted = 0, corners = 0, pieces = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const run of runs) {
    const n = run.length, mean = (r: [number, number][], i: number, s: number): [number, number] => { let x = 0, y = 0; for (let j = -s; j <= s; j++) { const p = r[(i + j + n * 4) % n]; x += p[0]; y += p[1]; } return [x / (2 * s + 1), y / (2 * s + 1)]; };
    const p = run.map((_, i) => mean(run, i, 3)), to = (i: number, j: number) => { const a = p[(i + n) % n], b = p[(j + n) % n]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
    const bend = (i: number, s: number) => { const t = to(i, i + s) - to(i - s, i); return Math.abs(Math.atan2(Math.sin(t), Math.cos(t))); };
    const step = Math.min(8, Math.floor(n / 6)), wide = Math.min(30, Math.floor(n / 5)), sharp = p.map((_, i) => bend(i, step)), hard: number[] = [];
    let turned = 0;
    sharp.forEach((v, i) => {
      const x = p[i][0], y = p[i][1]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      turned += p[i][0] * p[(i + 1) % n][1] - p[(i + 1) % n][0] * p[i][1];
      if (v < 0.75) return;
      for (let j = 1; j <= step; j++) if (sharp[(i + j) % n] > v || sharp[(i - j + n) % n] >= v) return;
      hard.push(i);
    });
    corners += hard.length;
    if (turned > 0) pieces++;
    p.forEach((q, i) => {
      const b = p[(i + 1) % n], l = Math.hypot(b[0] - q[0], b[1] - q[1]);
      length += l;
      if (hard.some((c) => Math.min(Math.abs(c - i), n - Math.abs(c - i)) < wide)) { const a = Math.abs(Math.sin(2 * to(i, i + 4))); if (a > 0.45) slanted += l; return; }
      if (bend(i, wide) > 0.1) curved += l;
      else if (Math.abs(Math.sin(2 * to(i - wide, i + wide))) > 0.3) slanted += l;
    });
  }
  if (!length) return null;
  return { curved: curved / length, slanted: slanted / length, corners, pieces, stroke: (2 * area) / length / Math.max(x1 - x0, y1 - y0), aspect: (x1 - x0) / Math.max(1, y1 - y0) };
}

const base = (id: StyleId) => STYLES.find((s) => s.id === id)!;

/** The starting font for a logo, with the reason for each choice in plain words. */
export function startFrom(t: Traits | null): Start {
  if (!t) return { style: "block", spec: base("block").spec, reasons: ["Block to start with, because this kit has no logo to read yet."] };
  const reasons: string[] = [], soft = t.corners <= Math.max(1, t.pieces * 0.5);
  let style: StyleId;
  if (soft) { style = "round"; reasons.push(t.curved > 0.6 ? "Round letters, because your logo is all curves." : "Round ends, because your logo has no hard corners."); }
  else if (t.curved > 0.4) { style = "contrast"; reasons.push("Thick and thin strokes, because the curves in your logo run into sharp points."); }
  else if (t.slanted > 0.3) { style = "cut"; reasons.push("Cut corners, because your logo is drawn with slanted edges."); }
  else if (t.aspect > 1.9) { style = "wide"; reasons.push("Wide, square letters, because your logo is much wider than it is tall."); }
  else { style = "block"; reasons.push("Square shoulders and sharp corners, because your logo has straight sides."); }
  const s = base(style).spec, heavy = Math.min(1, Math.max(0, (t.stroke - 0.05) / 0.2)), weight = Math.round(s.weight * (0.78 + heavy * 0.38)), next: TypeSpec = { ...s, weight };
  if (heavy < 0.3) reasons.push("A lighter stroke, because the lines in your logo are thin.");
  else if (heavy > 0.7) reasons.push("A heavy stroke, because your logo is one solid shape.");
  if (style !== "round" && style !== "contrast" && t.pieces >= 3) { next.detail = "slice"; reasons.push("A slit through every letter, because your logo is built from separate pieces."); }
  else if (style === "block") reasons.push("Ink traps in the tight corners, so heavy letters stay clear when they are small.");
  else if (style === "cut") reasons.push("Slanted stroke ends, to echo those edges.");
  if (style !== "wide" && t.aspect < 0.72) { next.width = Math.round(s.width * 88) / 100; reasons.push("A little narrow, because your logo is taller than it is wide."); }
  return { style, spec: cleanSpec(next), reasons };
}
