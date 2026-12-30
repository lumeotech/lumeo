import { outlineField } from "./cast.ts";
import { blend, contrast, hexToRgb, hsl, luminance, rgbToHex, type RGB } from "./color.ts";
import { cleanWords } from "./game/link.ts";
import { labelAt, smoothDistanceAt, type Mark } from "./logo-mark.ts";
import { smooth, trace, type Loop, type Pt } from "./morph.ts";

/**
 * /jigsaw: a logo cut into a puzzle with a message on the back. Lengths are in cells (one piece without its knobs is
 * about 1 × 1), y down, the finished puzzle from (0, 0) to (cols, rows). Every inner edge is one curve that its two
 * pieces share, and no two edges are alike, so a piece fits in one place only. Pure, no browser.
 */
export const COUNTS = [12, 24, 48, 96] as const;
export type Count = (typeof COUNTS)[number];
const GRID: Record<Count, [number, number]> = { 12: [4, 3], 24: [6, 4], 48: [8, 6], 96: [12, 8] };
/** Three cubic curves as ten points, or a straight side of the puzzle as two. */
export type Curve = Pt[];
export type Edge = { curve: Curve; /** The pieces on its two sides: above and below, or left and right. */ a: number; b: number; flat: Pt[] };
export type Side = { edge: number; /** Walked from its end to its start. */ back: boolean };
export type Puzzle = { count: number; cols: number; rows: number; edges: Edge[]; /** Four sides each, clockwise on screen from the top one. */ pieces: { col: number; row: number; sides: Side[] }[]; /** How many cells long the logo's longer side is. */ scale: number };

