import { blur, outlineField, puffField } from "./cast.ts";
import { blend, contrast, hexToRgb, hsl, rgbToHex } from "./color.ts";
import type { Mark } from "./logo-mark.ts";
import { area, centroid, holes, perimeter, resample, smooth, trace, type Loop, type Pt } from "./morph.ts";
import { pdfFile } from "./pdf.ts";
import type { Cmd } from "./type/geometry.ts";
import { Drawer } from "./type/glyphs.ts";
import { CHARACTERS } from "./type/name.ts";
import { space } from "./type/spacing.ts";
import { STYLES, type TypeSpec } from "./type/spec.ts";

/**
 * /engrave: a note for a brand, drawn the way banknotes are. The logo is swelling lines over a height made from its own
 * shape, the rosettes and the bands are sums of sines whose numbers are read off its outline, and one rule is really a
 * line of text. Everything is a line with a width, or a letter's outline. Millimetres, y down. Pure, no browser.
 *
 * A keepsake, never money: no currency sign gets in, there is no serial number, and every side says "Not money."
 */
export const NOTE = { w: 160, h: 72, corner: 2.4 } as const;
const EDGE = 3;
/** The height of the micro text's capitals. Printers call text micro below about 0.25 mm. */
export const MICRO = 0.24;

/** A line: x, y and its width at every point, one after the other. `even`: the same width all along. */
export type Stroke = { ink: number; p: number[]; even: boolean; closed: boolean };
/** Filled outlines, holes by the even-odd rule. */
export type Shape = { ink: number; loops: Loop[] };
/** A line of real text: `w` wide, `letters` are its outlines. */
export type Micro = { ink: number; text: string; x: number; y: number; w: number; letters: Loop[][] };
export type Side = "front" | "back";
export type Note = {
  side: Side; paper: string; inks: string[];
  /** The ink that changes color as the note tilts, and the color it changes to. A file or a printer has only the first. */
  shift: number; shiftTo: string;
  strokes: Stroke[]; shapes: Shape[]; micro: Micro[];
  /** Where the dive stops on its way down: the logo, a rosette, the micro text. */
  stops: { logo: Pt; rosette: Pt; micro: Pt };
};

// ---- numbers read off the logo ---------------------------------------------------------------------------------

/** Each number's range. A share link carries them, so a logo that travelled as a smaller picture keeps its own note. */
export const RANGES = { petals: [7, 23], weave: [26, 61], eye: [3, 11], threads: [9, 16], phase: [0, 99], depth: [18, 60], waves: [7, 19], knots: [2, 6], angle: [12, 48], swell: [2, 7] } as const;
export type Numbers = Record<keyof typeof RANGES, number>;
const KEYS = Object.keys(RANGES) as (keyof Numbers)[];

/** What the outline measures (how long it is for its size, how many shapes, how it bends on its way round), mixed into ten numbers. */
export function numbersOf(m: Mark): Numbers {
  const loops = outlines(m.field, m.n), size = loops.reduce((s, l) => s + Math.abs(area(l)), 0) || 1, long = loops.reduce((s, l) => s + perimeter(l), 0) / Math.sqrt(size);
  const N = 128, main = loops.length ? resample(loops.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a)), N) : [], mid = centroid(main), root = Math.sqrt(size);
  /** How strongly the main outline bends k times on its way round. */
  const bend = (k: number) => { let re = 0, im = 0; main.forEach(([x, y], i) => { const a = (-2 * Math.PI * k * i) / N, c = Math.cos(a), s = Math.sin(a), u = (x - mid[0]) / root, v = (y - mid[1]) / root; re += u * c - v * s; im += u * s + v * c; }); return Math.hypot(re, im) / N; };
  // Measured coarsely, so the same logo read from a smaller or larger picture lands on the same steps.
  const read = [Math.round(long * 3), loops.length, Math.round((m.w / (m.h || 1)) * 8), ...[-5, -4, -3, -2, 2, 3, 4, 5].map((k) => Math.round(bend(k) * 45))];
  return Object.fromEntries(KEYS.map((key, i) => {
    const [lo, hi] = RANGES[key], mixed = read.reduce((h, v) => Math.imul(h ^ (v + 64), 0x01000193) >>> 0, (0x811c9dc5 + i * 0x9e3779b1) >>> 0);
    return [key, lo + (((mixed ^ (mixed >>> 15)) >>> 0) % (hi - lo + 1))];
  })) as Numbers;
}
export const packNumbers = (n: Numbers) => KEYS.map((k) => n[k]).join("-");
export function unpackNumbers(s: string | null): Numbers | null {
  const v = (s ?? "").split("-").map(Number);
  return v.length === KEYS.length && KEYS.every((k, i) => Number.isInteger(v[i]) && v[i] >= RANGES[k][0] && v[i] <= RANGES[k][1]) ? (Object.fromEntries(KEYS.map((k, i) => [k, v[i]])) as Numbers) : null;
}

/** The outlines of a field that is below zero inside, in cells. */
const outlines = (field: Float32Array, n: number) => trace(blur(field, n, n, 2).map((d) => 0.5 - d * n * 0.2), n, n).filter((l) => l.length > 24);

// ---- lines -----------------------------------------------------------------------------------------------------

type Test = (x: number, y: number) => boolean;
const TAU = Math.PI * 2;

