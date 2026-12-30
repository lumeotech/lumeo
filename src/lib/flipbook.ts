import { outlineField } from "./cast.ts";
import { blend, contrast, hexToRgb, rgbToHex } from "./color.ts";
import type { Img } from "./embroider.ts";
import { labelAt, type Mark } from "./logo-mark.ts";
import { area, centroid, perimeter, resample, smooth, trace, type Loop, type Pt } from "./morph.ts";
import { A4, ascii, pdfFile, pdfText } from "./pdf.ts";

/**
 * Flipbook (/flipbook): a logo that moves on 48 sheets of paper. Every page is flat shapes worked out from its number
 * alone, so any page can be drawn, printed or shown on its own. Also the way a page bends and falls, and the print
 * layout. Millimeters, y down on the page. Pure, so all of it is tested.
 */
export const PAGES = 48;
/** Cover, the pages, back. */
export const LEAVES = PAGES + 2;
/** One page of the book; `bind` is the strip on the left that the clip holds. */
export const PAGE = { w: 92, h: 50, bind: 16 } as const;
/** The middle of the drawing. */
export const MID: Pt = [PAGE.bind + (PAGE.w - PAGE.bind) / 2 + 3, PAGE.h / 2];

/** One flat shape: filled loops (holes by the even-odd rule) or a round-ended line, kept inside `clip` when there is one. */
export type Ink = { loops: Loop[]; color: string; line?: number; open?: boolean; clip?: Loop[] };
export type Layer = { color: string; loops: Loop[] };
/** The logo in vector, its longer side 1 and its middle at 0, with the circles that fill it. */
export type Art = { layers: Layer[]; w: number; h: number; dots: { x: number; y: number; r: number; layer: number }[] };

export const STORIES = [
  { id: "line", name: "One line", about: "A line curls up into the logo and fills it." },
  { id: "bounce", name: "Bounce", about: "The logo drops in, squashes, flips and lands." },
  { id: "multiply", name: "Multiply", about: "One dot splits into 32 and they build the logo." },
] as const;
export type StoryId = (typeof STORIES)[number]["id"];
export type Book = { art: Art; story: StoryId; paper: string; cover: string; coverLogo: (string | null)[]; edge: string; name: string };

const c01 = (v: number) => Math.min(1, Math.max(0, v)), io = (v: number) => { const k = c01(v); return k * k * (3 - 2 * k); }, out = (v: number) => 1 - (1 - c01(v)) ** 3, mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** The same number for the same input, 0 to 1. */
const dice = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const move = (loops: Loop[], f: (p: Pt) => Pt) => loops.map((l) => l.map(f));

// ---- the logo in vector ----------------------------------------------------------------------------------------

const DOTS = 32, GRID_N = 256;
/**
 * `img` is the logo as it was cut out, `m` the same logo read for its colors. A part whose color only fades (a gradient)
 * becomes one flat color; parts that meet in a hard edge stay apart.
 */