export function random(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- cutting ---------------------------------------------------------------------------------------------------

/** Points on each of an edge's three curves. */
const STEPS = 14;
/** Two edges differ by at least this much somewhere, and a piece is nowhere thinner than this between its own edges. */
export const APART = 0.022, WAIST = 0.09;

export function flatten(c: Curve, steps = STEPS): Pt[] {
  if (c.length === 2) return [c[0], c[1]];
  const out: Pt[] = [c[0]];
  for (let k = 0; k < 9; k += 3) for (let i = 1; i <= steps; i++) {
    const t = i / steps, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    out.push([0, 1].map((d) => w.reduce((s, v, j) => s + v * c[k + j][d], 0)) as Pt);
  }
  return out;
}

/** A knob from (0, 0) to (1, 0), bulging to `side`: its neck is narrower than its head, so it locks. */
function knob(r: () => number, side: 1 | -1): Curve {
  const j = (v: number) => (r() * 2 - 1) * v, t = 0.088 + r() * 0.026, at = 0.5 + j(0.095), up = j(0.028), lean = j(0.03), head = 1.05 + r() * 0.3, head2 = 1.05 + r() * 0.3, a = j(0.075), e = j(0.075);
  return ([[0, 0], [0.2, a], [at + lean, up - t], [at - t, up + t], [at - t - (t + lean) * head, up + t + 2 * t * head], [at + t + (t - lean) * head2, up + t + 2 * t * head2], [at + t, up + t], [at + lean, up - t], [0.8, e], [1, 0]] as Pt[]).map(([x, y]) => [x, y * side]);
}
/** Whether two edges stay within `most` of each other all along, as they are or turned half round. */
const alike = (p: Pt[], q: Pt[], most: number) => {
  let same = true, turned = true;
  for (let i = 0, n = p.length; i < n && (same || turned); i++) { const [x, y] = p[i], u = q[n - 1 - i]; same &&= (x - q[i][0]) ** 2 + (y - q[i][1]) ** 2 < most * most; turned &&= (x - 1 + u[0]) ** 2 + (y + u[1]) ** 2 < most * most; }
  return same || turned;
};

/** How bad a cut is for the logo at a point: high in a thin stroke, and where it runs along the outline and would leave a sliver. */
function harm(m: Mark, cols: number, rows: number, scale: number) {
  // Thin is what an opening with a round brush takes away.
  const { n, field } = m, brush = 0.17 / scale, core = outlineField(Uint8Array.from(field, (d) => (d < -brush ? 1 : 0)), n).map((d) => d / 0.8);
  return (p: Pt, q: Pt) => {
    const u = ((p[0] + q[0]) / 2 - cols / 2) / scale, v = ((p[1] + q[1]) / 2 - rows / 2) / scale, d = smoothDistanceAt(m, u, v) * scale, x = Math.floor((u * 0.8 + 0.5) * n), y = Math.floor((v * 0.8 + 0.5) * n), len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let bad = 0;
    if (d < 0 && x >= 0 && y >= 0 && x < n && y < n && core[y * n + x] > brush * 1.15) bad += 2;
    if (Math.abs(d) < 0.09) { const e = 0.01, gx = (smoothDistanceAt(m, u + e, v) - smoothDistanceAt(m, u - e, v)) / (2 * e), gy = (smoothDistanceAt(m, u, v + e) - smoothDistanceAt(m, u, v - e)) / (2 * e), across = Math.abs(gx * (q[0] - p[0]) + gy * (q[1] - p[1])) / (len || 1); bad += (1 - Math.abs(d) / 0.09) * Math.max(0, 0.8 - across) * 2.5; }
    return bad * len;
  };
}

export function cut(m: Mark, count: Count, seed: number): Puzzle { const work = cutting(m, count, seed); for (;;) { const { done, value } = work.next(); if (done) return value; } }
/** The same, a row at a time, so a page can answer in between. */
export function* cutting(m: Mark, count: Count, seed: number): Generator<undefined, Puzzle, undefined> {
  const tall = m.h > m.w * 1.15, [long, short] = GRID[count], cols = tall ? short : long, rows = tall ? long : short, scale = Math.min((cols * 0.76) / m.w, (rows * 0.72) / m.h);
  const r = random(seed * 7919 + count), cost = harm(m, cols, rows, scale), at = (c: number, w: number) => w * (cols + 1) + c;
  // Corners first, each moved a little to where it does least harm.
  const corners: Pt[] = [];
  for (let w = 0; w <= rows; w++) for (let c = 0; c <= cols; c++) {
    const edgeX = c === 0 || c === cols, edgeY = w === 0 || w === rows;
    let best: Pt = [c, w], least = Infinity;
    for (let k = 0; k < 9; k++) {
      const p: Pt = [edgeX ? c : c + (r() * 2 - 1) * 0.07, edgeY ? w : w + (r() * 2 - 1) * 0.07], bad = [0, 1, 2, 3].reduce((s, d) => s + cost(p, [p[0] + 0.12 * Math.cos((d * Math.PI) / 2), p[1] + 0.12 * Math.sin((d * Math.PI) / 2)]), 0);
      if (bad < least - 1e-9) { least = bad; best = p; }
    }
    corners.push(best);
    if (c === cols) yield;
  }
  const pieces: Puzzle["pieces"] = Array.from({ length: cols * rows }, (_, i) => ({ col: i % cols, row: Math.floor(i / cols), sides: [] })), edges: Edge[] = [], shapes: Pt[][] = [], near: Pt[][][] = pieces.map(() => []);
  const add = (P: Pt, Q: Pt, a: number, b: number) => {
    if (a < 0 || b < 0) { edges.push({ curve: [P, Q], a, b, flat: [P, Q] }); return edges.length - 1; }
    const dx = Q[0] - P[0], dy = Q[1] - P[1], put = ([x, y]: Pt): Pt => [P[0] + dx * x - dy * y, P[1] + dy * x + dx * y];
    const off = (p: Pt, q: Pt) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2, others = [...near[a], ...near[b]].flat(), clear = (line: Pt[]) => line.every((p) => off(p, P) < 0.17 ** 2 || off(p, Q) < 0.17 ** 2 || others.every((q) => off(p, q) >= WAIST ** 2));
    let best: { curve: Curve; flat: Pt[]; shape: Pt[] } | null = null, least = Infinity;
    for (let k = 0; k < 400 && (k < 26 || !best); k++) {
      const c = knob(r, r() < 0.5 ? 1 : -1), shape = flatten(c), flat = shape.map(put);
      if (shapes.some((s) => alike(s, shape, APART * 1.05)) || !clear(flat)) continue;
      let bad = 0; for (let i = 1; i < flat.length && bad < least; i++) bad += cost(flat[i - 1], flat[i]);
      if (bad < least) { least = bad; best = { curve: c.map(put), flat, shape }; }
    }
    if (!best) throw new Error("no room for a knob");
    edges.push({ curve: best.curve, a, b, flat: best.flat }); shapes.push(best.shape); near[a].push(best.flat); near[b].push(best.flat);
    return edges.length - 1;
  };
  const flatRow: number[][] = [], upright: number[][] = [];
  for (let w = 0; w <= rows; w++) {
    flatRow.push(Array.from({ length: cols }, (_, c) => add(corners[at(c, w)], corners[at(c + 1, w)], w ? (w - 1) * cols + c : -1, w < rows ? w * cols + c : -1)));
    yield;
    if (w < rows) upright.push(Array.from({ length: cols + 1 }, (_, c) => add(corners[at(c, w)], corners[at(c, w + 1)], c ? w * cols + c - 1 : -1, c < cols ? w * cols + c : -1)));
    yield;
  }
  for (const p of pieces) p.sides = [{ edge: flatRow[p.row][p.col], back: false }, { edge: upright[p.row][p.col + 1], back: false }, { edge: flatRow[p.row + 1][p.col], back: true }, { edge: upright[p.row][p.col], back: true }];
  return { count: pieces.length, cols, rows, edges, pieces, scale };
}

/** A piece's outline, clockwise on screen. `corner` marks where one side ends and the next begins. */
export function outline(p: Puzzle, i: number, steps?: number): { at: Pt; corner: boolean }[] {
  return p.pieces[i].sides.flatMap(({ edge, back }) => { const e = p.edges[edge], line = steps ? flatten(e.curve, steps) : e.flat; return (back ? [...line].reverse() : line).slice(0, -1).map((at, k) => ({ at, corner: k === 0 })); });
}
/** Its neighbours, clockwise from the one above; -1 at the border. */
export const neighbours = (p: Puzzle, i: number) => p.pieces[i].sides.map(({ edge }) => { const { a, b } = p.edges[edge]; return a === i ? b : a; });

// ---- the picture -----------------------------------------------------------------------------------------------

/** Lines that echo the logo's outline out to the border, each `step` cells further, the widest first. Drawn even-odd. */
export function echoes(m: Mark, p: Puzzle, step: number): Loop[][] {
  const n = 512, side = Math.max(p.cols, p.rows) * 1.08, k = side / n, ox = (p.cols - side) / 2, oy = (p.rows - side) / 2, u = (x: number) => (ox + (x + 0.5) * k - p.cols / 2) / p.scale, v = (y: number) => (oy + (y + 0.5) * k - p.rows / 2) / p.scale, mask = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) mask[y * n + x] = labelAt(m, u(x), v(y)) >= 0 ? 1 : 0;
  const field = outlineField(mask, n), put = (l: Loop): Loop => smooth(l, 4).map(([x, y]) => [ox + (x + 0.5) * k, oy + (y + 0.5) * k]);
  const far = field.reduce((a, b) => Math.max(a, b), 0) * side, rings: Loop[][] = [];
  // trace() closes a line at the border of the grid, which lies outside the picture.
  for (let d = Math.floor(far / step) * step; d > step / 2; d -= step) rings.push(trace(field.map((f) => 0.5 - (f * side - d)), n, n).filter((l) => l.length > 8).map(put));
  return rings;
}

