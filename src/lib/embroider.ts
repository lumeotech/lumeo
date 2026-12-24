import { contrast, hexToRgb } from "./color.ts";
import { simplify, smooth, traceMask, type Pt } from "./neon.ts";

/**
 * /embroider: a brand's logo as a machine-embroidery file (Tajima DST), the file an embroidery shop asks for. The logo
 * is cut into a few thread colors from the kit; each color region gets an underlay, tatami fill rows and a running
 * outline; regions are ordered to keep jumps short, with trims between them and a color change between threads. Pure,
 * no browser.
 */

export type Img = { w: number; h: number; rgba: ArrayLike<number> };
export const SIZES = ["cap", "chest", "patch"] as const;
export type SizeId = (typeof SIZES)[number];
export type Fabric = "twill" | "fleece" | "felt";
/** The box the logo fits in, in mm. A patch is round: the logo sits inside its satin border. */
export const SIZE: Record<SizeId, { name: string; w: number; h: number; round: boolean; fabric: Fabric; on: string }> = {
  cap: { name: "Cap front", w: 100, h: 55, round: false, fabric: "twill", on: "cap twill" },
  chest: { name: "Chest", w: 90, h: 90, round: false, fabric: "fleece", on: "hoodie fleece" },
  patch: { name: "Patch", w: 75, h: 75, round: true, fabric: "felt", on: "felt" },
};

/** Needle commands. x, y in 0.1 mm, y down, (0, 0) the middle of the design (where the hoop starts). */
export type Cmd = "stitch" | "jump" | "trim" | "color";
export type Op = { x: number; y: number; cmd: Cmd };
export type Design = { ops: Op[]; threads: string[]; size: SizeId; w: number; h: number; stitches: number; colorChanges: number };

export const MAX_THREADS = 4;
/** Fill: stitch length and row spacing, mm. Rows are staggered so the needle holes don't line up. */
export const FILL = { len: 3.5, gap: 0.4 } as const;
const UNDER = { len: 3, gap: 2 }, RUN = 2, GRID = 0.25, PATCH_BORDER = 3;
export const STITCHES_PER_MIN = 800;

const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
const near = (palette: number[][], r: number, g: number, b: number) => {
  let best = 0, bd = Infinity;
  palette.forEach(([R, G, B], i) => { const d = (R - r) ** 2 * 0.3 + (G - g) ** 2 * 0.59 + (B - b) ** 2 * 0.11; if (d < bd) { bd = d; best = i; } });
  return best;
};

/**
 * The logo's own main colors, for a logo that comes without a kit: opaque pixels counted in coarse buckets, then the
 * commonest buckets that differ enough from those already picked.
 */