export function artOf(m: Mark, img: Img): Art {
  const { w, h, rgba } = img, long = Math.max(w, h), size = w * h, own = new Int16Array(size).fill(-1), part = new Int32Array(size).fill(-1), steps4 = [1, -1, w, -w];
  for (let i = 0; i < size; i++) if (rgba[i * 4 + 3] >= 128) own[i] = Math.max(0, labelAt(m, ((i % w) + 0.5 - w / 2) / long, (((i / w) | 0) + 0.5 - h / 2) / long, 0.03));
  const tones: string[] = [...m.colors], sheet: Int16Array = own.slice(), work = new Int32Array(size);
  for (let from = 0, parts = 0; from < size; from++) {
    if (own[from] < 0 || part[from] >= 0) continue;
    let n = 1, steps = 0, edges = 0;
    const sum = [0, 0, 0], seen = new Map<number, number>();
    work[0] = from; part[from] = parts;
    for (let q = 0; q < n; q++) {
      const i = work[q], x = i % w;
      seen.set(own[i], (seen.get(own[i]) ?? 0) + 1);
      for (let c = 0; c < 3; c++) sum[c] += rgba[i * 4 + c];
      for (let k = 0; k < 4; k++) {
        const d = steps4[k], ok = k === 0 ? x < w - 1 : k === 1 ? x > 0 : k === 2 ? i + w < size : i >= w;
        if (!ok || own[i + d] < 0) continue;
        if (own[i + d] !== own[i] && d > 0 && own[i - 3 * d] >= 0 && own[i + 4 * d] >= 0) { edges++; for (let c = 0; c < 3; c++) steps += Math.abs(rgba[(i + 4 * d) * 4 + c] - rgba[(i - 3 * d) * 4 + c]); }
        if (part[i + d] < 0) { part[i + d] = parts; work[n++] = i + d; }
      }
    }
    if (seen.size > 1 && edges && steps / edges < 90) { const tone = tones.push(rgbToHex([sum[0] / n, sum[1] / n, sum[2] / n])) - 1; for (let q = 0; q < n; q++) sheet[work[q]] = tone; }
    parts++;
  }
  const layers: Layer[] = [], dots: Art["dots"] = [], spots: { x: number; y: number; layer: number; r: number }[] = [];
  tones.forEach((color, tone) => {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < size; i++) if (sheet[i] === tone) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < x0) return;
    // Softened a little, so the outline runs between the pixels.
    const pad = 9, W = x1 - x0 + 1 + 2 * pad, H = y1 - y0 + 1 + 2 * pad;
    let soft: Float32Array = new Float32Array(W * H);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (sheet[y * w + x] === tone) soft[(y - y0 + pad) * W + x - x0 + pad] = 1;
    for (let k = 0; k < 3; k++) for (const d of [1, W]) { const o: Float32Array = new Float32Array(W * H); for (let i = 2 * W; i < W * H - 2 * W; i++) o[i] = (soft[i - 2 * d] + 4 * soft[i - d] + 6 * soft[i] + 4 * soft[i + d] + soft[i + 2 * d]) / 16; soft = o; }
    const loops = trace(soft, W, H).map((l) => smooth(l, 3)).filter((l) => Math.abs(area(l)) > 30).map((l) => thin(l.map(([x, y]) => [(x + x0 - pad + 0.5 - w / 2) / long, (y + y0 - pad + 0.5 - h / 2) / long] as Pt), 0.00025));
    if (!loops.length) return;
    const g = GRID_N, mask = new Uint8Array(g * g), unit = (v: number) => ((v + 0.5) / g - 0.5) * 1.1;
    for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) { const u = Math.floor(unit(x) * long + w / 2), v = Math.floor(unit(y) * long + h / 2); if (u >= 0 && v >= 0 && u < w && v < h && sheet[v * w + u] === tone) mask[y * g + x] = 1; }
    const field = outlineField(mask, g);
    for (let i = 0; i < g * g; i += 2) if (field[i] < -0.004) spots.push({ x: unit(i % g), y: unit((i / g) | 0), layer: layers.length, r: -field[i] * 1.1 });
    layers.push({ color, loops });
  });
  // Circles packed into the logo, the biggest that fits each time; every color gets its first.
  const take = (of: typeof spots) => {
    const best = of.reduce((p, q) => (q.r > p.r ? q : p), of[0]);
    if (!best || best.r <= 0) return false;
    const dot = { ...best }; dots.push(dot);
    for (const q of spots) q.r = Math.min(q.r, Math.hypot(q.x - dot.x, q.y - dot.y) - dot.r);
    return true;
  };
  layers.slice(0, DOTS).forEach((_, layer) => take(spots.filter((q) => q.layer === layer)));
  while (dots.length < DOTS && spots.length && take(spots));
  for (let i = 0; dots.length < DOTS && dots.length; i++) dots.push({ ...dots[i] });
  return { layers, w: w / long, h: h / long, dots };
}
/** The loop without the points that lie on the line between their neighbors, give or take `off`. */
function thin(l: Loop, off: number): Loop {
  const keep = new Uint8Array(l.length), far = l.reduce((b, p, i) => (Math.hypot(p[0] - l[0][0], p[1] - l[0][1]) > Math.hypot(l[b][0] - l[0][0], l[b][1] - l[0][1]) ? i : b), 0), work: [number, number][] = [[0, far], [far, l.length]];
  keep[0] = keep[far] = 1;
  while (work.length) {
    const [a, b] = work.pop()!, p = l[a], q = l[b % l.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9;
    let at = -1, most = off;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((q[0] - p[0]) * (p[1] - l[i][1]) - (p[0] - l[i][0]) * (q[1] - p[1])) / len; if (d > most) { most = d; at = i; } }
    if (at > 0) { keep[at] = 1; work.push([a, at], [at, b]); }
  }
  return l.filter((_, i) => keep[i]);
}