/** What a puzzle and its table are printed in. `rings`: the lines around the logo, the nearest first, then over again; `step`: cells from one to the next. */
export type Look = { rings: string[]; step: number; back: string; ink: string; table: [string, string] };
const DARK: RGB = [20, 13, 36], LIGHT: RGB = [255, 250, 238];
export function lookOf(colors: string[], rows: number): Look {
  const all = colors.map(hexToRgb), vivid = (c: RGB) => { const [, s, l] = hsl(c); return s * (1 - Math.abs(2 * l - 1)); }, [main, other = main] = [...all].sort((a, b) => vivid(b) - vivid(a)), gray = vivid(main) < 0.08;
  // Yellow and orange turn to mud when they are darkened, so dark paper takes its tone from the deepest color there is.
  const deep = [...all].filter((c) => gray || vivid(c) >= 0.25).sort((a, b) => luminance(a) - luminance(b))[0] ?? main, set = (tone: RGB, paper: RGB) => [blend(tone, paper, 0.16), blend(tone, paper, 0.48), blend(tone === main ? other : main, paper, 0.76)];
  // Light paper or dark, whichever the logo stands out on in every one of its colors.
  const light = set(main, LIGHT), dark = set(deep, DARK), far = (rings: RGB[]) => Math.min(...all.map((c) => contrast(c, rings[0]))), onLight = far(light) >= far(dark);
  let back = main;
  for (let k = 0.9; Math.max(contrast(back, LIGHT), contrast(back, DARK)) < 4.5 && k > 0; k -= 0.1) back = blend(main, DARK, k);
  const floor = (c: RGB) => (onLight ? (luminance(c) > 0.3 ? c : blend(c, DARK, 0.72)) : blend(c, LIGHT, 0.72)), table: RGB[] = gray ? [[122, 117, 136], [150, 146, 162]] : [floor(main), other === main ? blend(floor(main), onLight ? DARK : LIGHT, 0.75) : floor(other)];
  return { rings: (onLight ? light : dark).map(rgbToHex), step: rows * 0.105, back: rgbToHex(back), ink: rgbToHex(contrast(back, LIGHT) >= Math.min(4.5, contrast(back, DARK)) ? LIGHT : DARK), table: [rgbToHex(table[0]), rgbToHex(table[1])] };
}