export function logoColors(img: Img, most = 6): string[] {
  const n = new Map<number, number>();
  for (let i = 0; i < img.w * img.h; i++) if (img.rgba[i * 4 + 3] >= 128) { const k = ((img.rgba[i * 4] >> 3) << 10) | ((img.rgba[i * 4 + 1] >> 3) << 5) | (img.rgba[i * 4 + 2] >> 3); n.set(k, (n.get(k) ?? 0) + 1); }
  const out: number[][] = [];
  for (const [k] of [...n].sort((a, b) => b[1] - a[1])) {
    const c = [((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4];
    if (out.every((o) => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) > 60)) out.push(c);
    if (out.length >= most) break;
  }
  return out.map((c) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase());
}

/**
 * Up to `max` thread colors from the palette: each opaque pixel goes to its nearest palette color, the commonest
 * colors are kept (a color on fewer than 1% of the pixels is an anti-aliased edge, not a part), and every pixel is then
 * put on the nearest kept one. `label` per pixel: thread index, or -1 for empty.
 */
export function pickThreads(img: Img, palette: string[], max = MAX_THREADS): { threads: string[]; label: Int8Array } {
  const pal = palette.map(hexToRgb), N = img.w * img.h, first = new Int8Array(N).fill(-1), count = new Array(pal.length).fill(0);
  let opaque = 0;
  for (let i = 0; i < N; i++) {
    if (img.rgba[i * 4 + 3] < 128) continue;
    first[i] = near(pal, img.rgba[i * 4], img.rgba[i * 4 + 1], img.rgba[i * 4 + 2]); count[first[i]]++; opaque++;
  }
  const kept = count.map((c, i) => [c, i]).filter(([c]) => c > 0 && c >= opaque * 0.01).sort((a, b) => b[0] - a[0]).slice(0, max).map(([, i]) => i);
  const keptPal = kept.map((i) => pal[i]), label = new Int8Array(N).fill(-1);
  for (let i = 0; i < N; i++) if (first[i] >= 0) label[i] = kept.includes(first[i]) ? kept.indexOf(first[i]) : near(keptPal, img.rgba[i * 4], img.rgba[i * 4 + 1], img.rgba[i * 4 + 2]);
  return { threads: kept.map((i) => palette[i].toUpperCase()), label };
}

/** Where the logo sits in a size, in mm: its width and height. A round patch takes the box that fits inside its border. */
export function fitSize(w: number, h: number, size: SizeId): { w: number; h: number } {
  const s = SIZE[size], a = w / Math.max(h, 1);
  if (s.round) { const d = s.w - 2 * PATCH_BORDER - 6; return { w: (d * a) / Math.hypot(a, 1), h: d / Math.hypot(a, 1) }; }
  const k = Math.min(s.w / Math.max(w, 1), s.h / Math.max(h, 1));
  return { w: w * k, h: h * k };
}

type Box = { x: number; y: number; w: number; h: number };
type Region = { thread: number; mask: Uint8Array; cells: number; box: Box };

/** The logo on a GRID mm grid, cleaned of one-cell slivers, cut into regions of one thread each (4-connected). */
function regions(label: Int8Array, iw: number, ih: number, gw: number, gh: number, k: number): Region[] {
  let g = new Int8Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = Math.min(iw - 1, Math.floor(((i + 0.5) * GRID) / k)), y = Math.min(ih - 1, Math.floor(((j + 0.5) * GRID) / k));
    g[j * gw + i] = label[y * iw + x];
  }
  // A cell that most of its neighbours disagree with takes their thread (anti-aliased edges, stray pixels).
  for (let pass = 0; pass < 2; pass++) {
    const out = g.slice(), votes = new Map<number, number>();
    for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) {
      votes.clear();
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = g[(j + dy) * gw + i + dx]; votes.set(v, (votes.get(v) ?? 0) + 1); }
      const [top, n] = [...votes].sort((a, b) => b[1] - a[1])[0];
      if (n >= 6 && top !== g[j * gw + i]) out[j * gw + i] = top;
    }
    g = out;
  }
  const parts = () => {
    const seen = new Uint8Array(gw * gh), all: { t: number; list: number[]; edge: number; around: Map<number, number> }[] = [];
    for (let s = 0; s < gw * gh; s++) {
      if (seen[s] || g[s] < 0) continue;
      const t = g[s], list: number[] = [], around = new Map<number, number>(), stack = [s];
      let edge = 0;
      seen[s] = 1;
      while (stack.length) {
        const c = stack.pop()!, x = c % gw, y = (c / gw) | 0;
        list.push(c);
        let rim = false;
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          const n = ny * gw + nx, v = nx >= 0 && ny >= 0 && nx < gw && ny < gh ? g[n] : -1;
          if (v !== t) { rim = true; around.set(v, (around.get(v) ?? 0) + 1); } else if (!seen[n]) { seen[n] = 1; stack.push(n); }
        }
        if (rim) edge++;
      }
      all.push({ t, list, edge, around });
    }
    return all;
  };
  // A part that is nearly all edge (under about two cells wide) is the halo round another color, and a speck under
  // 1.5 mm² is a few stitches nobody wants: both take their neighbours' thread (or none, on the edge of the logo).
  const minCells = 1.5 / (GRID * GRID);
  for (const p of parts()) if (p.list.length < p.edge * 2.2 || p.list.length < minCells) { const to = [...p.around].sort((a, b) => b[1] - a[1])[0][0]; for (const c of p.list) g[c] = to; }
  const out: Region[] = [];
  for (const { t, list } of parts()) {
    if (list.length < minCells) continue;
    const mask = new Uint8Array(gw * gh);
    let x0 = gw, y0 = gh, x1 = 0, y1 = 0;
    for (const c of list) { const x = c % gw, y = (c / gw) | 0; mask[c] = 1; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
    out.push({ thread: t, mask, cells: list.length, box: { x: x0 * GRID, y: y0 * GRID, w: (x1 - x0) * GRID, h: (y1 - y0) * GRID } });
  }
  return out;
}