/** How big the logo's longer side is on the page. */
export const sizeOf = (a: Art) => Math.min(48 / a.w, 30 / a.h);

/** The colors of a book. `ground`: the paper, white when the logo would not show on it. */
export function bookOf(art: Art, name: string, story: StoryId, colors: string[], brandPaper: boolean): Book {
  const inks = art.layers.map((l) => l.color), shows = (g: string) => inks.every((c) => contrast(c, g) >= 1.5), paper = [...(brandPaper ? colors : []), "#FFFFFF", "#14151A"].find(shows) ?? "#FFFFFF";
  const strong = [...inks].sort((a, b) => Math.abs(contrast(a, "#FFFFFF") - 5) - Math.abs(contrast(b, "#FFFFFF") - 5))[0] ?? "#1C49F2", cover = colors.find((c) => c !== paper && contrast(c, paper) >= 1.6 && shows(c)) ?? strong;
  const coverLogo = inks.map((c) => (contrast(c, cover) >= 1.5 ? null : contrast("#FFFFFF", cover) >= 1.8 ? "#FFFFFF" : "#14151A"));
  return { art, story, paper, cover, coverLogo, edge: paper, name };
}

// ---- the three stories -----------------------------------------------------------------------------------------

/** From this page on the drawing is the finished logo. */
export const DONE = 44;
type Pose = { x?: number; y?: number; sx?: number; sy?: number; turn?: number };
/** The logo's layers on the page: squashed and moved about its foot, turned about its middle. */
function placed(a: Art, p: Pose = {}): Layer[] {
  const s = sizeOf(a), foot = (a.h * s) / 2, { x = 0, y = 0, sx = 1, sy = 1, turn = 0 } = p, c = Math.cos(turn), n = Math.sin(turn);
  return a.layers.map((l) => ({ color: l.color, loops: move(l.loops, ([u, v]) => { const q = (u * c - v * n) * s, r = (u * n + v * c) * s; return [MID[0] + x + q * sx, MID[1] + y + foot + (r - foot) * sy]; }) }));
}
const fills = (ls: Layer[]): Ink[] => ls.map((l) => ({ loops: l.loops, color: l.color }));
/** The hundredth of a millimeter is there because a line of no length has no round ends on a canvas. */
const stroke = ([p, q]: Loop, line: number, color: string, clip?: Loop[]): Ink => ({ loops: [[p, [q[0] + 0.01, q[1]]]], color, line, open: true, ...(clip ? { clip } : {}) });
/** A line that is never quite still, the way a redrawn one is; it calms down towards the last page. */
const boil = (loops: Loop[], i: number, amp: number) => (amp <= 0 ? loops : move(loops, ([x, y]) => [x + amp * Math.sin(y * 0.31 + dice(i >> 1) * 40), y + amp * Math.sin(x * 0.27 + dice((i >> 1) + 9) * 40)]));
/** A hop with a crouch before it and a wobble after it, for the end of a story: the squash and the height, `d` pages in. */
const hop = (d: number): Pose => {
  if (d < 0 || d > 14) return {};
  if (d < 3) { const sy = [0.9, 0.78, 0.84][d]; return { sy, sx: 1 / sy }; }
  if (d < 8) { const k = (d - 2.4) / 5.2, sy = [1.18, 1.1, 1, 1.05, 1.14][d - 3]; return { y: -20 * k * (1 - k), sy, sx: 1 / sy }; }
  const sy = [0.7, 0.86, 1.1, 1.04, 0.96, 0.99, 1][d - 8]; return { sy, sx: 1 / sy };
};