// ---- solving ---------------------------------------------------------------------------------------------------

/** How far off a drop may be, in cells. */
export const SNAP = 0.17;
/** Every piece's way from its own place, x and y one after the other: a puzzle is solved when they are all the same. */
export type Offsets = Float32Array;
export type Play = { at: Offsets; group: Int32Array };

/** Lays the pieces out over a table w × h cells in size, its middle on the puzzle's, one to a spot, every order as likely. No two neighbours start where they would snap. */
export function shuffle(p: Puzzle, seed: number, table: { w: number; h: number }): Offsets {
  const n = p.count, nx = Math.max(1, Math.min(n, Math.ceil(Math.sqrt((n * table.w) / table.h)))), ny = Math.ceil(n / nx), sw = table.w / nx, sh = table.h / ny, out = new Float32Array(n * 2);
  for (let turn = 0; ; turn++) {
    const r = random(seed + turn * 104729), spots = Array.from({ length: nx * ny }, (_, i) => i);
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    for (let i = 0; i < n; i++) {
      const s = spots[i], { col, row } = p.pieces[i], loose = (d: number) => (r() - 0.5) * Math.max(0.12, d - 1.3);
      out[i * 2] = (p.cols - table.w) / 2 + ((s % nx) + 0.5) * sw + loose(sw) - col - 0.5; out[i * 2 + 1] = (p.rows - table.h) / 2 + (Math.floor(s / nx) + 0.5) * sh + loose(sh) - row - 0.5;
    }
    if (turn > 60 || !p.edges.some(({ a, b }) => a >= 0 && b >= 0 && Math.hypot(out[a * 2] - out[b * 2], out[a * 2 + 1] - out[b * 2 + 1]) < SNAP * 2)) return out;
  }
}
export const start = (at: Offsets): Play => ({ at: at.slice(), group: Int32Array.from({ length: at.length / 2 }, (_, i) => i) });
export const solved = (s: Play) => s.group.every((g) => g === s.group[0]);
export const groupOf = (s: Play, i: number) => Array.from(s.group, (g, k) => (g === s.group[i] ? k : -1)).filter((k) => k >= 0);
export function move(s: Play, i: number, dx: number, dy: number) { for (const k of groupOf(s, i)) { s.at[k * 2] += dx; s.at[k * 2 + 1] += dy; } }

