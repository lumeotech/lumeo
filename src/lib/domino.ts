/**
 * /domino: one unbroken chain of dominoes winds round a field from the outside in. Standing, it is one plain color. Every
 * domino of the straight middle carries a color on its back, taken from the spot of the logo it comes to lie on, so the
 * fallen middle is the logo. Those backs are edge-on from the front. The turns, whose backs are not, are plain.
 * The run is worked out as a chain of tipping rods: each domino turns on its front edge, waits until the one before it
 * touches it, takes that one's push, and is leaned on by it from then on. Pure, no browser.
 *
 * Millimeters and seconds; x to the right, y away from the viewer, z up. Angles of dominoes are from upright.
 */

import { colorName, contrast, hexToRgb } from "./color.ts";
import { labelAt, type Mark } from "./logo-mark.ts";
import { ascii, pdfFile, pdfText } from "./pdf.ts";

export type P2 = [number, number];
/** A standard domino. */
export const PIECE = { tall: 48, wide: 24, thick: 7.5 } as const;
/** From one domino to the next, and from one row to the next, middle to middle. */
export const PITCH = 24, LANE = 26;
/** The tightest turn's radius, and the length over which rows open up to make room for it. */
const TIGHT = 40, SPLAY = 140;
export const SIZES = { small: { name: "1,000", count: 1000 }, medium: { name: "3,000", count: 3000 }, large: { name: "8,000", count: 8000 } } as const;
export type SizeId = keyof typeof SIZES;
export const STANDS = { white: { name: "White", hex: "#F7F5F0" }, yellow: { name: "Yellow", hex: "#FFC414" }, red: { name: "Red", hex: "#EE3B2B" }, blue: { name: "Blue", hex: "#2457F5" }, black: { name: "Black", hex: "#17191F" } } as const;
export type StandId = keyof typeof STANDS;
export type Setup = { size: SizeId; stand: StandId };
export const SETUP: Setup = { size: "medium", stand: "white" };

// ---- the chain

/** A stretch of the chain, in building order: a straight row or the turn after it. `first` and `count` are dominoes. */
export type Part = { row: number; turn: boolean; first: number; count: number; radius: number };
export type Field = {
  n: number;
  /** Where each domino stands and which way it falls (radians, 0 is to the right). */
  x: Float32Array; y: Float32Array; dir: Float32Array;
  rows: number;
  parts: Part[];
  /** Left, bottom, right and top of the fallen field. */
  box: [number, number, number, number];
  /** Half the width of the picture: the part where all rows run straight. Its depth is `deep`. */
  half: number; deep: number;
  /** Length of the chain. */
  length: number;
};
const smooth = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };

/** The path of `rows` rows for a straight middle of length `len`, as points about 2 mm apart, with where each part begins. */
function pathOf(rows: number, len: number) {
  const x: number[] = [], y: number[] = [], starts: { at: number; row: number; turn: boolean; radius: number }[] = [], mid = (rows - 1) / 2, yOf = (r: number) => (r - mid) * LANE, reach = len / 2 + SPLAY;
  const center = { right: 0, left: LANE / 2 }, room = (side: "right" | "left") => { let least = Infinity; for (let r = 0; r < rows; r++) { const d = Math.abs(yOf(r) - center[side]); if (d > 1) least = Math.min(least, d); } return Math.max(0, TIGHT - least); }, open = { right: room("right"), left: room("left") };
  const at = (r: number, px: number) => { const side = px > 0 ? "right" : "left", d = yOf(r) - center[side]; return yOf(r) + (Math.abs(d) > 1 ? Math.sign(d) * open[side] * smooth((Math.abs(px) - len / 2) / SPLAY) : 0); };
  for (let k = 0; k < rows; k++) {
    const right = k % 2 === 0, s = right ? 1 : -1, r = right ? k / 2 : rows - 1 - (k - 1) / 2, side = right ? "right" : "left";
    // The first row starts a little early, as a run-up; the last one ends inside the innermost turn.
    const from = k ? -s * reach : -reach - 130, to = k < rows - 1 ? s * reach : s * (reach - 30), steps = Math.round(Math.abs(to - from) / 2);
    starts.push({ at: x.length, row: k + 1, turn: false, radius: 0 });
    for (let i = 0; i < steps; i++) { const px = from + ((to - from) * i) / steps; x.push(px); y.push(at(r, px)); }
    if (k === rows - 1) { x.push(to); y.push(at(r, to)); break; }
    const R = Math.abs(yOf(r) - center[side]) + open[side], arc = Math.round((Math.PI * R) / 2);
    starts.push({ at: x.length, row: k + 1, turn: true, radius: R });
    for (let i = 0; i < arc; i++) { const a = (Math.PI * i) / arc; x.push(s * (reach + Math.sin(a) * R)); y.push(center[side] - s * Math.cos(a) * R); }
  }
  const run = new Float64Array(x.length);
  for (let i = 1; i < x.length; i++) run[i] = run[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
  return { x, y, run, starts };
}

/** A field of exactly `count` dominoes whose straight middle is about `aspect` times as wide as it is deep. */
export function fieldOf(count: number, aspect: number): Field {
  const want = (count - 1) * PITCH + PITCH / 2;
  let best = { rows: 0, len: 0, off: Infinity };
  // The right number of rows is a little over what the area says; past the best one it only gets worse.
  for (let rows = Math.max(4, Math.floor(Math.sqrt((count * PITCH) / LANE / (aspect + 1.1)) * 0.8)); ; rows++) {
    // The path grows by one length per row: two samples give the length that fits the count.
    const a = pathOf(rows, 200).run.at(-1)!, b = pathOf(rows, 400).run.at(-1)!, len = 200 + ((want - a) / (b - a)) * 200;
    if (len < 60 && best.rows) break;
    const off = Math.abs(Math.log(len / (rows * LANE) / aspect));
    if (off >= best.off) break;
    best = { rows, len, off };
  }
  const { x: px, y: py, run, starts } = pathOf(best.rows, best.len), n = Math.min(count, Math.floor(run[run.length - 1] / PITCH) + 1);
  const f: Field = { n, x: new Float32Array(n), y: new Float32Array(n), dir: new Float32Array(n), rows: best.rows, parts: [], box: [Infinity, Infinity, -Infinity, -Infinity], half: best.len / 2 - 8, deep: best.rows * LANE, length: (n - 1) * PITCH };
  for (let i = 0, j = 0; i < n; i++) {
    while (j < run.length - 2 && run[j + 1] < i * PITCH) j++;
    const k = (i * PITCH - run[j]) / (run[j + 1] - run[j]), a = Math.max(0, j - 1), b = Math.min(run.length - 1, j + 2);
    f.x[i] = px[j] + (px[j + 1] - px[j]) * k; f.y[i] = py[j] + (py[j + 1] - py[j]) * k; f.dir[i] = Math.atan2(py[b] - py[a], px[b] - px[a]);
  }
  const firsts = starts.map((s) => Math.ceil(run[s.at] / PITCH - 1e-9));
  f.parts = starts.map((s, i) => ({ row: s.row, turn: s.turn, radius: s.radius, first: firsts[i], count: (firsts[i + 1] ?? n) - firsts[i] }));
  for (let i = 0; i < n; i++) for (const [a, b] of tileOf(f, i)) f.box = [Math.min(f.box[0], a), Math.min(f.box[1], b), Math.max(f.box[2], a), Math.max(f.box[3], b)];
  return f;
}

// ---- how they fall

const { tall: H, thick: D, wide: W } = PIECE, G = 9810;
/** Upright angle of a domino resting on the next one, which is at `next`, `gap` of floor between them. */
export const leanOn = (next: number, gap: number) => Math.min(Math.PI / 2, next + Math.asin(Math.min(1, Math.max(-1, ((gap + D) * Math.cos(next) - D) / H))));
/** How fast it turns for every radian the next one turns. */
const follow = (next: number, own: number, gap: number) => 1 - ((gap + D) * Math.sin(next)) / (H * Math.cos(own - next));
/** Where the pushes of that many dominoes back still reach: each one adds about half of the one ahead of it. */
const BEHIND = 18, STEPS = 12, INERTIA = (H * H + D * D) / 3, PUSH = 4;

export type Run = {
  /** When each domino is touched and starts to fall; one more entry for the moment the last one is flat. */
  start: Float64Array;
  /** Each domino's times at even steps of its own fall, from the touch until it touches the next. */
  clock: Float64Array;
  /** The free floor in front of each domino, and the angle at which it touches the next. */
  gap: Float32Array; touch: Float32Array;
  /** The angle it keeps once everything lies. */
  rest: Float32Array;
  seconds: number;
};

/** The floor between domino i's front edge and the next one's back, along the way i falls: shorter on the inside of a turn. */
function gapOf(f: Field, i: number): number {
  const c = Math.cos(f.dir[i]), s = Math.sin(f.dir[i]), C = Math.cos(f.dir[i + 1]), S = Math.sin(f.dir[i + 1]), dx = f.x[i + 1] - f.x[i], dy = f.y[i + 1] - f.y[i];
  return Math.min(...[-W / 2, W / 2].map((side) => {
    const x = dx - (D / 2) * C - (D / 2) * c + side * s, y = dy - (D / 2) * S - (D / 2) * s - side * c;
    return (x * C + y * S) / (c * C + s * S);
  }));
}

export function runOf(f: Field): Run {
  const { n } = f, start = new Float64Array(n + 1), clock = new Float64Array(n * (STEPS + 1)), gap = new Float32Array(n), touch = new Float32Array(n), rest = new Float32Array(n);
  for (let i = 0; i < n; i++) { gap[i] = i < n - 1 ? Math.max(1, gapOf(f, i)) : 0; touch[i] = i < n - 1 ? Math.asin(gap[i] / H) : Math.PI / 2; }
  rest[n - 1] = Math.PI / 2;
  for (let i = n - 2; i >= 0; i--) rest[i] = leanOn(rest[i + 1], gap[i]);
  // Everything that is moving, as one machine turned by the front domino: its height energy, and how much its parts weigh against a turn of the front one.
  const state = (i: number, angle: number) => {
    let a = angle, w = 1, height = 0, weigh = 0;
    for (let k = i; k >= 0 && k > i - BEHIND; k--) { height += (H / 2) * Math.cos(a) + (D / 2) * Math.sin(a); weigh += w * w; if (k) { const b = leanOn(a, gap[k - 1]); w *= follow(a, b, gap[k - 1]); a = b; } }
    return { height: height * G, weigh };
  };
  let speed = PUSH;
  for (let i = 0; i < n; i++) {
    const at = state(i, 0), energy = at.height + 0.5 * INERTIA * at.weigh * speed * speed;
    let before = speed, weigh = at.weigh, t = start[i];
    clock[i * (STEPS + 1)] = t;
    for (let s = 1; s <= STEPS; s++) {
      const now = state(i, (touch[i] * s) / STEPS), v = Math.sqrt(Math.max(0.04, (2 * (energy - now.height)) / (INERTIA * now.weigh)));
      t += (touch[i] / STEPS) * (2 / (before + v));
      clock[i * (STEPS + 1) + s] = t; before = v; weigh = now.weigh;
    }
    start[i + 1] = t;
    // The knock: the next domino joins and nothing bounces, so the push is shared out over one more domino.
    if (i < n - 1) { const share = follow(0, touch[i], gap[i]); speed = (before * share * weigh) / (1 + share * share * weigh); }
  }
  return { start, clock, gap, touch, rest, seconds: start[n] };
}

/** The domino at the front of the wave: the last one that has been touched. */
export function frontAt(r: Run, t: number): number {
  let a = 0, b = r.gap.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (r.start[m] <= t) a = m; else b = m - 1; }
  return a;
}