function lineStory(b: Book, i: number): Ink[] {
  const { art: a } = b, s = sizeOf(a), W = 1.7, all = a.layers.flatMap((l) => l.loops.map((loop) => ({ loop, color: l.color }))).filter((l) => perimeter(l.loop) * s > 6).slice(0, 40), rows = all.length, fill = io((i - 21) / 9), most = 2.1 * Math.max(...a.dots.map((d) => d.r)) * s;
  if (i >= 31) return fills(placed(a, hop(i - 31)));
  const inks: Ink[] = [];
  if (fill > 0) for (const l of placed(a)) l.loops.forEach((loop) => inks.push({ loops: [loop], color: l.color, line: W + fill * Math.max(0, most - W), clip: l.loops }));
  all.forEach(({ loop, color }, j) => {
    const N = 220, ring = resample(loop, N), low = ring.reduce((m, p, q) => (p[1] > ring[m][1] ? q : m), 0);
    // It opens at its top, so the middle of the line is the foot of the shape.
    const start = (low + N / 2) % N, pts = Array.from({ length: N + 1 }, (_, q) => ring[(start + q) % N]), len = (perimeter(loop) * s) / N, k = io((i - 4 - (j / rows) * 2) / 17);
    let was = 0;
    const turns = pts.slice(1).map((p, q) => { let t = Math.atan2(p[1] - pts[q][1], p[0] - pts[q][0]); while (t - was > Math.PI) t -= 2 * Math.PI; while (was - t > Math.PI) t += 2 * Math.PI; was = t; return t; });
    const home = turns[N / 2], flat = Math.round(home / Math.PI) * Math.PI, line: Loop = [[0, 0]];
    // Straight at first, then every bend of the outline closes at once.
    turns.forEach((t) => { const at = flat + (t - flat) * k, [x, y] = line[line.length - 1]; line.push([x + Math.cos(at) * len, y + Math.sin(at) * len]); });
    const [cx, cy] = centroid(line), [hx, hy] = centroid(pts), row = MID[1] + (j - (rows - 1) / 2) * Math.min(7, 34 / rows), spot: Pt = [MID[0] + mix(0, hx * s, k), mix(row, MID[1] + hy * s, k)];
    let full = line.map(([x, y]) => [x - cx + spot[0], y - cy + spot[1]] as Pt);
    if (full[0][0] > full[N][0] && k < 0.5) full = full.reverse();
    const seen = i < 5 ? 0.04 + 0.96 * io((i + 0.4) / 5) : 1, from = Math.floor((N / 2) * (1 - seen));
    if (k < 1 || fill < 1) inks.push({ loops: boil([full.slice(from, N + 1 - from)], i, 0.32 * (1 - k)), color, line: W * (1 - 0.9 * fill), open: k < 1 });
  });
  return inks;
}

