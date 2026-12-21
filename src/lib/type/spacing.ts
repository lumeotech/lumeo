import type { Cmd } from "./geometry.ts";
import { CAP, DESC } from "./glyphs.ts";

/**
 * The white between letters. Every side gets the space that makes its white area the same as a straight stem's, then
 * pairs that still look too open or too tight (AV, To, L') get a kern.
 */

const STEP = 20, LOW = DESC - 20, ROWS = Math.ceil((CAP * 1.16 - LOW) / STEP), row = (y: number) => Math.round((y - LOW) / STEP);
const FAR = 9999;
/** Leftmost and rightmost ink on each line of a glyph. */
type Side = { l: number[]; r: number[] };

function sides(cmds: Cmd[]): Side {
  const l = Array<number>(ROWS).fill(FAR), r = Array<number>(ROWS).fill(-FAR);
  let x = 0, y = 0, sx = 0, sy = 0;
  const line = (x1: number, y1: number) => {
    const a = Math.min(y, y1), b = Math.max(y, y1);
    for (let i = Math.max(0, Math.ceil((a - LOW) / STEP)); i < ROWS && LOW + i * STEP <= b; i++) {
      const q = b - a < 0.01 ? [x, x1] : [x + ((x1 - x) * (LOW + i * STEP - y)) / (y1 - y)];
      l[i] = Math.min(l[i], ...q); r[i] = Math.max(r[i], ...q);
    }
    x = x1; y = y1;
  };
  for (const c of cmds) {
    if (c[0] === "M") { if (y !== sy || x !== sx) line(sx, sy); x = sx = c[1]; y = sy = c[2]; }
    else if (c[0] === "L") line(c[1], c[2]);
    else {
      const [, x1, y1, x2, y2, x3, y3] = c, x0 = x, y0 = y;
      for (let n = 1; n <= 10; n++) { const t = n / 10, u = 1 - t; line(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3); }
    }
  }
  line(sx, sy);
  return { l, r };
}

const LETTER = /[A-Za-z0-9&$€£¥]/, LOWER = /[a-z]/;
/** Characters that take part in kerning. */
const KERNED = /[A-Za-z0-9.,:;'"’‘“”\-–/&?!]/;

export type Spaced = { advance: number; shift: number };

/** The white on one side, seen from a little way off: a row also feels the ink just above and below it. */
const seen = (white: number[]) => white.map((_, i) => { let m = 420; for (let d = -9; d <= 9; d++) { const v = white[i + d]; if (v !== undefined) m = Math.min(m, v < 0 ? 0 : Math.hypot(v, d * STEP)); } return m; });

/** `counter` is the white inside an n: the measure all spacing is taken from. */
export function space(glyphs: Map<string, Cmd[]>, counter: number, xheight: number): { widths: Map<string, Spaced>; kerns: Map<string, [string, number][]> } {
  const T = 26 + counter * 0.2, xt = row(CAP * xheight), ct = row(CAP), widths = new Map<string, Spaced>(), shapes = new Map<string, Side>();
  /** How close two sides feel, over the rows up to `top`: near ink counts for much more than far ink. */
  const near = (r: number[], l: number[], k: number, top: number) => { let sum = 0; for (let i = row(0); i <= top; i++) sum += 1 / (Math.max(6, r[i] + l[i] + k) + T * 0.7) ** 2; return sum / (top - row(0) + 1); };
  const stem = (t: number) => Array<number>(ROWS).fill(t);
  for (const [ch, cmds] of glyphs) {
    const s = sides(cmds), letter = LETTER.test(ch), low = LOWER.test(ch), t = T * (letter ? (low ? 1 : 1.12) : 0.8), top = low ? xt : ct;
    const at = s.l.flatMap((v, i) => (v < FAR && (!letter || (i >= row(0) && i <= top)) ? [i] : [])), x0 = Math.min(...at.map((i) => s.l[i])), x1 = Math.max(...at.map((i) => s.r[i]));
    const l = s.l.map((v) => v - x0), r = s.r.map((v) => x1 - v), want = near(stem(t), stem(t), 0, top);
    /** The space a side needs next to a plain stem to feel like two stems do. */
    const side = (white: number[]) => {
      if (!letter) return Math.max(t * 0.45, t - (at.reduce((a, i) => a + Math.min(t * 1.15, white[i]), 0) / at.length) * 0.92);
      let lo = t * 0.1, hi = t * 1.1;
      for (let i = 0; i < 7; i++) { const b = (lo + hi) / 2; if (near(seen(white.map((v) => v + b)), stem(t), 0, top) > want) lo = b; else hi = b; }
      return (lo + hi) / 2;
    };
    const shift = Math.round(side(l) - x0), advance = Math.round(x1 + side(r)) + shift;
    widths.set(ch, { shift, advance });
    shapes.set(ch, { l: seen(s.l.map((v) => v + shift)), r: seen(s.r.map((v) => advance - shift - v)) });
  }
  const chars = [...glyphs.keys()].filter((c) => KERNED.test(c)), kerns = new Map<string, [string, number][]>();
  const gap = (a: string, b: string) => { const r = shapes.get(a)!.r, l = shapes.get(b)!.l; let m = FAR; for (let i = 0; i < ROWS; i++) m = Math.min(m, r[i] + l[i]); return m; };
  const both = near(stem(T), stem(T), 0, xt), caps = near(stem(T * 1.12), stem(T * 1.12), 0, ct);
  for (const a of chars) {
    const list: [string, number][] = [];
    for (const b of chars) {
      if (/\d/.test(a) && /\d/.test(b)) continue;
      const low = LOWER.test(a) && LOWER.test(b), top = low ? xt : ct, want = low ? both : LOWER.test(a) || LOWER.test(b) ? (both + caps) / 2 : caps;
      let lo = -170, hi = 60;
      for (let i = 0; i < 8; i++) { const k = (lo + hi) / 2; if (near(shapes.get(a)!.r, shapes.get(b)!.l, k, top) > want) lo = k; else hi = k; }
      // Never closer than half a stem's space at the nearest point, and only part of the way: the eye forgives an open pair sooner than a tight one.
      const k = Math.round(Math.max((lo + hi) / 2 < 0 ? ((lo + hi) / 2) * 0.72 : ((lo + hi) / 2) * 0.6, T * 0.75 - gap(a, b)));
      const kern = Math.min(28, Math.max(-130, k));
      if (Math.abs(kern) >= 8) list.push([b, kern]);
    }
    if (list.length) kerns.set(a, list);
  }
  return { widths, kerns };
}