/** Every domino's angle at a moment, straight from the tables. Before the push (`t` under 0) they all stand. */
export function anglesAt(r: Run, t: number, out: Float32Array): Float32Array {
  if (t <= 0) return out.fill(0);
  if (t >= r.seconds) { out.set(r.rest); return out; }
  const i = frontAt(r, t), base = i * (STEPS + 1);
  let s = 0;
  while (s < STEPS - 1 && r.clock[base + s + 1] < t) s++;
  const a = r.clock[base + s], b = r.clock[base + s + 1];
  out.fill(0, i + 1);
  out[i] = (r.touch[i] * (s + Math.min(1, Math.max(0, (t - a) / (b - a))))) / STEPS;
  for (let k = i - 1; k >= 0; k--) out[k] = i - k <= BEHIND * 2 ? leanOn(out[k + 1], r.gap[k]) : r.rest[k];
  return out;
}

// ---- the picture

/** How far ahead of its place the part of a fallen domino that stays in sight begins and ends: the ones behind it cover the rest. */
const FLAT = Math.acos(D / PITCH), ALONG = (up: number) => D / 2 - D * Math.cos(FLAT) + up * Math.sin(FLAT), SEEN: P2 = [ALONG(H) - PITCH, ALONG(H)];
/** The part of domino i that shows from above once it lies. */
export function tileOf(f: Field, i: number): P2[] {
  const c = Math.cos(f.dir[i]), s = Math.sin(f.dir[i]);
  return ([[0, -1], [1, -1], [1, 1], [0, 1]] as const).map(([a, b]) => [f.x[i] + SEEN[a] * c - (b * W * s) / 2, f.y[i] + SEEN[a] * s + (b * W * c) / 2]);
}
const landOf = (f: Field, i: number): P2 => { const m = (SEEN[0] + SEEN[1]) / 2; return [f.x[i] + m * Math.cos(f.dir[i]), f.y[i] + m * Math.sin(f.dir[i])]; };

