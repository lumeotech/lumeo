import { outlineField } from "./cast.ts";
import { smoothDistanceAt, type Mark } from "./logo-mark.ts";
import { simplify, traceMask, type Loop, type Pt } from "./neon.ts";
import { A4, ascii, pdfFile, pdfText } from "./pdf.ts";
import { islandCount, makeStencil, round } from "./stencil.ts";

/**
 * /latte: a logo poured in milk. Two liquids that never mix: the milk is a share per cell while it is poured (what
 * leaves one cell enters the next, so none is lost), and a flow map while it is stirred (where the liquid at a point came
 * from), so the edge between them stays sharp however long it is dragged. The flow has no divergence: a pressure solve
 * sees to that. The logo holds the milk like a wall that lets coffee through. Pure, no browser, the same every time.
 * Lengths are in the cup: its middle is 0, 0 and its rim is 1 away.
 */
export type Shape = {
  n: number;
  /** Distance to the logo's outline, below zero inside, n × n over the square from -1 to 1. */
  field: Float32Array;
  /** The part of the cup's surface it covers, 0 to 1. */
  cover: number;
  /** How much of the logo was too fine for milk and is gone, 0 to 1. */
  lost: number;
  /** Lines had to be drawn wider for the milk to run through. */
  wider: boolean;
};
const S = 512;
/** The farthest the logo reaches, and the thinnest line milk makes. */
const REACH = 0.74, THIN = 0.055;

export function milkShape(mark: Mark): Shape {
  let far = 0;
  for (let i = 0; i < mark.n * mark.n; i++) if (mark.field[i] < 0) far = Math.max(far, Math.hypot(((i % mark.n) + 0.5) / mark.n - 0.5, (Math.floor(i / mark.n) + 0.5) / mark.n - 0.5));
  // The mark's cells run 1.25 of its longer side.
  const scale = REACH / Math.max(0.01, far * 1.25), stroke = mark.stroke * scale, grow = Math.min(0.025, Math.max(0, (THIN - stroke) / 2)), px = 2 / S;
  const raw = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    raw[y * S + x] = smoothDistanceAt(mark, ((x + 0.5) * px - 1) / scale, ((y + 0.5) * px - 1) / scale) * scale;
  }
  // Hair and dust go: what a drop of this size does not fit into is not poured.
  const drop = 0.017, core = outlineField(Uint8Array.from(raw, (d) => (d < grow - drop ? 1 : 0)), S);
  let field: Float32Array = Float32Array.from(raw, (d, i) => Math.max(d - grow, core[i] * 2 - drop - px * 1.5)), area = 0, was = 0, gone = 0;
  for (let k = 0; k < 6; k++) field = soften(field, S);
  for (let i = 0; i < S * S; i++) { if (field[i] < 0) area++; if (raw[i] < 0) { was++; if (field[i] > px) gone++; } }
  return { n: S, field, cover: area / ((S * S * Math.PI) / 4), lost: was ? gone / was : 1, wider: grow > 0.004 };
}

function soften(f: Float32Array, n: number): Float32Array {
  const out = f.slice();
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; out[i] = (4 * f[i] + 2 * (f[i - 1] + f[i + 1] + f[i - n] + f[i + n]) + f[i - n - 1] + f[i - n + 1] + f[i + n - 1] + f[i + n + 1]) / 16; }
  return out;
}

const read = (f: Float32Array, n: number, x: number, y: number) => {
  const u = Math.min(n - 1.001, Math.max(0, (x + 1) * 0.5 * n - 0.5)), v = Math.min(n - 1.001, Math.max(0, (y + 1) * 0.5 * n - 0.5)), a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b, i = b * n + a;
  return (f[i] * (1 - p) + f[i + 1] * p) * (1 - q) + (f[i + n] * (1 - p) + f[i + n + 1] * p) * q;
};