/**
 * Fill rows across a shape at `angle`: each row's runs inside, chained row after row while the next row has a run that
 * overlaps (so the needle walks down one side instead of jumping), then each chain as stitch points, staggered.
 */
function fillPaths(inside: (x: number, y: number) => boolean, box: Box, angle: number, gap: number, len: number): Pt[][] {
  const c = Math.cos(angle), s = Math.sin(angle), { x: X, y: Y, w: W, h: H } = box, corners = [[X, Y], [X + W, Y], [X, Y + H], [X + W, Y + H]];
  const us = corners.map(([x, y]) => x * c + y * s), vs = corners.map(([x, y]) => -x * s + y * c);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs), step = GRID / 2;
  const rows: { a: number; b: number; used: boolean }[][] = [];
  for (let v = v0 + gap / 2; v < v1; v += gap) {
    const runs: { a: number; b: number; used: boolean }[] = [];
    let start: number | null = null;
    for (let u = u0; u <= u1 + step; u += step) {
      const on = u <= u1 && inside(u * c - v * s, u * s + v * c);
      if (on && start === null) start = u;
      if (!on && start !== null) { if (u - step - start >= 0.6) runs.push({ a: start, b: u - step, used: false }); start = null; }
    }
    rows.push(runs);
  }
  const at = (u: number, v: number): Pt => ({ x: u * c - v * s, y: u * s + v * c }), paths: Pt[][] = [];
  for (let r = 0; r < rows.length; r++) for (const first of rows[r]) {
    if (first.used) continue;
    const chain: { run: { a: number; b: number }; row: number }[] = [];
    let run = first, row = r;
    for (;;) {
      run.used = true; chain.push({ run, row });
      const next = rows[row + 1]?.find((n) => !n.used && n.a < run.b && run.a < n.b);
      if (!next) break;
      run = next; row++;
    }
    const pts: Pt[] = [];
    chain.forEach(({ run: { a, b }, row }, i) => {
      const v = v0 + gap / 2 + row * gap, phase = (((row * 2) % 5) / 5) * len, fwd = i % 2 === 0, from = fwd ? a : b, to = fwd ? b : a;
      const prev = pts[pts.length - 1], start = at(from, v);
      // Down the side to the next row: short steps, so no long thread lies along the edge.
      if (prev) { const d = dist(prev, start), n = Math.floor(d / len); for (let k = 1; k <= n; k++) pts.push({ x: prev.x + ((start.x - prev.x) * k) / (n + 1), y: prev.y + ((start.y - prev.y) * k) / (n + 1) }); }
      pts.push(start);
      const lo = Math.min(from, to), hi = Math.max(from, to), mid: number[] = [];
      for (let u = Math.ceil((lo - phase) / len) * len + phase; u < hi; u += len) if (u - lo > 0.6 && hi - u > 0.6) mid.push(u);
      for (const u of fwd ? mid : mid.reverse()) pts.push(at(u, v));
      pts.push(at(to, v));
    });
    paths.push(pts);
  }
  return paths;
}

/** A closed loop with no side longer than `most`, so smoothing only rounds its corners a little, not into arcs. */
function dense(loop: Pt[], most: number): Pt[] {
  return loop.flatMap((a, i) => {
    const b = loop[(i + 1) % loop.length], n = Math.ceil(dist(a, b) / most);
    return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }));
  });
}

/** Points every `len` along a closed loop, starting at its point nearest `from`. */
function runAround(loop: Pt[], len: number, from: Pt): Pt[] {
  let at = 0;
  loop.forEach((p, i) => { if (dist(p, from) < dist(loop[at], from)) at = i; });
  const ring = [...loop.slice(at), ...loop.slice(0, at), loop[at]], out: Pt[] = [ring[0]];
  let left = len;
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i], b = ring[i + 1], d = dist(a, b);
    let t = 0;
    while (d - t >= left) { t += left; out.push({ x: a.x + ((b.x - a.x) * t) / d, y: a.y + ((b.y - a.y) * t) / d }); left = len; }
    left -= d - t;
  }
  if (dist(out[out.length - 1], ring[ring.length - 1]) > 0.3) out.push(ring[ring.length - 1]);
  return out;
}