/** The parts of a line where `keep` holds, each cut close to where that changes. */
function clip(p: number[], keep: Test): number[][] {
  const out: number[][] = [];
  let run: number[] = [], was = keep(p[0], p[1]);
  if (was) run.push(p[0], p[1], p[2]);
  for (let i = 3; i < p.length; i += 3) {
    const now = keep(p[i], p[i + 1]);
    if (now !== was) {
      let a = 0, b = 1;
      const at = (t: number) => [0, 1, 2].map((k) => p[i - 3 + k] + (p[i + k] - p[i - 3 + k]) * t);
      for (let s = 0; s < 9; s++) { const t = (a + b) / 2, [x, y] = at(t); if (keep(x, y) === was) a = t; else b = t; }
      const edge = at((a + b) / 2);
      if (now) run = [...edge]; else { run.push(...edge); out.push(run); run = []; }
    }
    if (now) run.push(p[i], p[i + 1], p[i + 2]);
    was = now;
  }
  if (run.length) out.push(run);
  return out.filter((r) => r.length >= 6);
}
const inBox = (x0: number, y0: number, x1: number, y1: number): Test => (x, y) => x > x0 && x < x1 && y > y0 && y < y1;
const SHEET = inBox(EDGE, EDGE, NOTE.w - EDGE, NOTE.h - EDGE);

/** Threads woven between two edges that wander themselves: the one idea behind every rosette and band here. `s` runs 0 to 1. */
function weave(threads: number, waves: number, steps: number, at: (s: number, t: number) => Pt, edge: (s: number) => [number, number], width: number, phase = 0): number[][] {
  return Array.from({ length: threads }, (_, k) => {
    const p: number[] = [];
    for (let i = 0; i <= steps; i++) { const s = i / steps, [lo, hi] = edge(s), [x, y] = at(s, lo + (hi - lo) * (0.5 + 0.5 * Math.sin(TAU * (waves * s + k / threads) + phase))); p.push(x, y, width); }
    return p;
  });
}
type Ring = { from: number; to: number; threads: number; waves: number; petals: number; depth: number; phase: number; width: number; ink: number };
const ring = (cx: number, cy: number, r: Ring): Stroke[] => {
  const steps = Math.max(240, r.waves * 22), wob = (s: number) => Math.sin(TAU * r.petals * s + r.phase);
  return weave(r.threads, r.waves, steps, (s, t) => [cx + Math.cos(TAU * s) * t, cy + Math.sin(TAU * s) * t], (s) => [r.from * (1 + r.depth * 0.35 * wob(s + 0.5 / r.petals)), r.to * (1 + r.depth * wob(s))], r.width, r.phase)
    .map((p) => ({ ink: r.ink, p: p.slice(0, -3), even: true, closed: true }));
};
/** Closed lines cut by `keep` become open ones. */
const cut = (strokes: Stroke[], keep: Test): Stroke[] => strokes.flatMap((s) => { const p = s.closed ? [...s.p, s.p[0], s.p[1], s.p[2]] : s.p, parts = clip(p, keep); return parts.length === 1 && parts[0].length === p.length ? [s] : parts.map((q) => ({ ...s, p: q, closed: false })); });

// ---- the logo --------------------------------------------------------------------------------------------------

const bilinear = (f: Float32Array, n: number, x: number, y: number) => {
  const u = Math.min(n - 1.001, Math.max(0, x)), v = Math.min(n - 1.001, Math.max(0, y)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i;
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + n] * (1 - a) + f[k + n + 1] * a) * b;
};
/** The logo as a surface: every color of it is a part of its own that rises from its edge. */
export type Relief = {
  mark: Mark;
  /** Distance to the edge (below zero inside) and to the nearest edge of the same color, in cells of the mark. */
  edge: Float32Array; part: Float32Array;
  /** Its height squared, in cells squared; the tallest point's; and how light each color prints, 0 to 1. */
  puff: Float32Array; top: number; light: number[];
};
export function reliefOf(m: Mark): Relief {
  const n = m.n, own = new Uint8Array(n * n);
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x, l = m.label[i]; own[i] = l >= 0 && [1, n].every((d) => m.label[i + d] === l || m.label[i + d] < 0) ? 1 : 0; }
  const cells = (f: Float32Array) => blur(f, n, n, 2).map((d) => d * n), field = outlineField(own, n), puff = blur(puffField(field, n), n, n, 2).map((v) => Math.max(0, v) * n * n);
  const lum = m.colors.map((c) => hsl(hexToRgb(c))[2]), lo = Math.min(...lum), hi = Math.max(...lum);
  return { mark: m, edge: cells(m.field.map((d) => d * 0.8)), part: cells(field), puff, top: puff.reduce((a, b) => Math.max(a, b), 0) || 1, light: lum.map((l) => (hi - lo > 0.12 ? (l - lo) / (hi - lo) : 0)) };
}
type Place = { cx: number; cy: number; size: number };
const cellsPer = (r: Relief, at: Place) => (r.mark.n * 0.8) / at.size;
/** How far a point is outside the logo, in mm (below zero inside). */
const away = (r: Relief, at: Place) => { const k = cellsPer(r, at), n = r.mark.n; return (x: number, y: number) => { const u = (x - at.cx) * k + n / 2 - 0.5, v = (y - at.cy) * k + n / 2 - 0.5; return u < 1 || v < 1 || u > n - 2 || v > n - 2 ? 9 : bilinear(r.edge, n, u, v) / k; }; };
const loopsAt = (r: Relief, at: Place): Loop[] => { const k = cellsPer(r, at), n = r.mark.n; return outlines(r.mark.field, n).map((l) => resample(smooth(l, 3), Math.max(24, Math.round(perimeter(l) / k / 0.22))).map(([x, y]): Pt => [(x + 0.5 - n / 2) / k + at.cx, (y + 0.5 - n / 2) / k + at.cy])); };