/** When it touches the ground, and how high it goes after each. */
const HITS = [[9, 15], [21, 8], [31, 3], [37, 0]] as const, DROP = 44;
function bounceStory(b: Book, i: number): Ink[] {
  const { art: a } = b, s = sizeOf(a), foot = MID[1] + (a.h * s) / 2, inks: Ink[] = [];
  let n = -1;
  HITS.forEach(([at], j) => { if (i >= at) n = j; });
  const at = n < 0 ? -9 : HITS[n][0], peak = n < 0 ? DROP : HITS[n][1], span = n < 0 ? 18 : n < 3 ? HITS[n + 1][0] - at : 1, k = (i - at) / span, high = n === 3 ? 0 : 4 * peak * k * (1 - k), d = i - at, speed = d === 0 && n < 3 ? [-4 * DROP / 18, -5, -3.2][n] : n === 3 ? 0 : (4 * peak * (1 - 2 * k)) / span, calm = 1 - io((i - 38) / (DONE - 38));
  // Long in the air, flat on the ground, by the same area.
  const press = n < 0 ? 0 : [0.42, 0.34, 0.2, 0.12][n] * Math.exp(-d / 1.3) * Math.cos(d * 1.45), sy = 1 + ((d ? Math.min(0.36, Math.abs(speed) * 0.045) : 0) - press) * calm, turn = n === 0 ? 2 * Math.PI * io((k - 0.12) / 0.76) : 0;
  const width = a.w * s * mix(0.92, 0.2, c01(high / 40)) * calm;
  if (width > 1) inks.push(stroke([[MID[0] - width / 2, foot + 2.1], [MID[0] + width / 2, foot + 2.1]], 1.5, shade(b.paper)));
  let logo = placed(a, { y: -high, sy, sx: 1 / sy, turn: turn % (2 * Math.PI) });
  if (Math.abs(speed) > 3.4) {
    // The smear: the end it comes from is dragged out into fingers.
    const top = foot - high - a.h * s * sy, tall = a.h * s * sy, up = speed < 0 ? 1 : -1;
    logo = logo.map((l) => ({ ...l, loops: move(l.loops.map(finer), ([x, y]) => { const u = up > 0 ? 1 - (y - top) / tall : (y - top) / tall, f = 0.35 + 0.65 * dice(Math.floor((x + 100) / 2.4) + i); return [x, Math.min(foot, y - up * Math.abs(speed) * 1.7 * f * c01(u) ** 3)]; }) }));
    for (let j = 0; j < 4; j++) { const x = MID[0] + (dice(i + j * 7) - 0.5) * a.w * s * 1.5, y = top - up * (4 + dice(j + i) * 7) + (up > 0 ? 0 : tall); inks.push(stroke([[x, y], [x, y - up * (4 + 7 * dice(j * 3 + i))]], 0.8, a.layers[j % a.layers.length].color)); }
  }
  if (n >= 0 && n < 3 && d < 4) for (const side of [-1, 1]) for (let j = 0; j < 3; j++) {
    const g = [0, 0.5, 0.8, 1][d], far = (a.w * s) / 2 / sy + 2 + g * 9, ang = -0.12 - j * 0.42, l = (4.5 - n) * (1 - g * 0.8), x = MID[0] + side * (far + j * -1.6), y = foot + 0.6;
    if (l > 0.6) inks.push(stroke([[x, y + Math.sin(ang) * g * 7], [x + side * Math.cos(ang) * l, y + Math.sin(ang) * (g * 7 + l)]], 1.1, a.layers[j % a.layers.length].color));
  }
  return [...inks, ...fills(logo)];
}
/** The same outline with a point at least every 0.6 mm, so that it can be pulled about. */
const finer = (l: Loop): Loop => l.flatMap((p, i) => { const q = l[(i + 1) % l.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.6) || 1; return Array.from({ length: n }, (_, k) => [mix(p[0], q[0], k / n), mix(p[1], q[1], k / n)] as Pt); });
/** A soft shadow's flat stand-in on this paper. */
export const shade = (paper: string) => rgbToHex(blend(hexToRgb(contrast(paper, "#FFFFFF") > 6 ? "#FFFFFF" : "#101322"), hexToRgb(paper), 0.2));