export type Stop = { x: number; y: number; share: number };
/** Where the jug goes: the widest places of the shape, each taken after its nearest neighbour, with the share of the milk poured there. */
export function pourPath(shape: Shape): Stop[] {
  const { n, field } = shape, step = 4, cells: { x: number; y: number; r: number }[] = [];
  for (let y = step; y < n; y += step) for (let x = step; x < n; x += step) if (field[y * n + x] < 0) cells.push({ x: ((x + 0.5) * 2) / n - 1, y: ((y + 0.5) * 2) / n - 1, r: -field[y * n + x] });
  let left = [...cells].sort((a, b) => b.r - a.r || a.y - b.y || a.x - b.x);
  const stops: { x: number; y: number; r: number }[] = [];
  while (left.length && stops.length < 48) { const s = left[0]; stops.push(s); left = left.filter((c) => Math.hypot(c.x - s.x, c.y - s.y) > Math.max(0.05, s.r * 1.35)); }
  if (!stops.length) return [];
  /** A way that leaves the shape counts three times: a hand finishes one part before it lifts to the next. */
  const way = (a: { x: number; y: number }, b: { x: number; y: number }) => { let out = 0; for (let i = 1; i < 12; i++) if (read(field, n, a.x + ((b.x - a.x) * i) / 12, a.y + ((b.y - a.y) * i) / 12) > 0) out++; return Math.hypot(a.x - b.x, a.y - b.y) * (1 + out / 4); };
  const order = [stops.reduce((a, b) => (b.y - b.x * 0.3 < a.y - a.x * 0.3 ? b : a))], rest = stops.filter((s) => s !== order[0]);
  while (rest.length) { const at = order[order.length - 1], k = rest.reduce((b, s, i) => (way(at, s) < way(at, rest[b]) ? i : b), 0); order.push(rest.splice(k, 1)[0]); }
  const share = order.map(() => 0);
  for (const c of cells) { let k = 0, near = Infinity; order.forEach((s, i) => { const d = Math.hypot(c.x - s.x, c.y - s.y) - s.r * 0.5; if (d < near) { near = d; k = i; } }); share[k]++; }
  return order.map((s, i) => ({ x: s.x, y: s.y, share: share[i] / cells.length }));
}

/** A cup full of foam to its wall, to dust on. */
export const foam = (): Shape => ({ n: S, field: Float32Array.from({ length: S * S }, (_, i) => Math.hypot((((i % S) + 0.5) * 2) / S - 1, ((Math.floor(i / S) + 0.5) * 2) / S - 1) - 1.1), cover: 1, lost: 0, wider: false });

export const CUPS_MM = [70, 80, 90] as const;
export type CupMm = (typeof CUPS_MM)[number];
/** How far the sheet lies over the lip on every side, and the narrowest strip that may hold a loose part, in mm: under it, card tears. */
export const LIP_MM = 7, BRIDGE = 2.5;
/** The cocoa stencil for a cup this wide: the logo at the size it is poured, cut from a round sheet. Outlines in mm from the middle of the cup. */
export type Sheet = { loops: Loop[]; r: number; bridges: number; loose: number };
export function latteStencil(shape: Shape, mm: CupMm): Sheet {
  const ink = Uint8Array.from(shape.field, (d) => (d < 0 ? 1 : 0)), px = mm / S, half = (BRIDGE * 0.45) / px / S;
  // Sheet narrower than a bridge counts as cut while the bridges are chosen, so a part that hangs on a sliver gets real ones too.
  const middle = Uint8Array.from(shape.field, (d) => (d > half * 2 ? 1 : 0)), broad = outlineField(middle, S), first = makeStencil(Uint8Array.from(ink, (v, i) => (v || broad[i] > half ? 1 : 0)), S, S, BRIDGE / px, Math.round((3 / px) ** 2));
  const { mask, bridges } = makeStencil(ink.map((v, i) => v & first.mask[i]), S, S, BRIDGE / px);
  // Traced from the cells, then every point beside the logo's own outline is laid right on it: round ends come out round.
  const lie = (p: Pt): Pt => {
    let x = (p.x * 2) / S - 1, y = (p.y * 2) / S - 1; const e = 1.5 / S;
    for (let k = 0; k < 2; k++) { const d = read(shape.field, S, x, y), a = (read(shape.field, S, x + e, y) - read(shape.field, S, x - e, y)) / (2 * e), b = (read(shape.field, S, x, y + e) - read(shape.field, S, x, y - e)) / (2 * e), g = a * a + b * b; if (Math.abs(d) > 2.2 / S || g < 0.2) break; x -= (d * a) / g; y -= (d * b) / g; }
    return { x: (x * mm) / 2, y: (y * mm) / 2 };
  };
  const loops = traceMask(mask, S, S).filter((l) => l.length >= 3).map((l) => simplify(round(simplify(l, 0.8), 2, 3).map(lie), 0.02));
  return { loops, r: mm / 2 + LIP_MM, bridges: first.bridges.length + bridges.length, loose: islandCount(mask, S, S) };
}