const PLAIN = ["#F4F1EA", "#15171D"];
const vivid = (c: string) => { const rgb = hexToRgb(c); return Math.max(...rgb) - Math.min(...rgb); };
/** The dominoes around the logo: light or dark, whichever the logo stands out on, and not the standing color again if the other one works too. */
export function groundFor(colors: string[], stand: string): string {
  const clear = PLAIN.map((p) => Math.min(...colors.map((c) => contrast(p, c)))), i = clear[1] > clear[0] ? 1 : 0;
  return contrast(PLAIN[i], stand) < 1.3 && clear[1 - i] >= 2.4 ? PLAIN[1 - i] : PLAIN[i];
}
/** The floor under it all: a strong color, the brand's own when it can be told from the dominoes on it. */
export function floorFor(colors: string[], stand: string, ground: string): string {
  const own = [...colors].sort((a, b) => vivid(b) - vivid(a)).filter((c) => vivid(c) > 90);
  return [...own, "#F0442E", "#1F5BFF", "#FFC21A"].find((c) => contrast(c, stand) >= 1.6 && contrast(c, ground) >= 1.6) ?? "#1F5BFF";
}

/** What to ask for in a shop: the plain dominoes' slightly warm white and black have shop names of their own. */
export const toneName = (hex: string) => { const rgb = hexToRgb(hex); return Math.min(...rgb) > 225 ? "white" : Math.max(...rgb) < 45 ? "black" : colorName(hex); };

export type Picture = {
  /** The faces' colors: the plain ones that stay in the standing color, the ground when it is another color, then the logo's. */
  colors: string[];
  /** Each domino's number in `colors`, and how many each color needs. */
  face: Uint8Array; counts: number[];
  /** The logo's longer side, and the ground's number in `colors`. */
  long: number; ground: number;
  /** Thin lines were drawn bolder, and lines so thin that they still break up. */
  bolder: boolean; coarse: boolean;
};
/** How the field should be shaped for a logo. */
export const aspectFor = (m: Mark) => Math.min(2.6, Math.max(0.95, (0.96 * m.w) / m.h));
/** The logo's longer side, with a border of ground around it. */
export const longFor = (f: Field, m: Mark) => Math.min((f.half * 2 * 0.89) / m.w, (f.deep * 0.86) / m.h);
export function paintField(f: Field, m: Mark, stand: string): Picture {
  const long = longFor(f, m), under = groundFor(m.colors, stand), ground = contrast(under, stand) < 1.3 ? 0 : 1, colors = [stand, ...(ground ? [under] : []), ...m.colors], face = new Uint8Array(f.n), counts = colors.map(() => 0), line = m.stroke * long, grow = Math.max(0, (LANE * 1.4 - line) / 2 / long);
  for (let i = 0; i < f.n; i++) { const [x, y] = landOf(f, i); if (Math.abs(x) <= f.half) face[i] = labelAt(m, x / long, -y / long, grow) + 1 + ground; counts[face[i]]++; }
  return { colors, face, counts, long, ground, bolder: grow > 0.004, coarse: line < LANE };
}