type Dot = { x: number; y: number; r: number; layer: number };
/** The dots split two by two along their longer side: `out[level]` has 2^level of them, each two made of the one at half their place. */
function family(a: Art): Dot[][] {
  const levels: Dot[][] = [], sum = (g: Dot[]): Dot => { const all = g.reduce((t, d) => t + d.r * d.r, 0) || 1; return { x: g.reduce((t, d) => t + d.x * d.r * d.r, 0) / all, y: g.reduce((t, d) => t + d.y * d.r * d.r, 0) / all, r: Math.sqrt(all) * 0.62, layer: [...g].sort((p, q) => q.r - p.r)[0].layer }; };
  let groups: Dot[][] = [a.dots];
  while (groups[0]?.length) {
    levels.push(groups.map((g) => (g.length > 1 ? sum(g) : g[0])));
    if (groups[0].length === 1) break;
    groups = groups.flatMap((g) => { const wide = Math.max(...g.map((d) => d.x)) - Math.min(...g.map((d) => d.x)) >= Math.max(...g.map((d) => d.y)) - Math.min(...g.map((d) => d.y)), sorted = [...g].sort((p, q) => (wide ? p.x - q.x : p.y - q.y)); return [sorted.slice(0, g.length / 2), sorted.slice(g.length / 2)]; });
  }
  return levels;
}
const EVERY = 4, FIRST = 3;
function multiplyStory(b: Book, i: number): Ink[] {
  const { art: a } = b, s = sizeOf(a), full = 36;
  if (i >= full) return fills(placed(a, i - full + 8 < 15 ? { ...hop(i - full + 8) } : {}));
  const tree = family(a), last = tree.length - 1, home = placed(a);
  const where = (d: Dot, at: number): Pt => { const t = -Math.PI * 0.9 * (1 - io((at + 1) / (FIRST + EVERY * last + 1))), c = Math.cos(t), n = Math.sin(t); return [MID[0] + (d.x * c - d.y * n) * s, MID[1] + (d.x * n + d.y * c) * s]; };
  const grow = io((i - (FIRST + EVERY * last - 1)) / (full - FIRST - EVERY * last));
  if (grow > 0) return home.flatMap((l, layer) => a.dots.filter((d) => d.layer === layer).map((d) => stroke([where(d, 99), where(d, 99)], (d.r + grow * grow * 1.1) * 2 * s, l.color, l.loops)));
  const level = Math.min(last, Math.max(0, Math.floor((i - FIRST) / EVERY) + 1)), k = i < FIRST ? 1 : Math.min(1, out((i - FIRST - (level - 1) * EVERY + 1) / 3.4)), lvl = i < FIRST ? 0 : level;
  return tree[lvl].map((d, j) => {
    const mum = tree[Math.max(0, lvl - 1)][lvl ? j >> 1 : 0], p = where(mum, i), q = where(d, i), k2 = k, at: Pt = [mix(p[0], q[0], k2), mix(p[1], q[1], k2)], back = c01(k2 - 0.42 * (1 - k2) * 2.4), tail: Pt = [mix(p[0], q[0], back * 0.9 + 0.1 * k2), mix(p[1], q[1], back * 0.9 + 0.1 * k2)];
    const pop = i < FIRST ? [0.55, 1.18, 0.95][i] : 1 + 0.14 * Math.sin(k * Math.PI);
    return stroke([k < 1 ? tail : at, at], Math.max(1, mix(mum.r * 0.8, d.r, k) * 2 * s * pop), a.layers[d.layer].color);
  });
}

/** What is drawn on page `i` (0 to 47): a function of its number alone. The last ones are the logo itself. */
export function pageInks(b: Book, i: number): Ink[] {
  if (i >= DONE) return fills(placed(b.art));
  return b.story === "line" ? lineStory(b, i) : b.story === "bounce" ? bounceStory(b, i) : multiplyStory(b, i);
}
/** The finished logo as it stands on the cover and the back. */
export function coverInks(b: Book, back: boolean): Ink[] {
  const k = back ? 0.3 : 1;
  return placed(b.art).map((l, j) => ({ loops: move(l.loops, ([x, y]) => [MID[0] + (x - MID[0]) * k, MID[1] + (y - MID[1]) * k]), color: b.coverLogo[j] ?? l.color }));
}

// ---- how a page bends ------------------------------------------------------------------------------------------

export const CARD = 0.9, SHEET = 0.24;
export const THICK = PAGES * SHEET + 2 * CARD;
/** The wire loop of the clip; its heights start from the top of the book. */
export const LOOP = [[-7, 8.5, 0.9], [-13, 8, 4.6], [-22, 5.4, 8.4], [-32, 4.2, 8.6], [-37.5, 2.6, 8], [-37.5, -2.6, 8], [-32, -4.2, 8.6], [-22, -5.4, 8.4], [-13, -8, 4.6], [-7, -8.5, 0.9]] as const;
/** How long one page is in the air, in seconds. */
export const FLIGHT = 0.32;
/** The free part of a page, and the angle it comes to rest at on the other side, over the clip. */
export const FREE = PAGE.w - PAGE.bind, REST = Math.PI - 0.4;
/** The height of leaf `i` in the closed book (0: the cover, on top). */
export const heightOf = (i: number) => (i === 0 ? THICK - CARD / 2 : i === LEAVES - 1 ? CARD / 2 : THICK - CARD - (i - 0.5) * SHEET);