/** The milk that was in the cup before this pour: it is drawn under while the new one lands. */
export type Under = { front: Float32Array; map: Float32Array; sunk: number };
export const SINK = 0.14;
const LEAD = 16;

export class Latte {
  readonly n: number;
  shape: Shape;
  stops: Stop[] = [];
  /** Where the liquid of a cell was when the pour ended: x, y pairs. */
  map: Float32Array;
  under: Under | null = null;
  spout = { x: 0, y: 0, on: false };
  /** Milk let out of the jug and milk the logo holds, in cells. */
  poured = 0;
  room = 0;
  stirred = false;
  private milk: Float32Array;
  private skin: Float32Array;
  private stale = false;
  private hold: Uint8Array;
  /** The cells the logo holds, all of them and in the two colors of a chessboard. */
  private inside = new Int32Array(0);
  private colors: Int32Array[] = [];
  private p: Float32Array;
  private kx: Float32Array;
  private ky: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private gx: Float32Array;
  private gy: Float32Array;
  private next: Float32Array;
  private src: Float32Array;
  private wet: Uint8Array;
  /** The still cells round the liquid, each with the place inside whose liquid it shows. */
  private bank: { i: number; x: number; y: number }[] = [];
  private steps = 150;
  private time = 0;
  private moving = 0;

