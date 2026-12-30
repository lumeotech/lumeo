import { outlineField } from "./cast.ts";
import { hexToRgb, rgbToHex, type RGB } from "./color.ts";
import type { Img } from "./embroider.ts";
import type { Mark } from "./logo-mark.ts";
import { perimeter, resample, smooth, trace, type Loop, type Pt } from "./morph.ts";

/**
 * /laser: a brand's logo as one scan path, the way a show laser draws it. One beam runs round every outline, goes dark
 * for the jumps between them and starts over, a few dozen times a second. Pure, no browser: the outlines, the order of
 * the strokes, the points with their dwells, how often the picture repeats, and the ILDA file that show software reads.
 * Places are x right and y up, the logo's longer side from -1 to 1.
 */

/** How many points a second the path is planned for, how often it should then repeat, and below what it flickers. */
export const RATE = 30_000, STEADY = 30, FLICKER = 20;
/** Lit steps along an outline (the finest and the widest), and the dark ones of a jump. */
const FINE = 0.016, WIDE = 0.05, JUMP = 0.12;
/** Points the beam rests for: at a corner so the mirrors catch up, before and after a jump so it is dark in time. */
const CORNER = 3, REST = 3;
/** The most a curve may turn between two points, in radians, however short that makes the step: a small dot stays round. */
const BEND = 0.45;

/** One closed outline in one color. `runs` go from corner to corner: two points when straight, many along a curve. */
export type Stroke = { ink: number; runs: Pt[][]; sharp: boolean };
export type Jump = { from: Pt; to: Pt };
export type Scan = {
  n: number;
  x: Float32Array;
  y: Float32Array;
  /** The color of each point, -1 where the beam is dark. */
  ink: Int8Array;
  /** The stroke a point belongs to, in drawing order; a jump counts to the stroke it leads to. */
  stroke: Int16Array;
  /** 1 where the beam rests on a corner. */
  corner: Uint8Array;
  colors: string[];
  strokes: Stroke[];
  jumps: Jump[];
  /** Pictures a second at RATE. */
  hz: number;
};

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** A kit color as light: a beam cannot be dark or grey, so the hue is kept, its white share mostly taken out and the rest turned up. A color without a hue is white. */
export function beamColor(hex: string): string {
  const c = hexToRgb(hex), low = Math.min(...c), high = Math.max(...c);
  if (high - low < 24) return "#FFFFFF";
  const v = c.map((q) => q - low * 0.75), top = Math.max(...v);
  return rgbToHex(v.map((q) => Math.round((q / top) * 255)) as RGB);
}