// ---- where to look from

export type View = { eye: [number, number, number]; at: [number, number, number]; fov: number };
export type Look = "front" | "follow" | "top";
const mix = (a: number, b: number, k: number) => a + (b - a) * k, rad = Math.PI / 180;
/** The whole field from the viewer's side, `el` degrees up. The narrow lens keeps the painted backs edge-on, so nothing shows. From above, a picture too narrow for the field cuts into its plain round ends, never into the middle. */
export function wholeView(f: Field, el: number, fov: number, aspect: number, room = 1.09): View {
  const [x0, y0, x1, y1] = f.box, e = el * rad, tan = Math.tan((fov * rad) / 2), all = (x1 - x0) * room, d = (y1 - y0) * room, w = aspect > 1.6 ? all : mix(all, Math.min(all, Math.max(f.half * 2.5, d * aspect)), smooth((el - 40) / 45)), high = d * Math.sin(e) + H * Math.cos(e), far = Math.max(w / 2 / (tan * aspect), high / 2 / tan) + (d / 2) * Math.cos(e);
  // A narrow picture has the page's buttons along its foot.
  const at: View["at"] = [(x0 + x1) / 2, (y0 + y1) / 2 - (aspect > 1.6 ? 0 : d * 0.05), 0];
  return { at, eye: [at[0], at[1] - far * Math.cos(e), far * Math.sin(e)], fov };
}
export const topView = (f: Field, aspect: number) => wholeView(f, 89.6, 20, aspect);
/** From the front and rising while the color spreads. `k` is how much of the run is over. */
export const frontView = (f: Field, k: number, aspect: number) => { const s = smooth(k); return wholeView(f, mix(27, 89.6, s), mix(8, 20, s), aspect); };
/** Running beside the front of the wave, outside it, and up to an overview near the end, where the laps get short. */
export function followView(f: Field, r: Run, t: number, aspect: number): View {
  const at: View["at"] = [0, 0, 16], span = 0.55, N = 24;
  let ox = 0, oy = 0;
  for (let j = 0; j < N; j++) {
    const i = frontAt(r, Math.max(0, t + span * (j / (N - 1) - 0.42)));
    at[0] += f.x[i] / N; at[1] += f.y[i] / N;
    // Outside is to the right of the way it runs. A little behind, so the standing ones are ahead.
    ox += (Math.sin(f.dir[i]) - 0.55 * Math.cos(f.dir[i])) / N; oy += (-Math.cos(f.dir[i]) - 0.55 * Math.sin(f.dir[i])) / N;
  }
  const up = smooth((frontAt(r, t) / f.n - 0.62) / 0.38), wide = Math.max(1, 1.35 / aspect), whole = wholeView(f, 62, 26, aspect), near: View["eye"] = [at[0] + ox * 250 * wide, at[1] + oy * 250 * wide, 150 * wide];
  return { eye: near.map((v, i) => mix(v, whole.eye[i], up)) as View["eye"], at: at.map((v, i) => mix(v, whole.at[i], up)) as View["at"], fov: mix(34, 26, up) };
}
/** Where a point shows in a picture of that shape: 0 to 1 from the left and from the top. */
export function project(v: View, aspect: number, p: [number, number, number]): P2 {
  const f = v.at.map((a, i) => a - v.eye[i]), l = Math.hypot(...f), F = f.map((a) => a / l), flat = Math.hypot(F[0], F[1]), R = [F[1] / flat, -F[0] / flat, 0], U = [R[1] * F[2], -R[0] * F[2], R[0] * F[1] - R[1] * F[0]], q = p.map((a, i) => a - v.eye[i]), dot = (a: number[]) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2], z = dot(F) * Math.tan((v.fov * rad) / 2);
  return [0.5 + dot(R) / z / aspect / 2, 0.5 - dot(U) / z / 2];
}