  constructor(shape: Shape, n = 192, stops: Stop[] = []) {
    const m = n * n;
    this.n = n; this.shape = shape; this.stops = stops;
    [this.skin, this.milk, this.p, this.kx, this.ky, this.vx, this.vy, this.gx, this.gy, this.next, this.src] = Array.from({ length: 11 }, () => new Float32Array(m));
    this.hold = new Uint8Array(m); this.wet = new Uint8Array(m); this.map = new Float32Array(m * 2);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(this.at(x), this.at(y)), wall = 1 - 5 / n, in_ = wall - 3 / n; this.wet[y * n + x] = r < wall ? 1 : 0; if (r >= wall) this.bank.push({ i: y * n + x, x: (this.at(x) * in_) / r, y: (this.at(y) * in_) / r }); }
    this.skin.fill(-1); this.lay(); this.take(shape);
  }
  private at(i: number) { return ((i + 0.5) * 2) / this.n - 1; }
  private lay() { const { n, map } = this; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { map[(y * n + x) * 2] = this.at(x); map[(y * n + x) * 2 + 1] = this.at(y); } }
  private take(shape: Shape) {
    const { n, hold } = this;
    if (shape !== this.shape || !this.stops.length) this.stops = pourPath(shape);
    this.shape = shape; this.room = 0;
    // Half a cell of give, so the drawn outline and not the grid is what cuts the edge.
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; hold[i] = read(shape.field, shape.n, this.at(x), this.at(y)) < 1.2 / n ? 1 : 0; this.room += hold[i]; }
    this.inside = Int32Array.from([...hold.keys()].filter((i) => hold[i]));
    this.colors = [0, 1].map((c) => this.inside.filter((i) => ((i % n) + Math.floor(i / n)) % 2 === c));
  }
  get pouring() { return this.time !== 0; }
  /** Nothing moves: no pour, no swirl, no old milk going under. */
  get still() { return !this.pouring && !this.moving && !this.under; }
  get settled() { return this.still && this.poured > 0 && !this.stirred; }

  /** Starts a pour of this many steps. What was in the cup is drawn under. */
  pour(steps = 150, shape = this.shape) {
    if (this.poured) this.under = { front: this.level(), map: this.map.slice(), sunk: 0 };
    this.take(shape); this.lay(); this.milk.fill(0); this.skin.fill(-1); this.stale = false; this.vx.fill(0); this.vy.fill(0); this.p.fill(0);
    this.poured = 0; this.steps = steps; this.time = this.under ? 1 - LEAD : 1; this.stirred = false; this.moving = 0;
  }
  /** The whole logo at once, as it lies when a pour has settled. */
  fill() { this.pour(1); this.milk.set(this.hold); this.poured = this.room; this.time = 0; this.under = null; this.spout.on = false; this.stale = true; }

  /** A finger drawn from one point to another within one step. */
  stir(x0: number, y0: number, x1: number, y1: number, wide = 0.1) {
    if (this.pouring) { this.time = 0; this.spout.on = false; }
    if (!this.moving) this.p.fill(0);
    const { n, vx, vy, wet } = this, dx = x1 - x0, dy = y1 - y0, len = dx * dx + dy * dy || 1e-9;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x; if (!wet[i]) continue;
      const px = this.at(x), py = this.at(y), u = Math.min(1, Math.max(0, ((px - x0) * dx + (py - y0) * dy) / len)), d = ((px - x0 - dx * u) ** 2 + (py - y0 - dy * u) ** 2) / (wide * wide);
      if (d > 6) continue;
      const w = Math.exp(-d); vx[i] += (dx - vx[i]) * w; vy[i] += (dy - vy[i]) * w;
    }
    this.stirred = true; this.moving = 1;
  }

  step() {
    if (this.pouring) this.flowIn(); else if (this.moving) this.swirl();
    if (this.under && (this.under.sunk += SINK / 30) >= SINK) this.under = null;
  }

  private flowIn() {
    // The old milk goes under before the new one comes.
    if (this.time < 0) { this.time++; if (!this.time) this.time = 1; return; }
    const { n, milk, hold, p, kx, ky, gx, gy, src, next, stops } = this, total = this.room;
    const done = Math.min(1, this.time / this.steps), k = done * done * (3 - 2 * done) * 0.35 + done * 0.65;
    let owe = Math.max(0, k * total - this.poured);
    if (done >= 1) {
      // The last drops run along the edge into what is still open.
      this.spout.on = false;
      let open = 0;
      for (let turn = 0; turn < 3; turn++) for (const i of this.inside) if (milk[i] < 1 && milk[i - 1] + milk[i + 1] + milk[i - n] + milk[i + n] > 0.7) { const add = Math.min(1 - milk[i], 0.12); milk[i] += add; this.poured += add; if (milk[i] < 0.995) open++; }
      this.stale = true; this.time++;
      if (!open || this.time > this.steps + 400) this.time = 0;
      return;
    }
    let before = 0, j = 0;
    while (j < stops.length - 1 && before + stops[j].share < k) before += stops[j++].share;
    const s = stops[j], then = stops[Math.min(stops.length - 1, j + 1)], u = Math.min(1, Math.max(0, (k - before) / Math.max(1e-6, s.share) - 0.15) / 0.85), g = u * u * (3 - 2 * u);
    // The jug sways across its way, as a hand does.
    const sway = 0.018 * Math.sin(this.time * 0.55), X = s.x + (then.x - s.x) * g + sway, Y = s.y + (then.y - s.y) * g - sway * 0.6;
    this.spout = { x: X, y: Y, on: true };
    const { inside } = this, all = inside.length, cells = inside.filter((i) => Math.hypot(this.at(i % n) - X, this.at(Math.floor(i / n)) - Y) < 0.07);
    this.time++;
    if (!cells.length) return;
    for (let t = 0; t < 40 && owe > 0.01; t++) {
      // Between the logo and the coffee only coffee passes, and the coffee outside takes what comes.
      for (let q = 0; q < all; q++) { const i = inside[q], shut = 1 - milk[i]; kx[i] = hold[i + 1] ? 1 : shut; ky[i] = hold[i + n] ? 1 : shut; }
      src.fill(0); for (const i of cells) src[i] = 1;
      for (let s = 0; s < (t ? 8 + n / 9 : 60); s++) for (const color of this.colors) for (let c = 0; c < color.length; c++) {
        const i = color[c], a = hold[i - 1] ? 1 : 1 - milk[i], b = kx[i], e = hold[i - n] ? 1 : 1 - milk[i], d = ky[i];
        p[i] += 1.8 * ((a * p[i - 1] + b * p[i + 1] + e * p[i - n] + d * p[i + n] + src[i]) / (a + b + e + d + 1e-4) - p[i]);
      }
      let fast = 1e-6;
      for (let q = 0; q < all; q++) { const i = inside[q]; gx[i] = hold[i + 1] ? p[i] - p[i + 1] : 0; gy[i] = hold[i + n] ? p[i] - p[i + n] : 0; fast = Math.max(fast, Math.abs(gx[i]), Math.abs(gy[i])); }
      const run = Math.min(0.3 / fast, owe / cells.length);
      for (let q = 0; q < all; q++) {
        const i = inside[q];
        let a = gx[i] * run, b = gy[i] * run;
        const c = milk[i], r = hold[i + 1] ? milk[i + 1] : c, d = hold[i + n] ? milk[i + n] : c;
        a *= a > 0 ? c : r; b *= b > 0 ? c : d;
        // The edge is pulled back to about two cells wide by moving milk along it, never by making or losing any.
        const y = (d - (hold[i - n] ? milk[i - n] : c)) / 2, x = (r - (hold[i - 1] ? milk[i - 1] : c)) / 2;
        if (r !== c) { const v = (c + r) / 2; a += 0.2 * ((v * (1 - v) * (r - c) * 1.1) / Math.sqrt((r - c) * (r - c) + y * y) - 0.56 * (r - c)); }
        if (d !== c) { const v = (c + d) / 2; b += 0.2 * ((v * (1 - v) * (d - c) * 1.1) / Math.sqrt((d - c) * (d - c) + x * x) - 0.56 * (d - c)); }
        gx[i] = a; gy[i] = b;
      }
      let sum = 0;
      for (let q = 0; q < all; q++) {
        const i = inside[q];
        // A full cell stays full even where the pressure has not quite settled.
        const net = run * ((hold[i + 1] ? p[i] - p[i + 1] : 0) + (hold[i + n] ? p[i] - p[i + n] : 0) - (hold[i - 1] ? p[i - 1] - p[i] : 0) - (hold[i - n] ? p[i - n] - p[i] : 0));
        next[i] = milk[i] + (hold[i - 1] ? gx[i - 1] : 0) - gx[i] + (hold[i - n] ? gy[i - n] : 0) - gy[i] + milk[i] * net + (src[i] ? run * (1 - milk[i]) : 0);
      }
      for (let q = 0; q < all; q++) { const i = inside[q]; let v = Math.min(1, Math.max(0, next[i])); 
        // A pocket of coffee closes, and milk that has reached the logo's edge wets it.
        if (v < 1 && (hold[i - 1] ? next[i - 1] : 1) + (hold[i + 1] ? next[i + 1] : 1) + (hold[i - n] ? next[i - n] : 1) + (hold[i + n] ? next[i + n] : 1) > 2.6) v = Math.min(1, v + 0.03); milk[i] = v; sum += v; }
      owe -= sum - this.poured; this.poured = sum;
    }
    this.stale = true;
  }

  /** How far a cell is inside the milk that was poured, in cup lengths; the logo's own outline cuts it where they meet. Worked out only when it is looked at. */
  get front(): Float32Array { if (this.stale) { this.stale = false; this.edge(); } return this.skin; }

  /** The milk's edge as a distance, carried a few cells past the logo so that the logo's outline is the one that shows. */
  private edge() {
    const { n, milk, hold, skin } = this;
    let a: Float32Array = milk.slice(), known = hold.slice();
    for (let k = 0; k < 4; k++) {
      const b = a.slice(), more = known.slice();
      for (let y = 1; y < n - 1; y++) for (let i = y * n + 1; i < y * n + n - 1; i++) if (!known[i]) { let s = 0, w = 0; if (known[i - 1]) { s += a[i - 1]; w++; } if (known[i + 1]) { s += a[i + 1]; w++; } if (known[i - n]) { s += a[i - n]; w++; } if (known[i + n]) { s += a[i + n]; w++; } if (w) { b[i] = s / w; more[i] = 1; } }
      a = b; known = more;
    }
    // As much as the pull of its own surface would round it: the same length at any grid.
    for (let k = Math.max(3, Math.round((n / 128) ** 2 * 1.2)); k--; ) a = soften(a, n);
    // Beside the edge the share and its slope say where it runs between two cells; from there the distance is passed on.
    const cell = 2 / n, slant = cell * Math.SQRT2;
    for (let i = 0; i < n * n; i++) {
      const v = a[i] - 0.5, x = i % n, up = v > 0; skin[i] = up ? 2 : -2;
      if (x && x < n - 1 && i >= n && i < n * n - n && (a[i - 1] > 0.5 !== up || a[i + 1] > 0.5 !== up || a[i - n] > 0.5 !== up || a[i + n] > 0.5 !== up)) { const gx = (a[i + 1] - a[i - 1]) / 2, gy = (a[i + n] - a[i - n]) / 2; skin[i] = (cell * v) / Math.max(0.1, Math.sqrt(gx * gx + gy * gy)); }
    }
    const pass = (i: number, j: number, by: number) => { if (skin[i] > 0 ? skin[j] > 0 && skin[j] + by < skin[i] : skin[j] <= 0 && skin[j] - by > skin[i]) skin[i] = skin[j] + (skin[i] > 0 ? by : -by); };
    for (const d of [1, -1]) for (let q = n + 1; q < n * n - n - 1; q++) { const i = d > 0 ? q : n * n - 1 - q; pass(i, i - d, cell); pass(i, i - n * d, cell); pass(i, i - (n + 1) * d, slant); pass(i, i - (n - 1) * d, slant); }
  }

  /** The same cup on a coarser or finer grid, in the middle of whatever it was doing. */
  on(n: number): Latte {
    const l = new Latte(this.shape, n, this.stops), all = <T extends Float32Array>(f: T, to: T, k = 1) => { for (let i = 0; i < n * n; i++) to[i] = read(f, this.n, l.at(i % n), l.at(Math.floor(i / n))) * k; };
    const maps = (from: Float32Array, to: Float32Array) => { for (let i = 0; i < n * n; i++) { const g = grab(from, this.n, l.at(i % n), l.at(Math.floor(i / n))); to[i * 2] = g[0]; to[i * 2 + 1] = g[1]; } };
    all(this.front, l.skin); all(this.vx, l.vx); all(this.vy, l.vy); all(this.p, l.p, n / this.n); maps(this.map, l.map);
    for (const i of l.inside) { l.milk[i] = this.poured >= this.room * 0.999 ? 1 : Math.min(1, Math.max(0, l.skin[i] * n * 0.3 + 0.5)); l.poured += l.milk[i]; }
    if (this.under) { l.under = { front: new Float32Array(n * n), map: new Float32Array(n * n * 2), sunk: this.under.sunk }; all(this.under.front, l.under.front); maps(this.under.map, l.under.map); }
    l.spout = this.spout; l.stirred = this.stirred; l.steps = this.steps; l.time = this.time; l.moving = this.moving;
    return l;
  }

  /** The milk as it lay when the pour ended: the poured edge and the logo's outline, whichever is nearer. */
  level(): Float32Array {
    const { n, shape } = this;
    return Float32Array.from(this.front, (f, i) => Math.min(f, -read(shape.field, shape.n, this.at(i % n), this.at(Math.floor(i / n)))));
  }

  private swirl() {
    // Only the turning of what the finger pushed is kept: a flow made from a stream function can neither gather nor thin out.
    const { n, vx, vy, p, wet } = this, m = n * n, spin: Float32Array = new Float32Array(m), ux: Float32Array = new Float32Array(m), uy: Float32Array = new Float32Array(m);
    for (let y = 1; y < n - 1; y++) for (let i = y * n + 1; i < y * n + n - 1; i++) if (wet[i]) spin[i] = (vy[i + 1] - vy[i - 1] - vx[i + n] + vx[i - n]) / 2;
    for (let s = 0; s < Math.min(80, n * 0.45); s++) for (let y = 1; y < n - 1; y++) for (let i = y * n + 1 + ((y + s) & 1), end = y * n + n - 1; i < end; i += 2) if (wet[i]) p[i] += 1.85 * ((p[i - 1] + p[i + 1] + p[i - n] + p[i + n] + spin[i]) / 4 - p[i]);
    let fast = 0;
    for (let y = 1; y < n - 1; y++) for (let i = y * n + 1; i < y * n + n - 1; i++) if (wet[i]) { ux[i] = (p[i + n] - p[i - n]) / 2; uy[i] = (p[i - 1] - p[i + 1]) / 2; fast = Math.max(fast, Math.abs(ux[i]), Math.abs(uy[i])); }
    const go = (map: Float32Array) => { const out = drift(map, ux, uy, n, wet); for (const b of this.bank) { const g = grab(out, n, b.x, b.y); out[b.i * 2] = g[0]; out[b.i * 2 + 1] = g[1]; } return out; };
    this.map = go(this.map); if (this.under) this.under.map = go(this.under.map);
    for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
      const i = y * n + x; if (!wet[i]) continue;
      const X = this.at(x) - ux[i], Y = this.at(y) - uy[i];
      vx[i] = read(ux, n, X, Y) * 0.965; vy[i] = read(uy, n, X, Y) * 0.965;
    }
    if (fast * n < 0.015) { this.moving = 0; vx.fill(0); vy.fill(0); }
  }

  /** How deep a point is in the milk now (above zero is milk). */
  depth(x: number, y: number): number {
    const at = (map: Float32Array): [number, number] => { const g = grab(map, this.n, x, y); return [g[0], g[1]]; };
    const [a, b] = at(this.map), now = Math.min(read(this.front, this.n, a, b), -read(this.shape.field, this.shape.n, a, b));
    if (!this.under) return now;
    const [c, d] = at(this.under.map);
    return Math.max(now, read(this.under.front, this.n, c, d) - this.under.sunk);
  }
  /** The share of the cup's surface that is milk. */
  area(side = 400): number { let s = 0, all = 0; for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const X = ((x + 0.5) * 2) / side - 1, Y = ((y + 0.5) * 2) / side - 1; if (X * X + Y * Y > 1) continue; all++; if (this.depth(X, Y) > 0) s++; } return s / all; }
}