/** One set of parallel lines over the logo, pushed sideways by its height; `width` gives each point its width from how dark it is there. */
function hatch(r: Relief, at: Place, angle: number, pitch: number, width: (dark: number) => number, ink: number): Stroke[] {
  const k = cellsPer(r, at), n = r.mark.n, dir: Pt = [Math.cos(angle), Math.sin(angle)], out: Stroke[] = [], reach = at.size * 0.72, step = 0.24, push = 0.42 * Math.sqrt(r.top) / k, eps = 0.11 * r.top;
  const read = (f: Float32Array, x: number, y: number) => bilinear(f, n, (x - at.cx) * k + n / 2 - 0.5, (y - at.cy) * k + n / 2 - 0.5);
  /** 0 where the light from the upper left falls straight on, 1 where the surface turns away. */
  const dark = (x: number, y: number) => {
    const e = 1.5 / k, z = (a: number, b: number) => Math.sqrt(read(r.puff, a, b) + eps) / k, gx = (z(x + e, y) - z(x - e, y)) / (2 * e), gy = (z(x, y + e) - z(x, y - e)) / (2 * e), len = Math.hypot(gx, gy, 1);
    return Math.min(1, Math.max(0, 0.93 - (gx * 0.52 + gy * 0.6 + 0.61) / len));
  };
  const near = (x: number, y: number) => { const i = Math.round((y - at.cy) * k + n / 2 - 0.5) * n + Math.round((x - at.cx) * k + n / 2 - 0.5); return r.light[r.mark.label[i]] ?? 0; };
  const inside: Test = (x, y) => Math.abs(x - at.cx) < at.size * 0.6 && Math.abs(y - at.cy) < at.size * 0.6 && read(r.part, x, y) < 0;
  for (let a = -reach; a <= reach; a += pitch) {
    const p: number[] = [];
    for (let s = -reach; s <= reach; s += step) p.push(at.cx + dir[0] * s - dir[1] * a, at.cy + dir[1] * s + dir[0] * a, 0);
    for (const q of clip(p, inside)) {
      const line: number[] = [];
      let most = 0;
      for (let i = 0; i < q.length; i += 3) {
        const x = q[i], y = q[i + 1], h = (read(r.puff, x, y) / r.top) * push, w = width(dark(x, y)) * (1 - 0.62 * near(x, y));
        line.push(x - dir[1] * h, y + dir[0] * h, w);
        most = Math.max(most, w);
      }
      // The push must not carry a line over the edge, and a thin end leaves no teeth on it.
      if (most > 0.015) for (const l of clip(line, inside)) {
        const N = l.length / 3, near = (i: number) => Math.min(Math.hypot(l[i * 3] - l[0], l[i * 3 + 1] - l[1]), Math.hypot(l[i * 3] - l[N * 3 - 3], l[i * 3 + 1] - l[N * 3 - 2]));
        const ends = Array.from({ length: N }, (_, i) => Math.min(1, 0.4 + near(i) / 0.6));
        for (let i = 0; i < N; i++) l[i * 3 + 2] *= ends[i];
        out.push({ ink, p: l, even: false, closed: false });
      }
    }
  }
  return out;
}

/** The logo engraved: lines that swell with the shade, a second set crossing them in the dark, and its outline. */
function engraved(r: Relief, at: Place, angle: number, ink: number): Stroke[] {
  const pitch = 0.44;
  return [
    ...hatch(r, at, angle, pitch, (d) => pitch * (0.15 + 0.6 * d), ink),
    ...hatch(r, at, angle + Math.PI * 0.42, pitch * 1.1, (d) => pitch * 0.42 * Math.max(0, d - 0.4), ink).flatMap((s) => clip(s.p, () => true).flatMap(drawn).map((p) => ({ ...s, p }))),
    ...loopsAt(r, at).map((l) => ({ ink, p: l.flatMap(([x, y]) => [x, y, 0.2]), even: true, closed: true })),
  ];
}
/** The runs of a line that have any width. */
function drawn(p: number[]): number[][] {
  const out: number[][] = [];
  let run: number[] = [];
  for (let i = 0; i < p.length; i += 3) { if (p[i + 2] > 0.004) run.push(p[i], p[i + 1], p[i + 2]); else { if (run.length > 6) out.push(run); run = []; } }
  if (run.length > 6) out.push(run);
  return out;
}

// ---- letters ---------------------------------------------------------------------------------------------------

const style = (id: string) => STYLES.find((s) => s.id === id)!.spec;
const FACES = { show: { ...style("contrast"), weight: 128, width: 1.06 }, small: { ...style("block"), weight: 112, width: 1.02, detail: "none" as const } } satisfies Record<string, TypeSpec>;
/** The face the micro text is set in, for a file that carries it. */
export const MICRO_FACE: TypeSpec = FACES.small;
const drawers = new Map<TypeSpec, { d: Drawer; glyphs: Map<string, Cmd[]> }>();
const known = new Set(CHARACTERS);
/** What the letters here can draw; accents fall off their letters. */
export const plain = (s: string) => [...s.normalize("NFKD").replace(/[‘’]/g, "'")].filter((c) => c === " " || known.has(c)).join("").replace(/\s+/g, " ").trim();

function flat(cmds: Cmd[], put: (x: number, y: number) => Pt): Loop[] {
  const out: Loop[] = [];
  let x = 0, y = 0;
  for (const c of cmds) {
    if (c[0] === "M") out.push([put(c[1], c[2])]);
    else if (c[0] === "L") out.at(-1)!.push(put(c[1], c[2]));
    else for (let i = 1; i <= 12; i++) { const t = i / 12, u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; out.at(-1)!.push(put(b[0] * x + b[1] * c[1] + b[2] * c[3] + b[3] * c[5], b[0] * y + b[1] * c[2] + b[2] * c[4] + b[3] * c[6])); }
    [x, y] = c.slice(-2) as Pt;
  }
  return out.map((l) => { const [a, b] = [l[0], l.at(-1)!]; return Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9 ? l.slice(0, -1) : l; }).filter((l) => l.length > 2);
}
/** Text as outlines, one entry a letter, from x on the baseline y. `cap` is the height of its capitals; it shrinks to fit `most`. */
function letters(text: string, face: TypeSpec, x: number, y: number, cap: number, most = Infinity, track = 0): { letters: Loop[][]; w: number; cap: number } {
  let kept = drawers.get(face);
  if (!kept) drawers.set(face, (kept = { d: new Drawer(face), glyphs: new Map() }));
  const { d, glyphs } = kept, used = new Set([...text].filter((c) => c !== " "));
  for (const c of used) if (!glyphs.has(c)) glyphs.set(c, d.glyph(c));
  const { widths, kerns } = space(new Map([...used].map((c) => [c, glyphs.get(c)!])), d.m.room(238), face.xheight), gap = d.m.room(238) * 0.8 + 45;
  let at = 0, last = "";
  const spots = [...text].map((c) => { at += (kerns.get(last)?.find(([b]) => b === c)?.[1] ?? 0); const here = at; at += (c === " " ? gap : widths.get(c)!.advance) + track; last = c; return here; });
  const total = Math.max(1, at - track), size = Math.min(cap, (most / total) * 700), k = size / 700;
  return { cap: size, w: total * k, letters: [...text].map((c, i) => (c === " " ? [] : flat(glyphs.get(c)!, (u, v) => [x + (spots[i] + widths.get(c)!.shift + u) * k, y - v * k]))) };
}
const shapesOf = (l: Loop[][], ink: number): Shape[] => l.filter((g) => g.length).map((loops) => ({ ink, loops }));

