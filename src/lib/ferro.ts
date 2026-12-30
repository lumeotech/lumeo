import type { Mark } from "./logo-mark.ts";
import { contrast, hexToRgb } from "./color.ts";

/**
 * Magnetic liquid. A pool of ferrofluid over a magnet in the shape of a logo: where the field is strong enough the flat
 * surface breaks into spikes, and the liquid leaves the rest of the tray to gather over the logo. Lengths are in the
 * logo's longer side, x right and y down as in the mark, times in seconds. Pure, no browser.
 */
export const SIZES = { fine: 0.062, medium: 0.086, bold: 0.12 } as const;
export type Size = keyof typeof SIZES;
export const LIQUIDS = ["black", "chrome", "brand"] as const;
export type Liquid = (typeof LIQUIDS)[number];
/** A magnet held over the liquid. `pull` 0 to 1. */
export type Hand = { x: number; y: number; pull: number };
/** `on` is how far up the magnet under the tray is turned, 0 to 1. `strength` scales the spikes, 1 is normal. */
export type Drive = { on: number; strength?: number; hand?: Hand | null };
export type Spike = { x: number; y: number; /** Its reach and its full height. */ r: number; h: number; field: number; lag: number; a: number; va: number; lx: number; ly: number; vx: number; vy: number };

export const HZ = 60;
const DT = 1 / HZ, AROUND = 0.2, COARSE = 128, LAG = 24, TAU = Math.PI * 2;
/** Below this field the surface stays flat: the threshold of the normal-field instability. */
export const CRITICAL = 0.62;
/** How round the liquid's rim stands on the tray. */
export const RIM = 0.008;
const sat = (v: number) => Math.min(1, Math.max(0, v)), smooth = (v: number) => { const k = sat(v); return k * k * (3 - 2 * k); };

/** Signed distance to the logo's outline, blended between cells and continued past the mark's own square. */
function distance(m: Mark, u: number, v: number): number {
  const edge = 0.62, a = Math.max(-edge, Math.min(edge, u)), b = Math.max(-edge, Math.min(edge, v)), x = (a * 0.8 + 0.5) * m.n - 0.5, y = (b * 0.8 + 0.5) * m.n - 0.5, p = Math.floor(x), q = Math.floor(y), i = q * m.n + p, s = x - p, t = y - q, f = m.field;
  return (f[i] * (1 - s) + f[i + 1] * s) * (1 - t) + (f[i + m.n] * (1 - s) + f[i + m.n + 1] * s) * t + Math.hypot(u - a, v - b);
}
/** The magnet's field at the surface, 0 to 1: strongest in the middle of a stroke, under the threshold as soon as it is outside. */
export const fieldAt = (d: number, spacing: number) => (d < 0 ? 0.8 + 0.2 * smooth(-d / (1.4 * spacing)) : 0.8 * Math.exp(-d / (0.2 * spacing)));
/** How tall a spike a field makes, 0 to 1. */
export const riseOf = (field: number) => Math.sqrt(Math.max(0, field * field - CRITICAL * CRITICAL) / (1 - CRITICAL * CRITICAL));
/** How thick the liquid stands where its level is `v`: a rounded rim, nothing below zero. */
export const thickness = (v: number) => (v > 0 ? Math.sqrt(v * v + 2 * v * RIM) : 0);