/** Lets go of piece i and the ones it is joined to: they snap to the nearest neighbour they almost touch, then to any other that lines up with it. Returns the pieces that were joined on. */
export function drop(p: Puzzle, s: Play, i: number, most = SNAP): number[] {
  const joined: number[] = [];
  for (let reach = most; ; reach = 0.02) {
    let best = Infinity, to = -1, from = -1;
    for (const { a, b } of p.edges) {
      if (a < 0 || b < 0 || s.group[a] === s.group[b]) continue;
      const mine = s.group[a] === s.group[i] ? a : s.group[b] === s.group[i] ? b : -1, other = mine === a ? b : a;
      if (mine < 0) continue;
      const d = Math.hypot(s.at[mine * 2] - s.at[other * 2], s.at[mine * 2 + 1] - s.at[other * 2 + 1]);
      if (d < reach && d < best) { best = d; to = other; from = mine; }
    }
    if (to < 0) return joined;
    move(s, i, s.at[to * 2] - s.at[from * 2], s.at[to * 2 + 1] - s.at[from * 2 + 1]);
    const theirs = groupOf(s, to), g = s.group[i];
    for (const k of theirs) { s.group[k] = g; s.at[k * 2] = s.at[i * 2]; s.at[k * 2 + 1] = s.at[i * 2 + 1]; joined.push(k); }
  }
}

/** An order to put the pieces in, each one next to those already there. */
export function growth(p: Puzzle, seed: number): number[] {
  const r = random(seed), out = [Math.floor(r() * p.count)], seen = new Set(out);
  while (out.length < p.count) { const edge = [...new Set(out.flatMap((i) => neighbours(p, i)).filter((i) => i >= 0 && !seen.has(i)))], i = edge[Math.floor(r() * edge.length)]; out.push(i); seen.add(i); }
  return out;
}

/** One piece on its way home, k from 0 to 1: how much of its offset is left, its height over the table in cells, and how far it leans the way it flies. */
export function flight(k: number): { left: number; up: number; lean: number } {
  const t = Math.min(1, Math.max(0, k)), go = Math.min(1, t / 0.86), e = go < 0.5 ? 4 * go ** 3 : 1 - 4 * (1 - go) ** 3;
  // Level and right above its place at 0.86, then straight down.
  const down = Math.max(0, (t - 0.86) / 0.14);
  return { left: 1 - e, up: (0.45 * Math.min(1, go * 6) + Math.sin(Math.PI * go) ** 0.8) * (1 - down * down), lean: 0.5 * Math.sin(Math.PI * go) };
}