/** The needle's path as it is built: stitches, travel between parts (a stitch, a jump, or a trim and a jump), tie stitches. */
class Needle {
  ops: Op[] = [];
  at: Pt | null = null;
  /** The thread runs from the last stitch (not yet tied off). */
  private open = false;
  private q = (p: Pt) => ({ x: Math.round(p.x * 10), y: Math.round(p.y * 10) });
  stitch(p: Pt) {
    const { x, y } = this.q(p), last = this.ops[this.ops.length - 1];
    // A stitch under 0.3 mm only knots the thread; the tie stitches are the ones meant to be short.
    if (last && last.cmd === "stitch" && Math.hypot(x - last.x, y - last.y) < 3) return;
    this.ops.push({ x, y, cmd: "stitch" }); this.at = p;
  }
  /** Tie stitches: back and forth 0.6 mm at p, so the thread holds. `down`: the needle goes in at p first (after a jump). */
  private tie(p: Pt, toward: Pt, down: boolean) {
    const d = dist(p, toward) || 1, q = { x: p.x + ((toward.x - p.x) / d) * 0.6, y: p.y + ((toward.y - p.y) / d) * 0.6 };
    for (const t of down ? [p, q, p, q, p] : [q, p, q, p]) { const { x, y } = this.q(t); this.ops.push({ x, y, cmd: "stitch" }); }
    this.at = p;
  }
  /** Stitch a path, getting there first. `trim`: cut the thread before a jump (between separate parts). */
  path(pts: Pt[], trim: boolean) {
    if (pts.length < 2) return;
    const a = this.at;
    if (a && this.open && !trim && dist(a, pts[0]) <= 2) { for (const p of pts) this.stitch(p); return; }
    if (a) this.end(trim || dist(a, pts[0]) > 6);
    const { x, y } = this.q(pts[0]);
    this.ops.push({ x, y, cmd: "jump" });
    this.tie(pts[0], pts[1], true);
    for (const p of pts.slice(1)) this.stitch(p);
    this.open = true;
  }
  /** Lock the thread where it is, and cut it. */
  end(trim = true) {
    const a = this.at;
    // Tie off once: a second tie after a color change would put the new thread where the old one stopped.
    if (!a || !this.open) return;
    this.open = false;
    const { x, y } = this.q(a), back = this.ops.findLast((o) => o.cmd === "stitch" && (o.x !== x || o.y !== y));
    if (back) this.tie(a, { x: back.x / 10, y: back.y / 10 }, false);
    if (trim) this.ops.push({ x, y, cmd: "trim" });
  }
  color() { if (this.at) { this.end(true); const { x, y } = this.q(this.at); this.ops.push({ x, y, cmd: "color" }); } }
}

/**
 * The whole design. `fabric`: the garment's color, for a patch's border thread (the thread that stands out most on it).
 */