/** Where the spikes stand: a hexagonal lattice, pushed apart until its outer row follows the outline, closer together there. */
function lattice(m: Mark, s: number): { x: number; y: number; depth: number }[] {
  const inset = 0.36 * s, want = (d: number) => s * (0.74 + 0.26 * sat(-d / (1.7 * s))), at = (x: number, y: number) => distance(m, x, y);
  let pts: { x: number; y: number }[] = [];
  for (let j = Math.ceil(-0.52 / (s * 0.75)); j * s * 0.75 < 0.52; j++) for (let i = Math.floor(-0.52 / (s * 0.866)); i * s * 0.866 < 0.52; i++) { const x = (i + (j & 1) / 2) * s * 0.866, y = j * s * 0.75; if (at(x, y) < 0) pts.push({ x, y }); }
  const cell = s, key = (x: number, y: number) => Math.floor((x + 1) / cell) * 4096 + Math.floor((y + 1) / cell);
  const near = (list: typeof pts) => { const g = new Map<number, number[]>(); list.forEach((p, i) => { const k = key(p.x, p.y); g.get(k)?.push(i) ?? g.set(k, [i]); }); return (x: number, y: number) => { const out: number[] = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = g.get(key(x + a * cell, y + b * cell)); if (c) out.push(...c); } return out; }; };
  const settle = (rounds: number) => {
    for (let n = 0; n < rounds; n++) {
      const around = near(pts);
      pts = pts.map((p, i) => {
        const w = want(at(p.x, p.y));
        let x = p.x, y = p.y;
        for (const j of around(p.x, p.y)) { if (j === i) continue; const dx = p.x - pts[j].x, dy = p.y - pts[j].y, r = Math.hypot(dx, dy) || 1e-6; if (r < w) { x += (dx / r) * (w - r) * 0.3; y += (dy / r) * (w - r) * 0.3; } }
        for (let k = 0; k < 3; k++) { const d = at(x, y) + inset; if (d <= 0) break; const e = 0.004, gx = (at(x + e, y) - at(x - e, y)) / (2 * e), gy = (at(x, y + e) - at(x, y - e)) / (2 * e); x -= gx * d * 0.6; y -= gy * d * 0.6; }
        return { x, y };
      });
    }
  };
  settle(40);
  // Gaps the pushing left, then the ones that ended up on top of each other.
  { const around = near(pts), fresh: typeof pts = []; for (let y = -0.52; y < 0.52; y += s / 3) for (let x = -0.52; x < 0.52; x += s / 3) { const d = at(x, y); if (d > -inset * 0.5) continue; const w = want(d) * 0.92; if (around(x, y).every((j) => Math.hypot(pts[j].x - x, pts[j].y - y) > w) && fresh.every((p) => Math.hypot(p.x - x, p.y - y) > w)) fresh.push({ x, y }); } pts.push(...fresh); }
  settle(30);
  const kept: { x: number; y: number; depth: number }[] = [];
  for (const p of pts) { const d = at(p.x, p.y); if (d < 0 && kept.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > 0.58 * want(d))) kept.push({ ...p, depth: -d }); }
  return kept;
}