export const clock = (ms: number) => { const s = Math.floor(ms / 1000), two = (n: number) => String(n).padStart(2, "0"), h = Math.floor(s / 3600); return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`; };

// ---- files -----------------------------------------------------------------------------------------------------

/** The finished puzzle's longer side in a cutting file and on paper, in mm: it fits US Letter and A4. */
export const LONG = 240;
const mm = (p: Puzzle) => LONG / Math.max(p.cols, p.rows);
/** Every cut once, in real millimetres: the outside as one closed line, the rest as the curves they are. */
export function cutSvg(p: Puzzle, title: string): string {
  const k = mm(p), n = (v: number) => String(Math.round(v * k * 1000) / 1000), at = ([x, y]: Pt) => `${n(x)} ${n(y)}`, lines = p.edges.filter((e) => e.curve.length > 2).map(({ curve: c }) => `M${at(c[0])}C${c.slice(1).map(at).join(" ")}`), name = title.replace(/[<>&"]/g, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(p.cols)}mm" height="${n(p.rows)}mm" viewBox="0 0 ${n(p.cols)} ${n(p.rows)}">\n<title>${name}, ${p.count} pieces</title>\n<g id="cut" fill="none" stroke="#FF0000" stroke-width="0.1">\n<path d="M0 0H${n(p.cols)}V${n(p.rows)}H0Z"/>\n${lines.map((d) => `<path d="${d}"/>`).join("\n")}\n</g>\n</svg>\n`;
}
/** Two sheets to print on both sides of one: the picture with its cuts as a hairline, and the message. `sides` are JPEG files. */
export function printPdf(p: Puzzle, sides: { jpeg: Uint8Array; w: number; h: number }[], paper: { w: number; h: number }): Uint8Array {
  const k = mm(p), wide = p.cols >= p.rows, pt = 72 / 25.4, W = Math.max(paper.w, paper.h) * pt, H = Math.min(paper.w, paper.h) * pt, [pw, ph] = wide ? [W, H] : [H, W], w = p.cols * k * pt, h = p.rows * k * pt, x0 = (pw - w) / 2, y0 = (ph - h) / 2, n = (v: number) => String(Math.round(v * 100) / 100), at = ([x, y]: Pt) => `${n(x0 + x * k * pt)} ${n(y0 + h - y * k * pt)}`;
  const cuts = `0.25 w 0.1 G ${n(x0)} ${n(y0)} ${n(w)} ${n(h)} re S\n` + p.edges.filter((e) => e.curve.length > 2).map(({ curve: c }) => `${at(c[0])} m ${[1, 4, 7].map((i) => `${c.slice(i, i + 3).map(at).join(" ")} c`).join(" ")} S`).join("\n");
  const parts: Uint8Array[] = [], starts: number[] = [], enc = new TextEncoder();
  let size = 0;
  const push = (...bits: (string | Uint8Array)[]) => { for (const b of bits) { const u = typeof b === "string" ? enc.encode(b) : b; parts.push(u); size += u.length; } }, obj = (...bits: (string | Uint8Array)[]) => { starts.push(size); push(`${starts.length} 0 obj\n`, ...bits, "\nendobj\n"); };
  push("%PDF-1.4\n");
  obj("<< /Type /Catalog /Pages 2 0 R >>"); obj(`<< /Type /Pages /Kids [${sides.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${sides.length} >>`);
  sides.forEach((s, i) => {
    const body = `q ${n(w)} 0 0 ${n(h)} ${n(x0)} ${n(y0)} cm /Im0 Do Q\n${i ? "" : cuts}`;
    obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pw)} ${n(ph)}] /Resources << /XObject << /Im0 ${4 + i * 3} 0 R >> >> /Contents ${5 + i * 3} 0 R >>`);
    obj(`<< /Type /XObject /Subtype /Image /Width ${s.w} /Height ${s.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${s.jpeg.length} >>\nstream\n`, s.jpeg, "\nendstream");
    obj(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  const xref = size;
  push(`xref\n0 ${starts.length + 1}\n0000000000 65535 f \n${starts.map((s) => `${String(s).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${starts.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out: Uint8Array = new Uint8Array(size);
  let pos = 0; for (const u of parts) { out.set(u, pos); pos += u.length; }
  return out;
}

// ---- the link --------------------------------------------------------------------------------------------------

export const MESSAGE = 140;
export type Shared = { message: string; count: Count; seed: number; kit: string | null; packed: string | null };
/**
 * The message goes scrambled, so a glance at the link gives nothing away. That hides it and does not protect it: the
 * key is the seed next to it. Two bytes in front of it tell when a part was lost on the way.
 */
const veil = (bytes: Uint8Array, seed: number) => { const r = random(seed ^ 0x5bd1e995); return bytes.map((b) => b ^ Math.floor(r() * 256)); };
const check = (bytes: Uint8Array) => { const n = bytes.reduce((s, b) => (Math.imul(s, 31) + b) >>> 0, 7); return [n & 255, (n >>> 8) & 255]; };
function hide(message: string, seed: number): string {
  const bytes = new TextEncoder().encode(message);
  return btoa(String.fromCharCode(...veil(Uint8Array.from([...check(bytes), ...bytes]), seed))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unhide(text: string | null, seed: number): string | null {
  if (!text || !/^[\w-]{4,900}$/.test(text)) return null;
  try { const all = veil(Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)), seed), bytes = all.slice(2), [a, b] = check(bytes); return a === all[0] && b === all[1] ? new TextDecoder().decode(bytes) : null; } catch { return null; }
}
/** The part after the #: everything about the puzzle. The message is last, so a link that was cut short is noticed. */
export function encode(s: Shared): string {
  const q = new URLSearchParams({ n: String(s.count), s: String(s.seed) });
  if (s.packed) q.set("g", s.packed); else if (s.kit) q.set("k", s.kit);
  q.set("m", hide(cleanWords(s.message, MESSAGE), s.seed));
  return q.toString();
}
export function decode(hash: string): Shared | null {
  const q = new URLSearchParams(hash.replace(/^#/, "")), count = Number(q.get("n")) as Count, seed = Number(q.get("s")), message = cleanWords(unhide(q.get("m"), seed), MESSAGE), kit = q.get("k"), packed = q.get("g");
  if (!COUNTS.includes(count) || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || !message || (!kit && !packed) || (kit !== null && !/^[\w-]{1,60}$/.test(kit)) || (packed !== null && packed.length > 6000)) return null;
  return { message, count, seed, kit: packed ? null : kit, packed };
}