/** The outline with a point `near` mm before and after every corner, so a curve drawn through its points keeps its straight sides. */
export const firm = (l: Loop, near = 0.03): Loop => l.flatMap((p, i) => { const q = l[(i + 1) % l.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]), at = (t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; return d > near * 6 ? [p, at(near / d), at(1 - near / d)] : [p]; });
/** Figures filled with level lines that get heavier across each stroke, as if every stem were round. */
function lined(l: Loop[][], ink: number, y0: number, y1: number, pitch: number): Stroke[] {
  const out: Stroke[] = [];
  for (const loops of l) {
    for (let y = y0 + pitch / 2; y < y1; y += pitch) {
      const x = loops.flatMap((q) => q.flatMap(([ax, ay], i) => { const [bx, by] = q[(i + 1) % q.length]; return ay > y !== by > y ? [[ax + ((y - ay) / (by - ay)) * (bx - ax), Math.abs((bx - ax) / (by - ay))]] : []; })).sort((a, b) => a[0] - b[0]);
      for (let i = 0; i + 1 < x.length; i += 2) {
        // On a slanted edge a square end would stick out by half its width times the slant.
        const thick = (u: number) => pitch * (0.24 + 0.58 * u ** 1.3), a = x[i][0] + Math.min(1, x[i][1]) * thick(0) / 2, b = x[i + 1][0] - Math.min(1, x[i + 1][1]) * thick(1) / 2, w = b - a, n = Math.max(3, Math.ceil(w / 0.6));
        if (w > 0.05) out.push({ ink, even: false, closed: false, p: Array.from({ length: n + 1 }, (_, j) => [a + (w * j) / n, y, thick(j / n)]).flat() });
      }
    }
    out.push(...loops.map((q) => ({ ink, p: firm(q).flatMap(([x, y]) => [x, y, 0.16]), even: true, closed: true })));
  }
  return out;
}

const ROW = 0.42;
/** The brand's name over and over in three rows `w` wide, the middle one half a name along: to the eye, one ruled line. */
const microRule = (name: string, x: number, y: number, w: number): Micro[] => [microLine(name, x, y - ROW, w, 0), microLine(name, x, y, w, 1, true), microLine(name, x, y + ROW, w, 0)];
function microLine(name: string, x: number, y: number, w: number, ink: number, half = false): Micro {
  const upper = name.toUpperCase(), cutAt = half ? Math.ceil(upper.length / 2) : 0, word = `${upper.slice(cutAt)} ${upper.slice(0, cutAt)}`, one = letters(word + "I", FACES.small, 0, 0, MICRO, Infinity, 60).w - letters("I", FACES.small, 0, 0, MICRO).w, text = word.repeat(Math.max(1, Math.floor(w / one))).trim();
  // What is left over goes between the letters, so the line ends where the column does.
  const spare = ((w - letters(text, FACES.small, x, y, MICRO, Infinity, 60).w) / (text.length - 1)) * (700 / MICRO), set = letters(text, FACES.small, x, y, MICRO, Infinity, 60 + Math.max(0, spare));
  return { ink, text, x, y, w: set.w, letters: set.letters };
}

// ---- inks ------------------------------------------------------------------------------------------------------