/**
 * The side view of one leaf from the hinge to its free edge: x, z and the angle at `n` + 1 even steps, written into
 * `to`. `turn`: 0 lying on the right, 1 lying on the left. `curl`: how far the thumb has its edge bent up.
 */
export function bend(i: number, turn: number, curl: number, n: number, to: Float32Array): Float32Array {
  // On the other side a leaf goes round all the leaves turned before it.
  const round = Math.max(5, (THICK - heightOf(i) + 1) * REST), step = FREE / n, p = turn * 1.62;
  let x = 0, z = heightOf(i), was = 0;
  for (let k = 0; k <= n; k++) {
    const u = k / n, s = u * FREE, lead = io(p - 0.62 * u), at = REST * lead * Math.min(1, s / round) + curl * (1 - turn) ** 2 * u * u;
    if (k) { const m = (at + was) / 2; x += Math.cos(m) * step; z += Math.sin(m) * step; }
    was = at;
    to[k * 3] = x; to[k * 3 + 1] = z; to[k * 3 + 2] = at;
  }
  return to;
}
/** How far the thumb has bent leaf `i` up while the book is open at `pos`: the next ones most. */
export const curlAt = (i: number, pos: number, most: number) => (i === LEAVES - 1 ? 0 : most * Math.exp(-Math.max(0, i - pos) / 7));
/** The leaves after `t` seconds of an even flick, `rate` pages a second, starting at leaf `from`. `air`: how long each is on its way. The back never turns. */
export function flick(t: number, rate: number, from = 0, air = FLIGHT, to: Float32Array = new Float32Array(LEAVES)): { turn: Float32Array; pos: number } {
  for (let i = 0; i < LEAVES; i++) to[i] = i < from ? 1 : i >= PAGES ? 0 : c01((t - (i - from) / rate) / air);
  return { turn: to, pos: Math.min(PAGES, Math.max(from, from + t * rate)) };
}

// ---- print ------------------------------------------------------------------------------------------------------