/** The runs of one traced loop: its corners found and set where their two sides meet, straight sides made straight. */
function runsOf(loop: Loop): { runs: Loop[]; sharp: boolean } {
  const n = Math.max(24, Math.round(perimeter(loop))), p = resample(smooth(loop, 3), n), at = (i: number) => p[((i % n) + n) % n], R = Math.min(6, Math.floor(n / 8));
  const turn = p.map((_, i) => { const [a, b, c] = [at(i - R), at(i), at(i + R)]; let d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return Math.abs(d); });
  // A small circle turns fast everywhere, so a corner has to turn clearly more than a circle of this length would.
  const corners = p.map((_, i) => i).filter((i) => { if (turn[i] < Math.max(0.6, 0.5 + (2 * Math.PI * R) / n)) return false; for (let k = -R; k <= R; k++) { const v = turn[(i + k + n) % n]; if (v > turn[i] || (v === turn[i] && k < 0)) return false; } return true; });
  const soft = (l: Loop) => { let q = l; for (let k = 0; k < Math.min(40, (l.length * l.length) / 80); k++) q = q.map((v, i) => (i && i < q.length - 1 ? [(q[i - 1][0] + 2 * v[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * v[1] + q[i + 1][1]) / 4] : v)); return q; };
  if (!corners.length) { const l = smooth(p, Math.min(40, Math.ceil((n * n) / 330))); return { runs: [[...l, l[0]]], sharp: false }; }
  const tip = corners.map((i): Pt => {
    const [a, b, c, d] = [at(i - R - 4), at(i - 3), at(i + 3), at(i + R + 4)], ux = b[0] - a[0], uy = b[1] - a[1], vx = d[0] - c[0], vy = d[1] - c[1], cross = ux * vy - uy * vx;
    if (Math.abs(cross) < 1e-6) return at(i);
    const k = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / cross, t: Pt = [a[0] + ux * k, a[1] + uy * k];
    return dist(t, at(i)) < 6 ? t : at(i);
  });
  const runs = corners.map((i, k): Loop => {
    const k2 = (k + 1) % corners.length, j = corners[k2] + (k2 <= k ? n : 0), a = tip[k], b = tip[k2], mid: Loop = [];
    for (let m = i + 3; m <= j - 3; m++) mid.push(at(m));
    const L = dist(a, b) || 1, off = Math.max(0, ...mid.map((q) => Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L));
    return corners.length > 1 && off < 1.1 ? [a, b] : soft([a, ...mid, b]);
  });
  return { runs, sharp: true };
}

/**
 * A logo with a color run comes out of the tracer cut into bands. Patches that meet without a real step in color are one
 * piece again, in the color most of it has: `img` is the picture the mark was read from.
 */
export function joinRuns(m: Mark, img: Img): Mark {
  const { n, label } = m, long = Math.max(img.w, img.h), k = long / (n * 0.8), patch = new Int32Array(n * n).fill(-1), up: number[] = [], ink: number[] = [], size: number[] = [];
  const rgb = (i: number) => { const u = Math.floor(((i % n) + 0.5 - n / 2) * k + img.w / 2), v = Math.floor((((i / n) | 0) + 0.5 - n / 2) * k + img.h / 2), at = (v * img.w + u) * 4; return [img.rgba[at], img.rgba[at + 1], img.rgba[at + 2]]; };
  const top = (a: number): number => (up[a] === a ? a : (up[a] = top(up[a])));
  for (let i = 0; i < n * n; i++) {
    if (label[i] < 0 || patch[i] >= 0) continue;
    const id = up.length, todo = [i]; up.push(id); ink.push(label[i]); size.push(0); patch[i] = id;
    while (todo.length) { const c = todo.pop()!; size[id]++; for (const d of [1, -1, n, -n]) if (patch[c + d] === -1 && label[c + d] === label[i]) { patch[c + d] = id; todo.push(c + d); } }
  }
  const step = new Map<string, [number, number]>();
  for (let i = 0; i < n * n; i++) for (const d of [1, n]) {
    const a = patch[i], b = patch[i + d], near = i - 2 * d, far = i + 3 * d;
    if (a < 0 || b === undefined || b < 0 || a === b || patch[near] !== a || patch[far] !== b) continue;
    const p = rgb(near), q = rgb(far), key = a < b ? `${a},${b}` : `${b},${a}`, s = step.get(key) ?? [0, 0];
    step.set(key, [s[0] + Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]), s[1] + 1]);
  }
  for (const [key, [sum, count]] of step) if (sum / count < 45) { const [a, b] = key.split(",").map((v) => top(+v)); if (a !== b) up[b] = a; }
  const share = new Map<number, number[]>();
  up.forEach((_, a) => { const s = share.get(top(a)) ?? m.colors.map(() => 0); s[ink[a]] += size[a]; share.set(top(a), s); });
  return { ...m, label: label.map((l, i) => { if (l < 0) return l; const s = share.get(top(patch[i]))!; return s.indexOf(Math.max(...s)); }) };
}

/** Every outline of the logo, color by color. Two colors that touch are drawn a hair apart, so neither line hides the other. */
export const strokesOf = (m: Mark): Stroke[] => m.colors.flatMap((_, ink) => strokesIn(m, ink));
/** The outlines of one color: a page takes them one by one, since each is a fifth of a second of work. */
export function strokesIn(m: Mark, ink: number): Stroke[] {
  const { n } = m, long = Math.max(m.w, m.h), k = (2 / long) / (n * 0.8), out: Stroke[] = [];
  if (!m.label.includes(ink)) return out;
  const mask = Uint8Array.from(m.label, (l) => (l === ink ? 1 : 0)), away = m.colors.length > 1 ? 0.0055 : 0, field = outlineField(mask, n).map((d) => 0.5 - (d + away) * n * 0.25);
  for (const loop of trace(field, n, n)) {
    if (perimeter(loop) < n * 0.03) continue;
    const { runs, sharp } = runsOf(loop);
    out.push({ ink, sharp, runs: runs.map((r) => r.map(([x, y]): Pt => [(x + 0.5 - n / 2) * k, (n / 2 - y - 0.5) * k])) });
  }
  return out;
}

/** The most outlines one path takes; a busier logo keeps its longest ones. */
export const MOST = 160;
const reach = (s: Stroke) => s.runs.reduce((l, r) => l + r.reduce((m, p, i) => (i ? m + dist(p, r[i - 1]) : m), 0), 0);