const grab = (map: Float32Array, n: number, x: number, y: number) => {
  const u = Math.min(n - 1.001, Math.max(0, (x + 1) * 0.5 * n - 0.5)), v = Math.min(n - 1.001, Math.max(0, (y + 1) * 0.5 * n - 0.5)), a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b, i = (b * n + a) * 2, s = n * 2;
  return [0, 1].map((k) => (map[i + k] * (1 - p) + map[i + 2 + k] * p) * (1 - q) + (map[i + s + k] * (1 - p) + map[i + s + 2 + k] * p) * q);
};

/** The map carried one step by the flow, read with a cubic through four cells a side so that fine swirls stay. */
function drift(map: Float32Array, ux: Float32Array, uy: Float32Array, n: number, wet: Uint8Array): Float32Array {
  const out = map.slice(), h = 2 / n, w = (t: number) => [((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x; if (!wet[i] || (!ux[i] && !uy[i])) continue;
    const X = (x + 0.5) * h - 1, Y = (y + 0.5) * h - 1, mx = X - ux[i] / 2, my = Y - uy[i] / 2;
    const u = Math.min(n - 2.001, Math.max(1, (X - read(ux, n, mx, my) + 1) / h - 0.5)), v = Math.min(n - 2.001, Math.max(1, (Y - read(uy, n, mx, my) + 1) / h - 0.5)), a = Math.floor(u), b = Math.floor(v), p = w(u - a), q = w(v - b);
    let s = 0, t = 0;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const k = ((b + r - 1) * n + a + c - 1) * 2, g = p[c] * q[r]; s += map[k] * g; t += map[k + 1] * g; }
    out[i * 2] = s; out[i * 2 + 1] = t;
  }
  return out;
}

const n2 = (v: number) => String(Math.round(v * 100) / 100), shift = (l: Loop, r: number): Loop => l.map((p) => ({ x: p.x + r, y: p.y + r }));
/** The sheet at its true size, in mm: the round edge and every cut as one closed line. */
export function stencilSvg(s: Sheet, mm: CupMm, name: string): string {
  const side = n2(s.r * 2), title = name.replace(/[<>&"]/g, "");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${side}mm" height="${side}mm" viewBox="0 0 ${side} ${side}">
<title>${title} cocoa stencil for a cup ${mm} mm across</title>
<circle id="sheet-edge" cx="${n2(s.r)}" cy="${n2(s.r)}" r="${n2(s.r)}" fill="none" stroke="#0057FF" stroke-width="0.2"/>
<g id="cuts" fill="none" stroke="#000000" stroke-width="0.1">
${s.loops.map((l) => `<path d="M${shift(l, s.r).map((p) => `${n2(p.x)} ${n2(p.y)}`).join("L")}Z"/>`).join("\n")}
</g>
</svg>
`;
}
export const PAPERS = { letter: { w: 215.9, h: 279.4, name: "US Letter" }, a4: { ...A4, name: "A4" } } as const;
export type Paper = keyof typeof PAPERS;
/** The same sheet on one page of paper, the parts to cut away in black, with a line to check the printer by. */
export function stencilPdf(s: Sheet, mm: CupMm, name: string, paper: Paper): Uint8Array {
  const { w, h } = PAPERS[paper], x = w / 2, y = 34 + s.r, at = (l: Loop) => `${l.map((p, i) => `${n2(p.x + x)} ${n2(p.y + y)} ${i ? "l" : "m"}`).join(" ")} h`, ring = (r: number) => at(Array.from({ length: 180 }, (_, i) => ({ x: r * Math.cos((i * Math.PI) / 90), y: r * Math.sin((i * Math.PI) / 90) })));
  const left = 20, low = y + s.r + 14, rule = paper === "letter" ? 50.8 : 50, dark = "0.1 0.06 0.03";
  return pdfFile([{ w, h, body: [
    pdfText(left, 20, 6, `${ascii(name).slice(0, 24) || "Logo"} cocoa stencil`, dark, true), pdfText(left, 27, 3.6, `For a cup ${mm} mm (${(mm / 25.4).toFixed(1)} in) across inside`, dark),
    `0 g\n${s.loops.map(at).join("\n")}\nf`, `0.25 w 0.2 0.34 1 RG\n${ring(s.r)} S`, `[2 1.6] 0 d 0.5 G\n${ring(mm / 2)} S\n[] 0 d`,
    `0.4 w 0 G ${left} ${n2(low)} m ${n2(left + rule)} ${n2(low)} l S ${left} ${n2(low - 2)} m ${left} ${n2(low + 2)} l S ${n2(left + rule)} ${n2(low - 2)} m ${n2(left + rule)} ${n2(low + 2)} l S`,
    pdfText(left, low + 7, 3.6, `Print at 100%. This line must measure ${paper === "letter" ? "2 inches" : "50 mm"}.`, dark),
    ...["1. Glue the page to thin card, or trace it onto a plastic lid.", "2. Cut out the black. Leave the strips that join the parts.", "3. Cut along the blue circle. The dashed circle is the inside of the cup.", "4. Rest it on the rim and shake cocoa over it. Lift it straight up."].map((t, i) => pdfText(left, low + 18 + i * 7, 4, t, dark)),
  ].join("\n") }]);
}

export const DRINKS = ["coffee", "matcha", "cocoa"] as const;
export type Drink = (typeof DRINKS)[number];
export type LatteLook = { drink: Drink; cup: string; mm: CupMm };
/** The share link: a ready-made kit by its id, or the whole kit packed after the # in /play's format. */
export function latteLink(origin: string, kit: { id: string } | { packed: string }, look: LatteLook): string {
  const q = new URLSearchParams({ drink: look.drink, cup: look.cup.slice(1).toLowerCase(), mm: String(look.mm) });
  if ("packed" in kit) return `${origin}/latte?${q}#${kit.packed}`;
  q.set("kit", kit.id);
  return `${origin}/latte?${q}`;
}
/** What such an address asks for; anything it does not say, or says wrong, is null. */
export function readLatteLink(search: string, hash: string): { kit: string | null; packed: string | null; drink: Drink | null; cup: string | null; mm: CupMm | null } {
  const q = new URLSearchParams(search), cup = q.get("cup") ?? "";
  return { kit: q.get("kit"), packed: hash.length > 1 ? hash.slice(1) : null, drink: DRINKS.find((d) => d === q.get("drink")) ?? null, cup: /^[0-9a-f]{6}$/i.test(cup) ? `#${cup.toUpperCase()}` : null, mm: CUPS_MM.find((m) => String(m) === q.get("mm")) ?? null };
}