export const PAPER = "#F6F3EA";
/** The color, darkened until it prints on the paper with at least this contrast. */
export function printable(c: string, least: number): string {
  let rgb = hexToRgb(c);
  for (let i = 0; i < 60 && contrast(rgb, PAPER) < least; i++) rgb = blend([0, 0, 0], rgb, 0.06);
  return rgbToHex(rgb);
}
const vivid = (c: string) => { const [, s, l] = hsl(hexToRgb(c)); return s * (1 - Math.abs(2 * l - 1)); };
const apart = (a: string, b: string) => Math.hypot(...hexToRgb(a).map((v, i) => v - hexToRgb(b)[i]));
const turned = (c: string, deg: number) => { const [h, s, l] = hsl(hexToRgb(c)), S = Math.max(0.5, s), L = Math.min(0.5, Math.max(0.34, l)), a = S * Math.min(L, 1 - L), f = (n: number) => { const k = (n + (h + deg) / 30 + 12) % 12; return 255 * (L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return rgbToHex([f(0), f(8), f(4)]); };
/** The inks a brand can pick from: its own colors as they would print, without near twins, the strongest color first. */
export function inksOf(colors: string[]): string[] {
  const rank = (c: string) => vivid(c) + (vivid(c) > 0.2 && contrast(c, PAPER) >= 4.5 ? 1 : 0), out: string[] = [];
  for (const c of [...colors].sort((a, b) => rank(b) - rank(a)).map((c) => printable(c, 4.5))) if (out.every((o) => apart(o, c) > 48)) out.push(c);
  return out.length ? out : ["#1D2B36"];
}
const IRIS = 10;
const SHIFT = 3 + IRIS;
/** main, second, third, the light tints the ground runs through from left to right, and the ink that shifts. */
function inkSet(colors: string[], pick: number): string[] {
  const own = inksOf(colors), main = own[pick] ?? own[0], rest = colors.filter((c) => apart(printable(c, 4.5), main) > 48 && vivid(c) > 0.15), second = rest.length ? printable(rest[0], 3.2) : printable(turned(main, -34), 3.2), third = rest[1] ? printable(rest[1], 3) : printable(turned(second, -40), 3);
  const tint = (t: number) => rgbToHex(blend(hexToRgb(PAPER), blend(hexToRgb(second), hexToRgb(third), t), 0.4));
  return [main, second, third, ...Array.from({ length: IRIS }, (_, i) => tint(Math.abs((i / (IRIS - 1)) * 2 - 1))), third];
}

// ---- the note --------------------------------------------------------------------------------------------------

export const BIG_MAX = 6, LINE_MAX = 34;
/** The big number is a year or a short number, so money's own signs and codes have no place in it. */
export const cleanBig = (v: unknown) => plain(String(v ?? "")).replace(/[$€£¥%]/g, "").replace(/usd|eur|gbp|jpy|idr|cny/gi, "").replace(/[^A-Za-z0-9 .,'#/:+-]/g, "").slice(0, BIG_MAX);
export const cleanLine = (v: unknown) => plain(String(v ?? "")).replace(/[$€£¥]/g, "").replace(/legal tender|federal reserve|bank ?note/gi, "").slice(0, LINE_MAX);
export const NAME_MAX = 24;
/** What someone types as the name; empty stays empty. */
export const cleanWord = (v: unknown) => plain(String(v ?? "")).replace(/[$€£¥]/g, "").slice(0, NAME_MAX);
export const cleanName = (v: unknown) => cleanWord(String(v ?? "").replace(/ sample$/i, "")).trim() || "Our brand";
export const disclaimer = (name: string) => `Not money. A keepsake from ${name}.`;

export type Setup = { name: string; big: string; line: string; colors: string[]; ink: number; side: Side };

export function noteOf(relief: Relief, numbers: Numbers, setup: Setup): Note {
  const name = cleanName(setup.name), big = cleanBig(setup.big), line = cleanLine(setup.line), inks = inkSet(setup.colors, setup.ink);
  return { side: setup.side, paper: PAPER, inks, shift: SHIFT, shiftTo: turned(inks[1], 0), ...(setup.side === "front" ? front : back)(relief, numbers, name, big, line) };
}
type Drawn = Pick<Note, "strokes" | "shapes" | "micro" | "stops">;
const free = (boxes: number[][]): Test => (x, y) => boxes.every(([x0, y0, x1, y1]) => x < x0 || x > x1 || y < y0 || y > y1);

/** Level waves over the whole sheet that bow around the middle of the rosette, in tints that change from left to right. */
function ground(n: Numbers, cx: number, cy: number, keep: Test): Stroke[] {
  const out: Stroke[] = [], ph = (n.phase / 100) * TAU, X0 = EDGE, W = NOTE.w - EDGE * 2, steps = 260;
  for (let i = -10; i < 118; i++) {
    const y0 = EDGE + i * 0.66, p: number[] = [];
    for (let s = 0; s <= steps; s++) {
      const x = X0 + (W * s) / steps, d = Math.hypot(x - cx, (y0 - cy) * 1.2), bow = 5.5 * Math.exp(-((d / 34) ** 2)) * Math.sign(y0 - cy || 1) * Math.min(1, Math.abs(y0 - cy) / 6);
      p.push(x, y0 + bow + 1.5 * Math.sin((x / W) * TAU * n.swell + ph + y0 * 0.09) + 0.6 * Math.sin((x / W) * TAU * n.waves - y0 * 0.22), 0.085);
    }
    for (let c = 0; c < IRIS; c++) {
      const a = Math.round((steps * c) / IRIS), b = Math.round((steps * (c + 1)) / IRIS);
      for (const q of clip(p.slice(a * 3, (b + 1) * 3), (x, y) => SHEET(x, y) && keep(x, y))) if (Math.abs(q.at(-3)! - q[0]) > 1.2) out.push({ ink: 3 + c, p: q, even: true, closed: false });
    }
  }
  return out;
}

export function rosette(n: Numbers, cx: number, cy: number, R: number, ink: [number, number], width = 0.11): Stroke[] {
  const ph = (n.phase / 100) * TAU, d = n.depth / 1000;
  return [
    ...ring(cx, cy, { from: R * 0.74, to: R * 0.96, threads: n.threads, waves: n.weave, petals: n.petals, depth: d, phase: ph, width, ink: ink[0] }),
    ...ring(cx, cy, { from: R * 0.52, to: R * 0.79, threads: n.threads, waves: n.petals * 2, petals: n.petals, depth: d * 1.3, phase: -ph, width, ink: ink[1] }),
    ...ring(cx, cy, { from: R * 0.1, to: R * 0.57, threads: n.threads + 4, waves: n.eye, petals: n.eye, depth: d * 1.6, phase: ph * 2, width, ink: ink[0] }),
  ];
}

/** An upright band of threads: two weaves of its own waves, between edges that pinch `knots` times. */
function band(n: Numbers, x: number, half: number, y0: number, y1: number, inks: [number, number]): Stroke[] {
  const ph = (n.phase / 100) * TAU, steps = 420, at = (s: number, t: number): Pt => [x + t, y0 + (y1 - y0) * s];
  const edge = (k: number, turn: number) => (s: number): [number, number] => { const e = half * k * (0.66 + 0.34 * Math.cos(TAU * n.knots * s + turn)); return [-e, e]; };
  return [
    ...weave(n.threads, n.waves, steps, at, edge(1, ph), 0.11, ph).map((p) => ({ ink: inks[0], p, even: true, closed: false })),
    ...weave(n.threads - 2, n.waves + n.knots, steps, at, edge(0.82, ph + Math.PI), 0.11, -ph).map((p) => ({ ink: inks[1], p, even: true, closed: false })),
  ];
}

const patchAt = (r: Relief, n: Numbers, x: number, y: number, size: number): { strokes: Stroke[]; shapes: Shape[] } => ({
  strokes: ring(x, y, { from: size * 0.84, to: size * 1.02, threads: 8, waves: n.petals * 2, petals: n.eye, depth: 0.03, phase: n.phase, width: 0.13, ink: SHIFT }),
  shapes: [{ ink: SHIFT, loops: loopsAt(r, { cx: x, cy: y, size: size * 1.18 }) }],
});
const FIELD_X = 82, FIELD_W = 52;

function front(r: Relief, n: Numbers, name: string, big: string, line: string): Drawn {
  const at: Place = { cx: 42, cy: 36, size: 40 }, clear = away(r, at), notLogo: Test = (x, y) => clear(x, y) > 0.55, bandX = 148, patchY = 36, patchR = 8.4;
  const brand = letters(name, FACES.show, FIELD_X, 16, 6.4, FIELD_W), figure = letters(big || " ", FACES.show, FIELD_X, 41.4, 17.6, FIELD_W), small = letters(line || " ", FACES.small, FIELD_X, 51, 2.1, FIELD_W), not = letters(disclaimer(name), FACES.small, FIELD_X, 64.4, 1.75, FIELD_W, 14);
  const micro = [...microRule(name, FIELD_X, 46.2, FIELD_W), ...microRule(name, FIELD_X, 57.8, FIELD_W)];
  const words = free([...micro.map((m) => [m.x - 0.6, m.y - MICRO - 0.45, m.x + m.w + 0.6, m.y + 0.45]), [FIELD_X - 1, 64.4 - 2.7, FIELD_X + not.w + 1, 64.4 + 1.2]]);
  const notBand: Test = (x) => Math.abs(x - bandX) > 8.6, notPatch: Test = (x, y) => Math.hypot(x - bandX, y - patchY) > patchR, patch = patchAt(r, n, bandX, patchY, 7.6);
  return {
    strokes: [
      ...ground(n, at.cx, at.cy, (x, y) => notLogo(x, y) && notBand(x, y) && words(x, y)),
      ...cut(rosette(n, at.cx, at.cy, 31.5, [1, 2]), (x, y) => notLogo(x, y) && SHEET(x, y)),
      ...cut(band(n, bandX, 8, EDGE, NOTE.h - EDGE, [0, 1]), notPatch),
      ...patch.strokes,
      ...engraved(r, at, -(n.angle * Math.PI) / 180, 0),
      ...lined(figure.letters, 0, 41.4 - figure.cap * 1.06, 41.4 + figure.cap * 0.2, 0.43),
    ],
    shapes: [...patch.shapes, ...shapesOf(brand.letters, 0), ...shapesOf(small.letters, 0), ...shapesOf(not.letters, 0)],
    micro,
    stops: { logo: [at.cx + at.size * 0.2, at.cy - at.size * 0.12], rosette: [at.cx + 27.2, at.cy + 6], micro: [micro[0].x, micro[1].y - MICRO / 2] },
  };
}

const echoes = new WeakMap<Relief, Stroke[]>();
/** Lines that follow the outline outward over the sheet right of `from`, heavy where they turn away from the light. */
function echo(r: Relief, at: Place, from: number): Stroke[] {
  const kept = echoes.get(r);
  if (kept) return kept;
  // They need a wider field than the logo's own: the whole sheet, with the logo in its middle.
  const N = 360, side = 176, cell = side / N, clear = away(r, at), mask = new Uint8Array(N * N), mm = (v: number, c: number) => (v + 0.5) * cell + c - side / 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) mask[y * N + x] = clear(mm(x, at.cx), mm(y, at.cy)) < 0 ? 1 : 0;
  const field = blur(outlineField(mask, N), N, N, 1).map((d) => d * side), pitch = 0.92, out: Stroke[] = [], keep: Test = (x, y) => x > from && SHEET(x, y), last = Math.hypot(NOTE.w - EDGE - at.cx, NOTE.h / 2);
  for (let i = 0; 0.7 + i * pitch < last; i++) for (const l of trace(field.map((d) => 0.5 + (0.7 + i * pitch - d) * 0.1), N, N)) {
    if (l.length < 16) continue;
    const q = resample(smooth(l, 5), Math.round((perimeter(l) * cell) / 0.42)).map(([x, y]): Pt => [mm(x, at.cx), mm(y, at.cy)]);
    const p = q.flatMap(([x, y], j) => {
      const [ax, ay] = q[(j - 1 + q.length) % q.length], [bx, by] = q[(j + 1) % q.length], len = Math.hypot(bx - ax, by - ay) || 1, face = ((by - ay) * 0.6 + (ax - bx) * 0.8) / len;
      return [x, y, pitch * (0.12 + 0.52 * (0.5 + 0.5 * face) ** 1.7)];
    });
    out.push(...cut([{ ink: i % 5 === 4 ? 1 : 0, p, even: false, closed: true }], keep));
  }
  echoes.set(r, out);
  return out;
}

/** The back: lines that echo the outline over the whole sheet, heavy on the shaded side, so the logo seems pressed into the paper. */
function back(r: Relief, n: Numbers, name: string, big: string, line: string): Drawn {
  const at: Place = { cx: 112, cy: 36, size: 44 }, X = 9, W = 48, bandX = 66;
  const figure = letters(big || " ", FACES.show, X, 29, 17.6, W), brand = letters(name, FACES.show, X, 42.4, 5.2, W), small = letters(line || " ", FACES.small, X, 49, 2.1, W), not = letters(disclaimer(name), FACES.small, X, 64.4, 1.75, W, 14);
  const micro = [...microRule(name, X, 34, W), ...microRule(name, X, 57.8, W)];
  const words = free([...micro.map((m) => [m.x - 0.6, m.y - MICRO - 0.45, m.x + m.w + 0.6, m.y + 0.45]), [X - 1, 64.4 - 2.7, X + not.w + 1, 64.4 + 1.2]]);
  return {
    strokes: [
      ...ground(n, X + W / 2, 36, (x, y) => x < bandX - 6.6 && words(x, y)),
      ...band(n, bandX, 6, EDGE, NOTE.h - EDGE, [1, 2]),
      ...echo(r, at, bandX + 6.6),
      ...hatch(r, at, -(n.angle * Math.PI) / 180, 0.44, (d) => 0.44 * (0.3 + 0.55 * d), 1),
      ...loopsAt(r, at).map((l) => ({ ink: 1, p: l.flatMap(([x, y]) => [x, y, 0.2]), even: true, closed: true })),
      ...lined(figure.letters, 0, 29 - figure.cap * 1.06, 29 + figure.cap * 0.2, 0.43),
    ],
    shapes: [...shapesOf(brand.letters, 0), ...shapesOf(small.letters, 0), ...shapesOf(not.letters, 0)],
    micro,
    stops: { logo: [at.cx - at.size * 0.36, at.cy + at.size * 0.1], rosette: [bandX, 38], micro: [micro[0].x + micro[0].w - 6, micro[1].y - MICRO / 2] },
  };
}

// ---- the dive --------------------------------------------------------------------------------------------------

/** The camera: the point of the note in the middle of the picture, how many times closer than the whole note, and the note's tilt. */
export type View = { x: number; y: number; zoom: number; tilt: Pt };
export const DEEP = 72;
/** A smooth line through `keys` ([time, ...values]) that never swings past one. */
export function along(keys: number[][], t: number): number[] {
  const last = keys.length - 1, i = Math.min(last - 1, Math.max(0, keys.findIndex((k) => k[0] > t) - 1 < 0 ? (t < keys[0][0] ? 0 : last - 1) : keys.findIndex((k) => k[0] > t) - 1)), [a, b] = [keys[i], keys[i + 1]], h = b[0] - a[0], u = Math.min(1, Math.max(0, (t - a[0]) / h));
  const rise = (j: number, k: number) => (keys[j + 1][k] - keys[j][k]) / (keys[j + 1][0] - keys[j][0]), slope = (j: number, k: number) => { if (j === 0 || j === last) return 0; const p = rise(j - 1, k), q = rise(j, k); return p * q <= 0 ? 0 : (2 * p * q) / (p + q); };
  return a.slice(1).map((v, k) => { const p = slope(i, k + 1) * h, q = slope(i + 1, k + 1) * h, w = b[k + 1]; return v + u * (p + u * (3 * (w - v) - 2 * p - q + u * (2 * (v - w) + p + q))); });
}
/** The dive at `t` from 0 to 1: the whole note, the logo's lines, the rosette, and along the micro text. */
export function diveAt(note: Pick<Note, "stops">, t: number): View {
  const { logo, rosette, micro } = note.stops, L = Math.log;
  const [x, y, z, a, b] = along([
    [0, NOTE.w / 2, NOTE.h / 2, 0, 0.3, -0.42], [0.13, NOTE.w / 2, NOTE.h / 2, L(1.06), 0.12, 0.3], [0.38, ...logo, L(8), 0.1, 0.12], [0.58, ...rosette, L(17), 0.08, -0.1], [0.82, micro[0] + 1.3, micro[1], L(DEEP), 0, 0], [1, micro[0] + 2.4, micro[1], L(DEEP), 0, 0],
  ], t);
  return { x, y, zoom: Math.exp(z), tilt: [a, b] };
}

// ---- files -----------------------------------------------------------------------------------------------------

const f3 = (v: number) => String(Math.round(v * 1000) / 1000);
/** A smooth path through the points: curves that pass their midpoints. */
function curve(p: Pt[], closed: boolean): string {
  const at = ([x, y]: Pt) => `${f3(x)} ${f3(y)}`, mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = p.length;
  if (n < 3) return `M${p.map(at).join("L")}`;
  if (closed) return `M${at(mid(p[n - 1], p[0]))}${p.map((q, i) => `Q${at(q)} ${at(mid(q, p[(i + 1) % n]))}`).join("")}Z`;
  return `M${at(p[0])}${p.slice(1, -1).map((q, i) => `Q${at(q)} ${at(i === n - 3 ? p[n - 1] : mid(q, p[i + 2]))}`).join("")}`;
}
const points = (p: number[]): Pt[] => Array.from({ length: p.length / 3 }, (_, i) => [p[i * 3], p[i * 3 + 1]]);
/** Both sides of a line with a width of its own. */
function sides(s: Stroke): [Pt[], Pt[]] {
  const c = points(s.p), n = c.length, one = (sign: number) => c.map(([x, y], i): Pt => { const a = c[s.closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = c[s.closed ? (i + 1) % n : Math.min(n - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, h = (sign * s.p[i * 3 + 2]) / 2; return [x - ((b[1] - a[1]) / len) * h, y + ((b[0] - a[0]) / len) * h]; });
  return [one(1), one(-1)];
}
const polygon = (loops: Loop[]) => loops.map((l) => `M${l.map(([x, y]) => `${f3(x)} ${f3(y)}`).join("L")}Z`).join("");
/** One path for a line: its middle when the width stays the same (`stroke`), else its outline. */
export function pathOf(s: Stroke): { d: string; stroke: number } {
  if (s.even) return { d: curve(points(s.p), s.closed), stroke: s.p[2] };
  const [a, b] = sides(s);
  return { d: s.closed ? curve(a, true) + curve(b.reverse(), true) : `${curve(a, false)}L${curve(b.reverse(), false).slice(1)}Z`, stroke: 0 };
}
const xml = (s: string) => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Runs of lines that share an ink and a width, in the order they are drawn: one path each keeps the file small. */
function runs(note: Note): { ink: number; stroke: number; d: string }[] {
  const out: { ink: number; stroke: number; d: string[] }[] = [];
  for (const s of note.strokes) { const { d, stroke } = pathOf(s), last = out.at(-1); if (last && last.ink === s.ink && last.stroke === stroke) last.d.push(d); else out.push({ ink: s.ink, stroke, d: [d] }); }
  return out.map((r) => ({ ...r, d: r.d.join("") }));
}
/** The note as an SVG at its true size. `font` (an OpenType file, base64) carries the face of the micro text, which stays text. */
export function noteSvg(note: Note, title: string, font = ""): string {
  const { w, h, corner } = NOTE;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><title>${xml(title)}</title>${font ? `<style>@font-face{font-family:"Lumeo micro";src:url(data:font/otf;base64,${font})}</style>` : ""}<rect width="${w}" height="${h}" rx="${corner}" fill="${note.paper}"/>`
    + runs(note).map((r) => (r.stroke ? `<path d="${r.d}" fill="none" stroke="${note.inks[r.ink]}" stroke-width="${f3(r.stroke)}"/>` : `<path d="${r.d}" fill="${note.inks[r.ink]}"/>`)).join("")
    + note.shapes.map((s) => `<path fill-rule="evenodd" d="${polygon(s.loops)}" fill="${note.inks[s.ink]}"/>`).join("")
    + note.micro.map((m) => `<text x="${f3(m.x)}" y="${f3(m.y)}" font-family="'Lumeo micro',Arial,sans-serif" font-size="${f3(MICRO / 0.7)}" textLength="${f3(m.w)}" lengthAdjust="spacingAndGlyphs" fill="${note.inks[m.ink]}">${xml(m.text)}</text>`).join("") + "</svg>";
}

/** The same drawing as a PDF page of 160 × 72 mm. The micro text is drawn, and there as text to search for. */
export function notePdf(notes: Note[]): Uint8Array {
  const rgb = (c: string) => hexToRgb(c).map((v) => f3(v / 255)).join(" ");
  /** SVG's curves have one handle, a PDF's have two. */
  const ops = (d: string) => {
    let x = 0, y = 0;
    return (d.match(/[MLQZ][^MLQZ]*/g) ?? []).map((c) => {
      const v = c.slice(1).split(" ").map(Number), [u, w] = [x, y];
      if (c[0] === "Z") return "h";
      [x, y] = v.slice(-2);
      return c[0] === "M" ? `${v[0]} ${v[1]} m` : c[0] === "L" ? `${v[0]} ${v[1]} l` : `${f3(u + (2 / 3) * (v[0] - u))} ${f3(w + (2 / 3) * (v[1] - w))} ${f3(x + (2 / 3) * (v[0] - x))} ${f3(y + (2 / 3) * (v[1] - y))} ${x} ${y} c`;
    }).join("\n");
  };
  return pdfFile(notes.map((note) => ({
    w: NOTE.w, h: NOTE.h,
    body: [`${rgb(note.paper)} rg 0 0 ${NOTE.w} ${NOTE.h} re f`,
      ...runs(note).map((r) => (r.stroke ? `${rgb(note.inks[r.ink])} RG ${f3(r.stroke)} w\n${ops(r.d)}\nS` : `${rgb(note.inks[r.ink])} rg\n${ops(r.d)}\nf`)),
      ...[...note.shapes, ...note.micro.map((m) => ({ ink: m.ink, loops: m.letters.flat() }))].map((s) => `${rgb(note.inks[s.ink])} rg\n${ops(polygon(s.loops))}\nf*`),
      ...note.micro.map((m) => `BT 3 Tr /F2 ${f3(MICRO / 0.72)} Tf 1 0 0 -1 ${f3(m.x)} ${f3(m.y)} Tm (${m.text.replace(/[()\\]/g, "\\$&").replace(/[^\x20-\x7e]/g, "")}) Tj ET`)].join("\n"),
  })));
}

/** A shape cut into triangles needs to know which outlines are holes, and in what. */
export function pieces(loops: Loop[]): { outer: Loop; holes: Loop[] }[] {
  const hole = holes(loops), inside = ([x, y]: Pt, l: Loop) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
  const outer = loops.filter((_, i) => !hole[i]).map((l) => ({ outer: l, holes: [] as Loop[] })).sort((a, b) => Math.abs(area(a.outer)) - Math.abs(area(b.outer)));
  loops.forEach((l, i) => { if (hole[i]) outer.find((o) => inside(l[0], o.outer))?.holes.push(l); });
  return outer;
}

// ---- the share link --------------------------------------------------------------------------------------------

/** `name` is empty when the kit's own name is printed; an uploaded logo brings only its file's name. */
export type LinkSetup = { name: string; big: string; line: string; ink: number; side: Side };
export const START: LinkSetup = { name: "", big: "2027", line: "One of one, drawn from our logo", ink: 0, side: "front" };
export function engraveLink(origin: string, s: LinkSetup, numbers: Numbers, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), big: s.big, line: s.line, ink: String(s.ink), side: s.side, n: packNumbers(numbers), ...(s.name.trim() ? { name: s.name.trim() } : {}) });
  return `${origin}/engrave?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readEngraveLink(search: string, hash: string): LinkSetup & { kit: string | null; packed: string | null; numbers: Numbers | null } {
  const q = new URLSearchParams(search), ink = Number(q.get("ink"));
  return { kit: q.get("kit"), packed: hash.replace(/^#/, "") || null, name: cleanWord(q.get("name")), big: q.has("big") ? cleanBig(q.get("big")) : START.big, line: q.has("line") ? cleanLine(q.get("line")) : START.line, ink: Number.isInteger(ink) && ink >= 0 && ink < 8 ? ink : 0, side: q.get("side") === "back" ? "back" : "front", numbers: unpackNumbers(q.get("n")) };
}