/** Where a stroke can be entered: its corners, or a dozen places round a smooth one. */
const doors = (s: Stroke): Pt[] => (s.sharp ? s.runs.map((r) => r[0]) : Array.from({ length: 12 }, (_, i) => s.runs[0][Math.floor((i * (s.runs[0].length - 1)) / 12)]));

/** The order of the strokes and the door of each, for short dark ways: nearest first from every start, then swapped while that helps. */
export function route(strokes: Stroke[]): { order: number[]; door: number[]; dark: number } {
  const D = strokes.map(doors), n = strokes.length;
  const length = (o: number[], d: number[]) => o.reduce((s, a, i) => { const b = o[(i + 1) % n]; return s + dist(D[a][d[a]], D[b][d[b]]); }, 0);
  const settle = (o: number[], d: number[]) => { for (let again = true, k = 0; again && k < 8; k++) { again = false; o.forEach((a, i) => { const p = o[(i - 1 + n) % n], q = o[(i + 1) % n]; let best = d[a], near = Infinity; D[a].forEach((v, j) => { const w = dist(v, D[p][d[p]]) + dist(v, D[q][d[q]]); if (w < near - 1e-9) { near = w; best = j; } }); if (best !== d[a]) { d[a] = best; again = true; } }); } return length(o, d); };
  let order: number[] = [], door: number[] = [], dark = Infinity;
  for (let first = 0; first < Math.min(n, 24); first++) {
    const left = new Set(strokes.keys()), o = [first], d: number[] = new Array(n).fill(0);
    left.delete(first);
    while (left.size) {
      const here = o[o.length - 1]; let next = -1, near = Infinity;
      for (const s of left) D[s].forEach((v, j) => { const w = dist(v, D[here][d[here]]); if (w < near) { near = w; next = s; d[s] = j; } });
      left.delete(next); o.push(next);
    }
    const total = settle(o, d);
    if (total < dark) { dark = total; order = [...o]; door = [...d]; }
  }
  // shortcut: swapping grows with the cube of the strokes, so a busy logo keeps the nearest-first order; a real 2-opt with distances only if long jumps ever show
  for (let again = n > 3 && n <= 24, k = 0; again && k < 20; k++) {
    again = false;
    for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) {
      const o = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)], d = [...door], total = settle(o, d);
      if (total < dark - 1e-6) { dark = total; order = o; door = d; again = true; }
    }
  }
  return { order, door, dark };
}

/** `p` cut into equal steps no longer than `step`, without its first point. */
function steps(p: Pt[], step: number): Pt[] {
  const far = [0]; for (let i = 1; i < p.length; i++) far.push(far[i - 1] + dist(p[i], p[i - 1]));
  const all = far[p.length - 1], n = Math.max(1, Math.ceil(all / step)), out: Pt[] = [];
  for (let k = 1, i = 1; k <= n; k++) {
    const want = (all * k) / n;
    while (i < p.length - 1 && far[i] < want) i++;
    const u = far[i] > far[i - 1] ? Math.min(1, (want - far[i - 1]) / (far[i] - far[i - 1])) : 1;
    out.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u]);
  }
  return out;
}

/** The step at which a curve turns by BEND on average. */
function tight(r: Pt[]): number {
  let long = 0, turn = 0;
  for (let i = 1; i < r.length; i++) { long += dist(r[i], r[i - 1]); if (i > 1) { const a = [r[i - 1][0] - r[i - 2][0], r[i - 1][1] - r[i - 2][1]], b = [r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]]; turn += Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])); } }
  return Math.max(0.004, (long * BEND) / Math.max(BEND, turn));
}