export const PAPERS = { letter: { name: "US Letter", w: 215.9, h: 279.4 }, a4: { name: "A4", ...A4 } } as const;
export type PaperId = keyof typeof PAPERS;
export const GRID = { cols: 2, rows: 5 } as const;
const PER = GRID.cols * GRID.rows;
export const SHEETS = Math.ceil(LEAVES / PER);
/** Where every leaf is printed: its sheet and its top left corner. In reading order, cover first; a little high, so the steps below stay off the edge printers leave blank. */
export function layout(paper: PaperId): { leaf: number; sheet: number; x: number; y: number }[] {
  const { w, h } = PAPERS[paper], x0 = (w - GRID.cols * PAGE.w) / 2, y0 = (h - GRID.rows * PAGE.h) / 2 - 2;
  return Array.from({ length: LEAVES }, (_, leaf) => ({ leaf, sheet: Math.floor(leaf / PER), x: x0 + (leaf % GRID.cols) * PAGE.w, y: y0 + Math.floor((leaf % PER) / GRID.cols) * PAGE.h }));
}
const n2 = (v: number) => String(Math.round(v * 100) / 100), rgb = (hex: string) => hexToRgb(hex).map((v) => String(Math.round((v / 255) * 1000) / 1000)).join(" ");
const dark = "0.1 0.11 0.14", soft = "0.36 0.38 0.42";
function pdfInk(k: Ink, x: number, y: number): string {
  const path = (loops: Loop[], open = false) => loops.map((l) => `${l.map(([u, v], j) => `${n2(x + u)} ${n2(y + v)} ${j ? "l" : "m"}`).join(" ")}${open ? "" : " h"}`).join("\n");
  const body = k.line ? `${rgb(k.color)} RG ${n2(k.line)} w ${path(k.loops, k.open)} S` : `${rgb(k.color)} rg ${path(k.loops)} f*`;
  return k.clip ? `q ${path(k.clip)} W* n ${body} Q` : body;
}
export const STEPS = ["Print at 100 percent, on heavy paper.", "Cut along the dashed lines.", "Stack them: cover, 1 to 48, back.", "Clip the left edge and flick the right."];
export function printPdf(b: Book, paper: PaperId): Uint8Array {
  const { w, h } = PAPERS[paper], cells = layout(paper), name = ascii(b.name).trim().slice(0, 30) || "Logo", light = (g: string) => (contrast(g, "#FFFFFF") > 3 ? "1 1 1" : soft);
  return pdfFile(Array.from({ length: SHEETS }, (_, sheet) => {
    const o: string[] = ["1 J 1 j"], on = cells.filter((c) => c.sheet === sheet), x0 = on[0].x, y0 = on[0].y, x1 = x0 + GRID.cols * PAGE.w, y1 = y0 + GRID.rows * PAGE.h;
    for (const { leaf, x, y } of on) {
      const card = leaf === 0 || leaf === LEAVES - 1, ground = card ? b.cover : b.paper;
      o.push(`q ${n2(x)} ${n2(y)} ${PAGE.w} ${PAGE.h} re W n ${rgb(ground)} rg ${n2(x)} ${n2(y)} ${PAGE.w} ${PAGE.h} re f`);
      for (const k of card ? coverInks(b, leaf > 0) : pageInks(b, leaf - 1)) o.push(pdfInk(k, x, y));
      o.push("Q", pdfText(x + 4, y + PAGE.h - 4, 4, leaf === 0 ? "Cover" : leaf === LEAVES - 1 ? "Back" : String(leaf), light(ground), true));
    }
    o.push("0 J 0.55 0.57 0.6 RG 0.2 w [2 1.4] 0 d");
    for (let c = 0; c <= GRID.cols; c++) o.push(`${n2(x0 + c * PAGE.w)} ${n2(y0 - 4)} m ${n2(x0 + c * PAGE.w)} ${n2(y1 + 4)} l S`);
    for (let r = 0; r <= GRID.rows; r++) o.push(`${n2(x0 - 4)} ${n2(y0 + r * PAGE.h)} m ${n2(x1 + 4)} ${n2(y0 + r * PAGE.h)} l S`);
    o.push("[] 0 d", pdfText(x0, y0 - 5, 4, `${name} flipbook`, dark, true), pdfText(x1 - 26, y0 - 5, 4, `Sheet ${sheet + 1} of ${SHEETS}`, dark));
    STEPS.forEach((t, j) => o.push(pdfText(x0 + (j % 2) * PAGE.w, y1 + 6.8 + (j >> 1) * 4, 3.3, `${j + 1}. ${t}`, dark)));
    return { w, h, body: o.join("\n") };
  }));
}

// ---- the share link ---------------------------------------------------------------------------------------------

export type Setup = { story: StoryId; paper: "white" | "brand" };
export const SETUP: Setup = { story: "bounce", paper: "white" };
export function flipbookLink(origin: string, s: Setup, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams({ story: s.story, paper: s.paper, ...("id" in kit ? { kit: kit.id } : {}) });
  return `${origin}/flipbook?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readFlipbookLink(search: string, hash: string): Setup & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), packed = hash.replace(/^#/, "");
  return { story: STORIES.find((s) => s.id === q.get("story"))?.id ?? SETUP.story, paper: q.get("paper") === "brand" ? "brand" : "white", kit: q.get("kit"), packed: packed.length > 1 ? packed : null };
}

// ---- the saved clip ---------------------------------------------------------------------------------------------

/** Closed for a moment, one flick, and a rest on the last page. */
export const CLIP = { wait: 0.5, rate: 16, hold: 1.4 } as const;
export const CLIP_SECONDS = CLIP.wait + LEAVES / CLIP.rate + CLIP.hold;
/** What the desk under the book is painted: a brand color that neither the paper nor the cover has, else a light or dark one. */
export function deskOf(b: Book, colors: string[]): string {
  const apart = (c: string) => [b.paper, b.cover].every((o) => { const p = hexToRgb(c), q = hexToRgb(o); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 90; });
  return [...colors.filter((c) => contrast(c, "#000000") > 3), "#C9D3E6", "#FFC93C", "#30384A"].find(apart) ?? "#C9D3E6";
}