/** The saved video: a still start, the whole run at one speed, a rest on the logo. */
export const CLIP = { wait: 0.9, run: 8.4, hold: 2.7 } as const;
export const CLIP_SECONDS = CLIP.wait + CLIP.run + CLIP.hold;
/** How many times faster than life the run has to be to take `seconds`; never slower than life. */
export const speedFor = (r: Run, seconds: number) => Math.max(1, r.seconds / seconds);

// ---- the building plan

const n2 = (v: number) => String(Math.round(v * 100) / 100), rgb = (hex: string) => hexToRgb(hex).map((v) => n2(v / 255)).join(" ");
const DARK = "0.08 0.09 0.11", SOFT = "0.35 0.37 0.41";
export const LETTERS = "ABCDEFGH";
export const feet = (mm: number) => { const inches = Math.round(mm / 25.4), ft = Math.floor(inches / 12); return `${ft} ft${inches % 12 ? ` ${inches % 12} in` : ""}`; };
export const meters = (mm: number) => `${(mm / 1000).toFixed(mm < 10000 ? 2 : 1)} m`;
export const CELLS = 60;
/** The plan's lines, in building order: a row or a turn, cut into lines of at most `CELLS` dominoes. */
export const linesOf = (f: Field) => f.parts.flatMap((p) => Array.from({ length: Math.ceil(p.count / CELLS) }, (_, i) => ({ part: p, first: p.first + i * CELLS, count: Math.min(CELLS, p.count - i * CELLS), more: i > 0 })));