/** The logo's strokes as one round of the beam: as fine as it can be and still repeat STEADY times a second, or as wide as still looks smooth. */
export function scanOf(all: Stroke[], colors: string[]): Scan | null {
  if (!all.length) return null;
  const strokes = all.length > MOST ? [...all].sort((a, b) => reach(b) - reach(a)).slice(0, MOST) : all;
  const { order, door } = route(strokes), light = colors.map(beamColor);
  const drawn = order.map((s): Stroke => {
    const { runs, sharp, ink } = strokes[s], d = door[s];
    if (sharp) return { ink, sharp, runs: [...runs.slice(d), ...runs.slice(0, d)] };
    const l = runs[0].slice(0, -1), i = Math.floor((d * l.length) / 12);
    return { ink, sharp, runs: [[...l.slice(i), ...l.slice(0, i), l[i]]] };
  });
  const plan = (step: number) => {
    const pts: [number, number, number, number, number][] = [], jumps: Jump[] = [], put = (p: Pt, ink: number, s: number, corner = 0, times = 1) => { while (times--) pts.push([p[0], p[1], ink, s, corner]); };
    drawn.forEach((s, i) => {
      const from = drawn[(i - 1 + drawn.length) % drawn.length].runs[0][0], to = s.runs[0][0], way = dist(from, to);
      if (drawn.length > 1) {
        jumps.push({ from, to });
        put(from, -1, i, 0, REST);
        const n = Math.max(1, Math.ceil(way / JUMP));
        for (let k = 1; k <= n; k++) { const u = k / n, e = u * u * (3 - 2 * u); put([from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e], -1, i); }
        put(to, -1, i, 0, REST);
      }
      put(to, s.ink, i, s.sharp ? 1 : 0, s.sharp ? CORNER : 1);
      s.runs.forEach((r) => { const go = steps(r, r.length === 2 ? step * 1.6 : Math.min(step, tight(r))); go.forEach((p, k) => put(p, s.ink, i, k === go.length - 1 && s.sharp ? 1 : 0, k === go.length - 1 && s.sharp ? CORNER : 1)); });
    });
    return { pts, jumps };
  };
  let step = FINE, got = plan(step);
  while (got.pts.length > RATE / STEADY && step < WIDE) { step = Math.min(WIDE, step * 1.12); got = plan(step); }
  const { pts, jumps } = got, n = pts.length, col = (k: number) => pts.map((p) => p[k]);
  return { n, x: Float32Array.from(col(0)), y: Float32Array.from(col(1)), ink: Int8Array.from(col(2)), stroke: Int16Array.from(col(3)), corner: Uint8Array.from(col(4)), colors: light, strokes: drawn, jumps, hz: RATE / n };
}

// ---- the beam in time ------------------------------------------------------------------------------------------

/** Rounds a second at the slow end of the speed control. */
export const SLOW = 1 / 12;
/** The speed control: 0 is SLOW, 1 is as often as the path really repeats, even steps in between by ratio. */
export const roundsAt = (v: number, hz: number) => SLOW * (hz / SLOW) ** Math.min(1, Math.max(0, v));

/** Firing the laser: rounds drawn after `t` seconds and how fast it then goes. One slow round, then faster and faster. */
const FIRST = 2.6, PACE = 0.38, PUSH = 1.5;
export const FIRE = 4.4, CLIP = 8;
export function fireAt(t: number): { round: number; rate: number } {
  const u = Math.max(0, t - FIRST);
  return { round: PACE * (Math.min(t, FIRST) + (Math.exp(PUSH * u) - 1) / PUSH), rate: PACE * Math.exp(PUSH * u) };
}

export type Beam = { line: (i: number) => number; air: (i: number) => number; dot: number | null; ray: number };
/**
 * What an eye makes of the beam after `round` rounds at `rate` rounds a second: a dot with a trail, and from about two and
 * a half rounds on a picture that stands still. Drawn as it is, the dot at five or ten rounds a second would strobe on a
 * screen, so the trail closes before a place could flash three times a second. The one ray sweeps the same air on every
 * stroke and goes dark on every jump, so it gives way to a slowly fading fan of light well before that.
 */
export function beamAt(scan: Pick<Scan, "n">, round: number, rate: number): Beam {
  const { n } = scan, head = round * n, k = Math.min(1, Math.max(0, (rate - 0.6) / 1.8)), still = k * k * (3 - 2 * k), tail = n * (0.3 + 0.5 * still);
  if (still >= 1) return { line: () => 1, air: () => 1, dot: null, ray: 0 };
  const age = (i: number) => (head < i ? Infinity : (head - i) % n), swift = Math.min(1, Math.max(0, (rate - 0.09) / 0.17)), fan = n * (0.07 + 0.38 * swift), mix = (v: number) => v + (1 - v) * still;
  return {
    line: (i) => { const a = age(i); return a === Infinity ? 0 : mix(0.12 + 0.88 * Math.exp(-a / tail)); },
    air: (i) => { const a = age(i); return a === Infinity ? 0 : mix(a < fan ? (0.9 - 0.4 * swift) * (1 - a / fan) : 0); },
    dot: still < 0.5 ? head % n : null, ray: (1 - 0.8 * swift) * (1 - Math.min(1, 2 * still)),
  };
}

// ---- taking it along -------------------------------------------------------------------------------------------