export function embroider(img: Img, palette: string[], size: SizeId, fabric = "#111111"): Design | null {
  const { threads, label } = pickThreads(img, palette);
  if (!threads.length) return null;
  const fit = fitSize(img.w, img.h, size), k = fit.w / img.w, gw = Math.ceil(fit.w / GRID), gh = Math.ceil(fit.h / GRID);
  const parts = regions(label, img.w, img.h, gw, gh, k);
  if (!parts.length) return null;
  const area = threads.map((_, t) => parts.filter((p) => p.thread === t).reduce((s, p) => s + p.cells, 0));
  // Big areas first, details on top; a thread with no region left is dropped.
  const order = threads.map((_, t) => t).filter((t) => area[t] > 0).sort((a, b) => area[b] - area[a]);
  const ox = -fit.w / 2, oy = -fit.h / 2, needle = new Needle(), used: string[] = [];
  const shift = (p: Pt) => ({ x: p.x + ox, y: p.y + oy });
  for (const t of order) {
    if (used.length) needle.color();
    used.push(threads[t]);
    const angle = (Math.PI / 4) * (used.length % 2 ? 1 : 3);
    let left = parts.filter((p) => p.thread === t);
    while (left.length) {
      // The nearest region next: shorter jumps.
      const here = needle.at ?? { x: ox, y: oy }, centre = (r: Region) => { let i = r.mask.indexOf(1); return shift({ x: (i % gw) * GRID, y: ((i / gw) | 0) * GRID }); };
      const r = left.reduce((best, c) => (dist(centre(c), here) < dist(centre(best), here) ? c : best));
      left = left.filter((c) => c !== r);
      const cell = (x: number, y: number) => { const i = Math.floor(x / GRID), j = Math.floor(y / GRID); return i >= 0 && j >= 0 && i < gw && j < gh && r.mask[j * gw + i] === 1; };
      const inset = (x: number, y: number) => cell(x, y) && cell(x + 0.5, y) && cell(x - 0.5, y) && cell(x, y + 0.5) && cell(x, y - 0.5);
      let first = true;
      const lay = (paths: Pt[][]) => {
        let rest = paths.map((p) => p.map(shift));
        while (rest.length) {
          const here = needle.at ?? rest[0][0];
          let best = 0, flip = false, bd = Infinity;
          rest.forEach((p, i) => { for (const [end, f] of [[p[0], false], [p[p.length - 1], true]] as const) { const d = dist(end, here); if (d < bd) { bd = d; best = i; flip = f; } } });
          const p = rest[best];
          rest = rest.filter((_, i) => i !== best);
          needle.path(flip ? [...p].reverse() : p, first);
          first = false;
        }
      };
      lay(fillPaths(inset, r.box, angle + Math.PI / 2, UNDER.gap, UNDER.len));
      lay(fillPaths(cell, r.box, angle, FILL.gap, FILL.len));
      const loops = traceMask(r.mask, gw, gh).map((l) => smooth(dense(simplify(l, 0.8), 2), 2).map((p) => shift({ x: p.x * GRID, y: p.y * GRID }))).filter((l) => l.length > 2);
      for (const l of loops) { needle.path(runAround(l, RUN, needle.at ?? l[0]), first); first = false; }
    }
  }
  if (SIZE[size].round) {
    // A satin border round the patch, last, in the thread that stands out most on the felt.
    const pal = used.length ? used : threads, ink = pal.reduce((a, b) => (contrast(b, fabric) > contrast(a, fabric) ? b : a));
    if (ink !== used[used.length - 1]) { needle.color(); used.push(ink); }
    const R = SIZE[size].w / 2, r0 = R - PATCH_BORDER, rm = (R + r0) / 2, n = Math.round((2 * Math.PI * rm) / (FILL.gap / 2)), ring = (r: number, m: number) => Array.from({ length: m + 1 }, (_, i) => ({ x: r * Math.cos((2 * Math.PI * i) / m), y: r * Math.sin((2 * Math.PI * i) / m) }));
    needle.path(ring(rm, Math.round((2 * Math.PI * rm) / RUN)), true);
    needle.path(ring(rm, n).map((p, i) => ({ x: (p.x * (i % 2 ? R : r0)) / rm, y: (p.y * (i % 2 ? R : r0)) / rm })), false);
  }
  needle.end(true);
  const ops = needle.ops;
  return { ops, threads: used, size, w: SIZE[size].round ? SIZE[size].w : fit.w, h: SIZE[size].round ? SIZE[size].h : fit.h, stitches: ops.filter((o) => o.cmd === "stitch").length, colorChanges: used.length - 1 };
}

export const runMinutes = (d: Design) => Math.max(1, Math.round(d.stitches / STITCHES_PER_MIN));

// ---- Tajima DST