export function planPdf(f: Field, p: Picture, title: string, stand: string): Uint8Array {
  const w = 297, h = 210, m = 12, name = ascii(title).trim().slice(0, 28) || "Logo", [x0, y0, x1, y1] = f.box, pages: string[] = [], lines = linesOf(f), top = 27, step = 5.1, per = Math.floor((h - top - 14) / step), total = 1 + Math.ceil(lines.length / per);
  const label = p.colors.map((c) => (contrast(c, "#FFFFFF") > contrast(c, "#14161B") ? "1 1 1" : DARK));
  // The first page: what it becomes, what to buy, how to stand them.
  const k = Math.min(170 / (x1 - x0), 118 / (y1 - y0)), X = (v: number) => m + (v - x0) * k, Y = (v: number) => 46 + (y1 - v) * k, out: string[] = [];
  out.push(pdfText(m, 21, 10, `${name} in ${f.n.toLocaleString("en-US")} dominoes`, DARK, true), pdfText(m, 30, 4.6, "Building plan for standard dominoes, 48 x 24 x 7.5 mm. The picture is the floor after the run, seen from above.", SOFT));
  out.push("0.1 w");
  p.colors.forEach((c, l) => {
    out.push(`${rgb(c)} rg ${contrast(c, "#FFFFFF") < 1.3 ? "0.8" : rgb(c).replace(/ /g, " ")} ${contrast(c, "#FFFFFF") < 1.3 ? "G" : "RG"}`);
    for (let i = 0; i < f.n; i++) if (p.face[i] === l) out.push(`${tileOf(f, i).map(([a, b], j) => `${n2(X(a))} ${n2(Y(b))} ${j ? "l" : "m"}`).join(" ")} b`);
  });
  const [ax, ay] = [X(f.x[0]), Y(f.y[0])];
  out.push(`${DARK} rg ${n2(ax - 1.5)} ${n2(ay)} m ${n2(ax - 6)} ${n2(ay - 2.4)} l ${n2(ax - 6)} ${n2(ay + 2.4)} l h f`, pdfText(m, Y(y0) + 7, 4, "Arrow: domino 1. Stand here to see the logo the right way up.", DARK));
  const sx = 196;
  out.push(pdfText(sx, 50, 5, "Dominoes per color", DARK, true));
  p.colors.forEach((c, l) => {
    const y = 59 + l * 9;
    out.push(`${rgb(c)} rg 0.6 G 0.2 w ${sx} ${n2(y - 5)} 7 7 re b`, pdfText(sx + 2.2, y + 0.1, 4.4, LETTERS[l], label[l], true), pdfText(sx + 11, y, 4.6, `${p.counts[l].toLocaleString("en-US")}  ${toneName(c)}, ${c.toUpperCase()}`, DARK));
  });
  let y = 59 + p.colors.length * 9 + 7;
  for (const [a, b] of [["Next domino, middle to middle", `${PITCH} mm (${n2(PITCH - D)} mm of free floor)`], ["Next row, middle to middle", `${LANE} mm`], ["Floor you need", `${feet(x1 - x0)} x ${feet(y1 - y0)} (${meters(x1 - x0)} x ${meters(y1 - y0)})`], ["Length of the chain", `${feet(f.length)} (${meters(f.length)}), ${f.rows} rows`]]) { out.push(pdfText(sx, y, 3.6, a, SOFT), pdfText(sx, y + 5.4, 4.6, b, DARK, true)); y += 12.5; }
  ["The color goes on the back: the wide side that", "faces the domino before it.", `The rest stays ${ascii(stand).toLowerCase()}, and so do all ${p.counts[0].toLocaleString("en-US")} of color A.`, "Leave out 5 dominoes in every row until the end,", "so an accident stays small."].forEach((t, i) => out.push(pdfText(sx, y + 2 + i * 5, 3.7, t, DARK)));
  out.push(pdfText(m, h - 18, 4, "Row 1 runs from left to right along the near side. Every row ends in a half circle that leads to the next row, one lane further in,", DARK), pdfText(m, h - 12.5, 4, `so the chain winds from the outside to the middle. Near its ends each row swings out a little, over ${SPLAY} mm, to make room for the turns.`, DARK));
  pages.push(out.join("\n"));
  // The grid: a line per row or turn, a cell per domino.
  const left = 48, cell = (w - m - left) / CELLS;
  for (let q = 0; q * per < lines.length; q++) {
    const o: string[] = [pdfText(m, 14, 5.4, `${name}: dominoes in building order`, DARK, true)];
    for (let i = 4; i < CELLS; i += 5) o.push(pdfText(left + (i + 0.5) * cell - 1.3, 23.6, 2.8, String(i + 1), SOFT));
    lines.slice(q * per, (q + 1) * per).forEach((l, j) => {
      const yy = top + j * step;
      if (!l.more) o.push(pdfText(m, yy + 3.3, 3.2, l.part.turn ? `Turn ${l.part.row}, ${n2(l.part.radius / 10)} cm` : `Row ${l.part.row}`, DARK, !l.part.turn));
      o.push(pdfText(left - 9.6, yy + 3.3, 2.7, String(l.first + 1), SOFT), "0.72 G 0.1 w");
      for (let c = 0; c < l.count; c++) { const at = p.face[l.first + c], cx = left + c * cell; o.push(`${rgb(p.colors[at])} rg ${n2(cx)} ${n2(yy)} ${n2(cell)} ${n2(step - 0.9)} re b`, pdfText(cx + cell / 2 - 0.95, yy + 3.05, 2.7, LETTERS[at], label[at])); }
    });
    o.push(pdfText(m, h - 7, 3.4, `Page ${q + 2} of ${total}. The small number is the line's first domino. After Turn: the half circle's radius, to the middle of the dominoes.`, SOFT));
    pages.push(o.join("\n"));
  }
  return pdfFile(pages.map((body) => ({ w, h, body })));
}

// ---- the share link

export function dominoLink(origin: string, s: Setup, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams({ size: s.size, stand: s.stand, ...("id" in kit ? { kit: kit.id } : {}) });
  return `${origin}/domino?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readDominoLink(search: string, hash: string): Setup & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), pick = <T extends string>(of: Record<T, unknown>, v: string | null, or: T) => (v && Object.hasOwn(of, v) ? (v as T) : or), packed = hash.replace(/^#/, "");
  return { size: pick(SIZES, q.get("size"), SETUP.size), stand: pick(STANDS, q.get("stand"), SETUP.stand), kit: q.get("kit"), packed: packed.length > 1 ? packed : null };
}
