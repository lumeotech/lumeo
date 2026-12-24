import { outlineField } from "./cast.ts";
import { pickThreads, type Img } from "./embroider.ts";

/**
 * A logo read for a picture that is built out of pieces (marbles, dots): its shape as a distance field, the few colors
 * it is made of, and how thin its thinnest lines are. Pure, no browser.
 */
export type Mark = {
  /** The field is n × n cells with the logo in the middle, its longer side `FILL` of the way across. */
  n: number;
  /** Distance to the outline, below zero inside, in lengths of the logo's longer side. */
  field: Float32Array;
  /** Which color each cell has, or -1 outside. */
  label: Int8Array;
  colors: string[];
  /** The logo's own width and height; the longer one is 1. */
  w: number;
  h: number;
  /** How wide its thin lines are, in lengths of the longer side. */
  stroke: number;
};
const N = 512, FILL = 0.8;

export function markOf(img: Img, palette: string[]): Mark {
  const { threads, label: from } = pickThreads(img, palette), long = Math.max(img.w, img.h), k = long / (N * FILL), label = new Int8Array(N * N).fill(-1), mask = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = Math.floor((x + 0.5 - N / 2) * k + img.w / 2), v = Math.floor((y + 0.5 - N / 2) * k + img.h / 2);
    if (u < 0 || v < 0 || u >= img.w || v >= img.h) continue;
    label[y * N + x] = from[v * img.w + u];
    mask[y * N + x] = label[y * N + x] >= 0 ? 1 : 0;
  }
  const field = outlineField(mask, N).map((d) => d / FILL);
  return { n: N, field, ...withoutRims(label, field, threads), w: img.w / long, h: img.h / long, stroke: strokeOf(field, N) };
}

/** A soft edge can come out as a thin rim in a color the logo does not have: near the outline, a cell outnumbered by another color takes that color. */
function withoutRims(label: Int8Array, field: Float32Array, colors: string[]): Pick<Mark, "label" | "colors"> {
  const out = label.slice(), R = 6, count = new Int32Array(8);
  for (let y = R; y < N - R; y++) for (let x = R; x < N - R; x++) {
    const i = y * N + x, own = label[i];
    if (own < 0 || field[i] < -5 / (N * FILL)) continue;
    count.fill(0);
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const l = label[i + b * N + a]; if (l >= 0) count[l]++; }
    count.forEach((n, l) => { if (l !== own && n >= count[own] && n >= count[out[i]]) out[i] = l; });
  }
  // A color that was only ever a rim is left with next to nothing: it goes, and what is left of it takes the commonest one.
  const size = colors.map((_, l) => out.reduce((n, v) => n + (v === l ? 1 : 0), 0)), all = size.reduce((a, b) => a + b, 0), keep = colors.map((_, l) => l).filter((l) => size[l] >= all * 0.01 || size[l] === Math.max(...size)), most = keep.indexOf(size.indexOf(Math.max(...size)));
  return { colors: keep.map((l) => colors[l]), label: out.map((v) => (v < 0 ? v : keep.includes(v) ? keep.indexOf(v) : most)) };
}

/** The width of the logo's thin parts: along the middle of every stroke, twice the way to the edge, the 10th thinnest in 100. */
function strokeOf(field: Float32Array, n: number): number {
  const ridge: number[] = [], least = 1.2 / (n * FILL);
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    const i = y * n + x, d = field[i];
    if (d > -least) continue;
    if ([1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1].every((s) => field[i + s] >= d - 1e-9)) ridge.push(-2 * d);
  }
  if (!ridge.length) return least;
  return ridge.sort((a, b) => a - b)[Math.floor(ridge.length * 0.1)];
}

const cellAt = (m: Mark, u: number, v: number) => {
  const x = Math.floor((u * FILL + 0.5) * m.n), y = Math.floor((v * FILL + 0.5) * m.n);
  return x < 0 || y < 0 || x >= m.n || y >= m.n ? -1 : y * m.n + x;
};

/** The logo's color at the point, or -1 outside. `grow` draws the logo that much bolder on every side. */
export function labelAt(m: Mark, u: number, v: number, grow = 0): number {
  const i = cellAt(m, u, v);
  if (i < 0 || m.field[i] > grow) return -1;
  if (m.label[i] >= 0) return m.label[i];
  // Just outside the real outline: the color of the nearest part of it.
  const x = i % m.n, y = (i / m.n) | 0, reach = Math.ceil(m.field[i] * FILL * m.n) + 1;
  let best = -1, near = Infinity;
  for (let b = Math.max(0, y - reach); b <= Math.min(m.n - 1, y + reach); b++) for (let a = Math.max(0, x - reach); a <= Math.min(m.n - 1, x + reach); a++) {
    const d = (a - x) ** 2 + (b - y) ** 2;
    if (d < near && m.label[b * m.n + a] >= 0) { near = d; best = m.label[b * m.n + a]; }
  }
  return best;
}

/** How far the point is from the logo's outline (below zero inside), blended between cells so the edge stays smooth when it is drawn large. */
export function smoothDistanceAt(m: Mark, u: number, v: number): number {
  const x = (u * FILL + 0.5) * m.n - 0.5, y = (v * FILL + 0.5) * m.n - 0.5, a = Math.floor(x), b = Math.floor(y);
  if (a < 0 || b < 0 || a > m.n - 2 || b > m.n - 2) return 1;
  const i = b * m.n + a, p = x - a, q = y - b, f = m.field;
  return (f[i] * (1 - p) + f[i + 1] * p) * (1 - q) + (f[i + m.n] * (1 - p) + f[i + m.n + 1] * p) * q;
}