/** One DST move (dx, dy in 0.1 mm, y up, each at most 121) as its three bytes, the balanced-ternary way. */
function record(dx: number, dy: number, flag: "stitch" | "jump" | "color"): number[] {
  let x = dx, y = dy, b0 = 0, b1 = 0, b2 = 0x03;
  const bit = (v: number, w: number, pos: number, neg: number, set: (m: number) => void) => {
    if (v > (w - 1) / 2) { set(pos); return v - w; }
    if (v < -(w - 1) / 2) { set(neg); return v + w; }
    return v;
  };
  const in0 = (m: number) => (b0 |= m), in1 = (m: number) => (b1 |= m), in2 = (m: number) => (b2 |= m);
  x = bit(x, 81, 0x04, 0x08, in2); y = bit(y, 81, 0x20, 0x10, in2);
  x = bit(x, 27, 0x04, 0x08, in1); y = bit(y, 27, 0x20, 0x10, in1);
  x = bit(x, 9, 0x04, 0x08, in0); y = bit(y, 9, 0x20, 0x10, in0);
  x = bit(x, 3, 0x01, 0x02, in1); y = bit(y, 3, 0x80, 0x40, in1);
  x = bit(x, 1, 0x01, 0x02, in0); y = bit(y, 1, 0x80, 0x40, in0);
  if (flag === "jump") b2 |= 0x80;
  if (flag === "color") b2 |= 0xc0;
  return [b0, b1, b2];
}

/**
 * The design as a Tajima .DST file: a 512-byte header, then one 3-byte record per move in 0.1 mm. A move longer than
 * 12.1 mm is split; a trim is three small jumps that end where they began (how DST machines read a trim); the file ends
 * with 00 00 F3. ST counts the records before the end.
 */
export function dst(d: Design, label: string): Uint8Array {
  const out: number[] = [];
  let cx = 0, cy = 0, x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  // One record, a move in the design's own frame (y down); DST's y runs up.
  const rec = (dx: number, dy: number, flag: "stitch" | "jump" | "color") => {
    out.push(...record(dx, -dy, flag));
    cx += dx; cy += dy;
    x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, -cy); y1 = Math.max(y1, -cy);
  };
  const go = (x: number, y: number, flag: "stitch" | "jump") => {
    const sx = cx, sy = cy, dx = x - sx, dy = y - sy, n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 121));
    for (let i = 1; i <= n; i++) rec(sx + Math.round((dx * i) / n) - cx, sy + Math.round((dy * i) / n) - cy, flag);
  };
  for (const o of d.ops) {
    if (o.cmd === "stitch" || o.cmd === "jump") go(o.x, o.y, o.cmd);
    else if (o.cmd === "trim") { rec(2, 2, "jump"); rec(-4, -4, "jump"); rec(2, 2, "jump"); }
    else rec(0, 0, "color");
  }
  const count = out.length / 3;
  out.push(0, 0, 0xf3);
  const n5 = (v: number) => String(v).padStart(5, " "), sign = (v: number) => `${v < 0 ? "-" : "+"}${n5(Math.abs(v))}`;
  const name = label.replace(/[^\x20-\x7e]/g, "").slice(0, 16).padEnd(16, " ");
  const head = [`LA:${name}`, `ST:${String(count).padStart(7, " ")}`, `CO:${String(d.colorChanges).padStart(3, " ")}`, `+X:${n5(x1)}`, `-X:${n5(-x0)}`, `+Y:${n5(y1)}`, `-Y:${n5(-y0)}`, `AX:${sign(cx)}`, `AY:${sign(-cy)}`, `MX:${sign(0)}`, `MY:${sign(0)}`, `PD:******`].map((l) => `${l}\r`).join("") + "\x1a";
  const file = new Uint8Array(512 + out.length).fill(0x20, 0, 512);
  for (let i = 0; i < head.length; i++) file[i] = head.charCodeAt(i);
  file.set(out, 512);
  return file;
}

// ---- share link

type Look = { size: SizeId };
/** A ready-made kit by its id, or an own kit packed after the # in /play's format. */
export function embroiderLink(origin: string, look: Look, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams({ size: look.size });
  if ("packed" in kit) return `${origin}/embroider?${q}#${kit.packed}`;
  q.set("kit", kit.id);
  return `${origin}/embroider?${q}`;
}

export function readEmbroiderLink(search: string, hash: string): Look & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), size = q.get("size") as SizeId, packed = hash.replace(/^#/, "");
  return { size: SIZES.includes(size) ? size : "cap", kit: q.get("kit") || null, packed: packed.length > 1 ? packed : null };
}