export type Pool = ReturnType<typeof poolOf>;
export function poolOf(m: Mark, size: Size = "medium", grid = 512) {
  const spacing = Math.max(0.026, Math.min(SIZES[size], m.stroke * 1.05)), half = 0.5 + AROUND + 0.06;
  const spikes: Spike[] = lattice(m, spacing).map((p, i) => {
    const field = fieldAt(-p.depth, spacing), big = 0.72 + 0.28 * smooth(p.depth / (1.5 * spacing));
    return { x: p.x, y: p.y, r: spacing * 0.98 * big, h: spacing * 2.6 * big, field, lag: Math.min(LAG - 1, Math.round(Math.hypot(p.x, p.y) * 14 + ((i * 0.618) % 1) * 5)), a: 0, va: 0, lx: 0, ly: 0, vx: 0, vy: 0 };
  });
  const px = m.w / 2 + AROUND - 0.13, py = m.h / 2 + AROUND - 0.13, meshes = new Map<number, ReturnType<typeof meshOf>>();
  /** What the magnet does to the level, on a grid of n × n: a raised bed inside the logo, a steady slope towards it outside. */
  function meshOf(n: number) {
    const cells = n * n, dx = (2 * half) / n, bed: Float32Array = new Float32Array(cells), away: Float32Array = new Float32Array(cells), wall: Float32Array = new Float32Array(cells), level: Float32Array = new Float32Array(cells), still: Float32Array = new Float32Array(cells);
    for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) {
      const x = (k + 0.5) * dx - half, y = (j + 0.5) * dx - half, d = distance(m, x, y), q = Math.hypot(Math.max(0, Math.abs(x) - px), Math.max(0, Math.abs(y) - py));
      bed[i] = d < 0 ? 0.3 * spacing * (1 - Math.exp(d / (0.3 * spacing))) : 0; away[i] = Math.min(0.5, Math.max(0, d)) * 1.5; wall[i] = 9 * Math.max(0, q - 0.06) ** 2;
    }
    // The field has no corners, and neither may the liquid.
    const soft = Math.max(1, Math.round((0.05 * spacing) / dx));
    for (let i = 0; i < 2; i++) { blur(bed, n, soft); blur(away, n, soft); }
    return { n, cells, dx, bed, away, wall, level, still, up: spline(COARSE, n), rows: new Float32Array(n * COARSE) as Float32Array };
  }
  let now = meshOf(grid);
  meshes.set(grid, now);

  const wave: Float32Array = new Float32Array(COARSE * COARSE), speed: Float32Array = new Float32Array(COARSE * COARSE), push: Float32Array = new Float32Array(COARSE * COARSE), past: number[] = Array(LAG).fill(0);
  let gather = 0, vGather = 0, power = 0, hand: Hand = { x: 0, y: 0, pull: 0 }, base = 0, stir = 0, volume = 0;

  function step({ on, strength = 1, hand: to = null }: Drive) {
    power += (sat(on) - power) * 0.22; past.unshift(power); past.length = LAG;
    const w = TAU * 0.95;
    vGather += (w * w * (power - gather) - 2 * 0.72 * w * vGather) * DT; gather += vGather * DT;
    // The hand magnet has weight: it trails the pointer a little.
    hand = to ? { x: hand.pull < 0.02 ? to.x : hand.x + (to.x - hand.x) * 0.35, y: hand.pull < 0.02 ? to.y : hand.y + (to.y - hand.y) * 0.35, pull: hand.pull + (to.pull - hand.pull) * 0.12 } : { ...hand, pull: hand.pull * 0.9 };
    stir = 0;
    for (const s of spikes) {
      const dxh = hand.x - s.x, dyh = hand.y - s.y, r = Math.hypot(dxh, dyh), g = hand.pull * Math.exp(-(r * r) / 0.075), late = past[s.lag];
      const aim = s.h * riseOf(Math.min(1.1, s.field * late * (0.9 + 0.1 * strength))) * strength * (1 + 0.75 * g) * (1 - 0.18 * hand.pull * (1 - g)), f = TAU * (late > 0.5 ? 2.7 : 2.1), lean = (0.95 * s.r * g * sat(s.a / s.h)) / (r + 0.06);
      s.va += (f * f * (aim - s.a) - 2 * (late > 0.5 ? 0.3 : 0.5) * f * s.va) * DT; s.a += s.va * DT;
      if (s.a < 0) { s.a = 0; s.va *= -0.2; }
      const k = TAU * 3.2; s.vx += (k * k * (dxh * lean - s.lx) - 2 * 0.32 * k * s.vx) * DT; s.vy += (k * k * (dyh * lean - s.ly) - 2 * 0.32 * k * s.vy) * DT; s.lx += s.vx * DT; s.ly += s.vy * DT;
      const c = Math.floor(((s.y + half) / (2 * half)) * COARSE) * COARSE + Math.floor(((s.x + half) / (2 * half)) * COARSE);
      speed[c] -= s.va * 0.11 * (spacing / 0.086); stir = Math.max(stir, Math.abs(s.va), Math.abs(s.vx), Math.abs(s.vy), Math.abs(aim - s.a));
    }
    // A mirror shows waves far too low to see on their own.
    stir = Math.max(stir, ripple() * 20, Math.abs(vGather), Math.abs(power - gather) * 0.1, Math.abs(power - sat(on)) * 0.1, hand.pull * (to ? Math.hypot(to.x - hand.x, to.y - hand.y) : 1));
  }
  /** Small waves running over what is still a mirror. */
  function ripple() {
    const N = COARSE, c = (0.34 * DT) / ((2 * half) / N), k = c * c;
    let mean = 0, high = 0;
    // The liquid is thick: short waves die at once, long ones run a little.
    for (let i = 0; i < wave.length; i++) push[i] = k * wave[i] + 0.12 * speed[i];
    for (let y = 0; y < N; y++) for (let x = 0, i = y * N; x < N; x++, i++) speed[i] = (speed[i] + push[y ? i - N : i] + push[y < N - 1 ? i + N : i] + push[x ? i - 1 : i] + push[x < N - 1 ? i + 1 : i] - 4 * push[i] - 0.004 * wave[i]) * 0.93;
    for (let i = 0; i < wave.length; i++) { wave[i] += speed[i]; mean += wave[i]; }
    mean /= wave.length;
    for (let i = 0; i < wave.length; i++) { wave[i] = Math.max(-0.02, Math.min(0.02, (wave[i] - mean) * 0.985)); high = Math.max(high, Math.abs(wave[i])); }
    return high;
  }
  /** The level of the liquid over the tray at every cell, row by row from the top. Below zero the tray is dry; `thickness` turns it into height. */
  function surface(): Float32Array {
    lay(); fill();
    const { cells, level, still } = now;
    for (let i = 0; i < cells; i++) level[i] = still[i] + base;
    return level;
  }
  function lay() {
    const { n, bed, away, wall, still, up, rows } = now, g = Math.max(0, gather), pull = 1.05 * g ** 3, N = COARSE;
    for (let y = 0; y < N; y++) for (let x = 0; x < n; x++) { const a = up.at[x], b = x * 4; let v = 0; for (let t = 0; t < 4; t++) v += up.w[b + t] * wave[y * N + Math.max(0, Math.min(N - 1, a + t))]; rows[y * n + x] = v; }
    for (let y = 0, i = 0; y < n; y++) {
      const a = up.at[y], r = [0, 1, 2, 3].map((t) => Math.max(0, Math.min(N - 1, a + t)) * n), [w0, w1, w2, w3] = up.w.subarray(y * 4, y * 4 + 4);
      for (let x = 0; x < n; x++, i++) still[i] = g * bed[i] - pull * away[i] - wall[i] + w0 * rows[r[0] + x] + w1 * rows[r[1] + x] + w2 * rows[r[2] + x] + w3 * rows[r[3] + x];
    }
    if (hand.pull > 0.01) each(hand.x, hand.y, 0.4, (i, q) => { still[i] += 0.03 * hand.pull * Math.exp(-q / 0.02) * (1 - q / 0.16) ** 2; });
    for (const s of spikes) {
      if (s.a < 1e-5) continue;
      const tip = 0.055 * s.r, reach = s.r, lean = Math.hypot(s.lx, s.ly);
      each(s.x, s.y, reach + lean, (i, _, x, y) => {
        // Leaning moves the tip and leaves the foot where it is.
        const r0 = Math.hypot(x, y), k = Math.max(0, 1 - r0 / (reach + lean)), a = x - s.lx * k, b = y - s.ly * k, r = Math.sqrt(a * a + b * b + tip * tip) - tip;
        if (r < reach) { const v = 1 - r / reach; still[i] += s.a * v * v * (0.62 + 0.38 * v); }
      });
    }
  }
  /** Raises or lowers all of it until there is as much liquid as was poured in. */
  function fill() {
    const { cells, dx, still } = now;
    for (let k = 0; k < 12; k++) {
      let v = 0, slope = 0;
      for (let i = 0; i < cells; i++) { const h = still[i] + base; if (h > 0) { const t = Math.sqrt(h * h + 2 * h * RIM); v += t; slope += Math.min(20, (h + RIM) / t); } }
      const off = v * dx * dx - volume;
      if (Math.abs(off) < volume * 0.002) break;
      base -= Math.max(-0.03, Math.min(0.03, off / Math.max(slope * dx * dx, 0.02)));
    }
  }
  function each(x: number, y: number, r: number, f: (i: number, q: number, x: number, y: number) => void) {
    const { n, dx } = now, a = Math.max(0, Math.floor((x - r + half) / dx)), b = Math.min(n - 1, Math.ceil((x + r + half) / dx)), c = Math.max(0, Math.floor((y - r + half) / dx)), d = Math.min(n - 1, Math.ceil((y + r + half) / dx));
    for (let j = c; j <= d; j++) for (let k = a; k <= b; k++) { const u = (k + 0.5) * dx - half - x, v = (j + 0.5) * dx - half - y, q = u * u + v * v; if (q < r * r) f(j * n + k, q, u, v); }
  }
  // As much liquid as fills the logo right up to its outline when the magnet is on.
  gather = 1; for (const s of spikes) s.a = s.h * riseOf(s.field);
  lay(); for (const v of now.still) volume += thickness(v) * now.dx * now.dx;
  gather = 0; base = 0.015; for (const s of spikes) s.a = 0;
  return {
    half, spacing, spikes, volume, step, surface,
    get n() { return now.n; },
    /** Carries on with the same liquid on a coarser or finer grid. */
    mesh(n: number) { now = meshes.get(n) ?? meshOf(n); meshes.set(n, now); },
    /** How far the flat pool reaches each way. */
    wide: m.w / 2 + AROUND, deep: m.h / 2 + AROUND,
    /** Nothing moves any more. */
    get calm() { return stir < 0.0008; },
    get hand() { return hand; },
    /** The highest the liquid can get. */
    top: Math.max(...spikes.map((s) => s.h), spacing) * 2.2 + spacing,
  };
}