/** The path as a drawing: every stroke in its beam color, the dark jumps dashed. */
export function scanSvg(scan: Scan, title: string): string {
  const S = 500, M = 540, at = ([x, y]: Pt) => `${+(M + x * S).toFixed(2)} ${+(M - y * S).toFixed(2)}`, safe = title.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const lit = scan.strokes.map((s) => `<path stroke="${scan.colors[s.ink]}" d="M${s.runs.map((r, i) => (i ? r.slice(1) : r).map(at).join("L")).join("L")}Z"/>`), dark = scan.jumps.map((j) => `<path d="M${at(j.from)}L${at(j.to)}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${M * 2} ${M * 2}" fill="none" stroke-linejoin="round" stroke-linecap="round"><title>${safe}: laser path, ${scan.n} points</title><rect width="${M * 2}" height="${M * 2}" fill="#04151B"/><g id="jumps" stroke="#7C98A0" stroke-width="2" stroke-dasharray="2 9">${dark.join("")}</g><g id="beam" stroke-width="5">${lit.join("")}</g></svg>`;
}

export const WALLS = ["tower", "brick", "water"] as const;
export type Wall = (typeof WALLS)[number];
/** Ready-made kits go by name, any other logo travels packed after the #. */
export function laserLink(origin: string, kit: { id: string } | { packed: string }, wall: Wall): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), ...(wall === "tower" ? {} : { wall }) }).toString();
  return `${origin}/laser${q ? `?${q}` : ""}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readLaserLink(search: string, hash: string): { kit: string | null; packed: string | null; wall: Wall } {
  const q = new URLSearchParams(search);
  return { kit: q.get("kit"), packed: hash.replace(/^#/, "") || null, wall: WALLS.find((w) => w === q.get("wall")) ?? "tower" };
}

// ---- the ILDA file ---------------------------------------------------------------------------------------------

/** How much of the scanner's field the logo fills: the edge of the field is where mirrors are at their worst. */
const FIELD = 0.9, HEAD = 32, POINT = 8;
const ascii = (s: string) => s.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").slice(0, 8);

/**
 * The scan as an ILDA Image Data Transfer file with one frame in format 5 (2D, true color), big-endian. A point is x and y
 * (signed 16 bit), a status byte (bit 7 the frame's last point, bit 6 beam off), then blue, green, red. A header with no
 * points ends the file. The speed is not part of the format: it is set in the show software.
 * Laid out after ILDA_IDTF14 revision 011 (2014), sections 2.3, 3.1, 4.2 and 5.2.
 */
export function ildaFile(scan: Scan, name: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(HEAD * 2 + scan.n * POINT), view = new DataView(bytes.buffer), text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i); };
  const head = (at: number, points: number) => { text(at, "ILDA"); bytes[at + 7] = 5; text(at + 8, ascii(name)); text(at + 16, "Lumeo"); view.setUint16(at + 24, points); view.setUint16(at + 28, 1); };
  head(0, scan.n);
  const rgb = scan.colors.map(hexToRgb), to = (v: number) => Math.round(Math.min(1, Math.max(-1, v * FIELD)) * 32767);
  for (let i = 0; i < scan.n; i++) {
    const at = HEAD + i * POINT, lit = scan.ink[i] >= 0, [r, g, b] = lit ? rgb[scan.ink[i]] : [0, 0, 0];
    view.setInt16(at, to(scan.x[i])); view.setInt16(at + 2, to(scan.y[i]));
    bytes.set([(i === scan.n - 1 ? 0x80 : 0) | (lit ? 0 : 0x40), b, g, r], at + 4);
  }
  head(HEAD + scan.n * POINT, 0);
  return bytes;
}

export type IldaFrame = { name: string; company: string; points: { x: number; y: number; dark: boolean; last: boolean; rgb: RGB }[] };
/** Reads the format 5 frames of an ILDA file back. Throws on anything else. */
export function readIlda(bytes: Uint8Array): IldaFrame[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), text = (at: number, n: number) => String.fromCharCode(...bytes.subarray(at, at + n)).replace(/\0+$/, ""), frames: IldaFrame[] = [];
  for (let at = 0; ; ) {
    if (at + HEAD > bytes.length) throw new Error("the file stops without an end record");
    if (text(at, 4) !== "ILDA" || bytes[at + 7] !== 5) throw new Error("not an ILDA format 5 section");
    const n = view.getUint16(at + 24), frame: IldaFrame = { name: text(at + 8, 8), company: text(at + 16, 8), points: [] };
    at += HEAD;
    if (!n) return frames;
    if (at + n * POINT > bytes.length) throw new Error("the file is cut short");
    for (let i = 0; i < n; i++, at += POINT) frame.points.push({ x: view.getInt16(at), y: view.getInt16(at + 2), dark: !!(bytes[at + 4] & 0x40), last: !!(bytes[at + 4] & 0x80), rgb: [bytes[at + 7], bytes[at + 6], bytes[at + 5]] });
    frames.push(frame);
  }
}