function blur(f: Float32Array, n: number, r: number) {
  const line: Float32Array = new Float32Array(n), w = 2 * r + 1;
  for (const [along, across] of [[1, n], [n, 1]]) for (let j = 0; j < n; j++) {
    const o = j * across; let sum = 0;
    for (let k = -r; k <= r; k++) sum += f[o + Math.max(0, k) * along];
    for (let i = 0; i < n; i++) { line[i] = sum / w; sum += f[o + Math.min(n - 1, i + r + 1) * along] - f[o + Math.max(0, i - r) * along]; }
    for (let i = 0; i < n; i++) f[o + i * along] = line[i];
  }
}
/** Weights that read a coarse row smoothly (cubic) at `n` places. */
function spline(from: number, n: number) {
  const at = new Int32Array(n), w: Float32Array = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const p = ((i + 0.5) * from) / n - 0.5, b = Math.floor(p), t = p - b; at[i] = b - 1; w.set([(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], i * 4); }
  return { at, w };
}

export type Setup = { size: Size; liquid: Liquid; strength: number };
export function ferroLink(origin: string, kit: { id: string } | { packed: string }, s: Setup): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), ...(s.size === "medium" ? {} : { spikes: s.size }), ...(s.liquid === "black" ? {} : { liquid: s.liquid }), ...(s.strength === 1 ? {} : { pull: String(Math.round(s.strength * 100)) }) }).toString();
  return `${origin}/ferro${q ? `?${q}` : ""}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readFerroLink(search: string, hash: string): Setup & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), size = q.get("spikes") as Size, liquid = q.get("liquid") as Liquid, pull = Number(q.get("pull") ?? 100);
  return { kit: q.get("kit"), packed: hash.replace(/^#/, "") || null, size: Object.hasOwn(SIZES, size) ? size : "medium", liquid: LIQUIDS.includes(liquid) ? liquid : "black", strength: Number.isFinite(pull) ? Math.min(1.4, Math.max(0.6, pull / 100)) : 1 };
}

const vivid = (c: string) => { const rgb = hexToRgb(c); return Math.max(...rgb) - Math.min(...rgb); };
/** The tray, the brand liquid and the two colored lights, all from the brand's own colors. */
export function colorsOf(colors: string[], liquid: Liquid): { tray: string; ink: string; glow: [string, string] } {
  const list = [...new Set(colors)].sort((a, b) => vivid(b) - vivid(a)), lit = list.filter((c) => vivid(c) > 40), ink = lit[0] ?? "#2A2E36", dark = "#0B0C0E";
  const tray = liquid === "black" ? list.find((c) => contrast(c, dark) >= 2.6) ?? "#E9EBEE" : liquid === "chrome" ? lit.find((c) => contrast(c, "#FFFFFF") >= 2) ?? "#16181D" : list.find((c) => contrast(c, ink) >= 1.7) ?? (contrast("#F1F2F4", ink) >= 1.7 ? "#F1F2F4" : "#16181D");
  const rest = lit.filter((c) => c !== tray), one = rest[0] ?? "#FFFFFF";
  return { tray, ink, glow: [one, rest[1] ?? (one === "#FFFFFF" ? "#DFE6F2" : "#FFFFFF")] };
}
