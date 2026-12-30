import { labelAt, type Mark } from "./logo-mark.ts";
import { trace } from "./morph.ts";
import { simplify } from "./neon.ts";

/**
 * /gears: a logo cut across a set of real gears. One module everywhere, involute teeth, every pair that touches meshes at
 * exactly the sum of its pitch radii, and the pairs that touch form a tree: nothing can lock. A gear with z teeth turns
 * crank teeth / z times for one turn of the crank, so the logo is whole again after the least common multiple of those
 * fractions' lower halves, and at no whole turn before it. Pure, no browser.
 *
 * Units: the logo's longer side is 1, its middle is (0, 0), y up. Angles in radians, counterclockwise.
 */
export type Gear = {
  x: number; y: number; teeth: number;
  /** Pitch radius: the module times half the teeth. */
  r: number;
  /** Where the middle of a tooth points while the logo is whole. */
  phase: number;
  /** Turns for one turn of the crank, as a fraction with its sign: neighbours turn opposite ways. */
  turn: [number, number];
  /** The gear that drives it, -1 for the crank's own. */
  by: number;
};
/** `gears[0]` carries the crank and no logo; `turns` is how many turns of it make the logo whole again. */
export type Train = { gears: Gear[]; module: number; turns: number; /** How much of the logo the gears carry, 0 to 1. The wall behind shows the rest. */ cover: number };
export type Wish = { count: number; turns?: number; /** Which side the crank sits on, radians. */ crank?: number; seed?: number };

export const COUNTS = [5, 12] as const, TURNS = [3, 12] as const;
/** Tooth height over and under the pitch circle, the play in a mesh and the gap between gears that don't touch, in modules. */
export const TOOTH = { over: 1, under: 1.25, play: 0.05, gap: 0.5 } as const;
/** The rim of bare metal inside the teeth, in modules: the logo starts there. */
export const RIM = 0.65;
const TAU = Math.PI * 2, PRESSURE = (20 * Math.PI) / 180, inv = (a: number) => Math.tan(a) - a;
export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
export const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;
export const tip = (g: Gear, m: number) => g.r + TOOTH.over * m;
export const root = (g: Gear, m: number) => g.r - TOOTH.under * m;
export const face = (g: Gear, m: number) => root(g, m) - RIM * m;

/** Half the angle a tooth takes at radius `at`: an involute of the base circle, straight down below it. */
export function halfTooth(teeth: number, m: number, at: number): number {
  const r = (m * teeth) / 2, base = r * Math.cos(PRESSURE);
  return Math.PI / (2 * teeth) - (TOOTH.play * m) / (2 * r) + inv(PRESSURE) - (at > base ? inv(Math.acos(base / at)) : 0);
}

/** Below zero inside the gear's outline, about the distance to it. `x`, `y` from its middle, `angle` where a tooth points. */
export function outside(g: Gear, m: number, x: number, y: number, angle: number): number {
  const at = Math.hypot(x, y), pitch = TAU / g.teeth, a = Math.atan2(y, x) - angle, off = Math.abs(a - Math.round(a / pitch) * pitch);
  return Math.min(at - root(g, m), Math.max(at - tip(g, m), (off - halfTooth(g.teeth, m, Math.max(at, root(g, m)))) * at));
}

/** The outline of one gear around (0, 0), counterclockwise, a tooth in the middle of the first `1 / teeth` pointing at angle 0. */
export function outline(teeth: number, m: number, steps = 6): [number, number][] {
  const r = (m * teeth) / 2, lo = r - TOOTH.under * m, hi = r + TOOTH.over * m, out: [number, number][] = [], round = 0.22 * m;
  const put = (at: number, a: number) => { out.push([at * Math.cos(a), at * Math.sin(a)]); };
  for (let i = 0; i < teeth; i++) {
    const mid = (i * TAU) / teeth, foot = halfTooth(teeth, m, lo), next = mid + TAU / teeth;
    // The corner at the foot is rounded, as a cutter leaves it.
    const corner = (c: number, s: 1 | -1) => [0, 0.25, 0.5, 0.75, 1].map((t) => { const q = s > 0 ? t : 1 - t; return [lo + round * q * q, c + (s * -1 * round * (1 - q) ** 2) / lo] as const; });
    for (const [at, a] of corner(mid - foot, 1)) put(at, a);
    for (let k = 1; k <= steps; k++) { const at = lo + round + ((hi - lo - round) * k) / steps; put(at, mid - halfTooth(teeth, m, at)); }
    for (let k = steps; k >= 1; k--) { const at = lo + round + ((hi - lo - round) * k) / steps; put(at, mid + halfTooth(teeth, m, at)); }
    for (const [at, a] of corner(mid + foot, -1)) put(at, a);
    const from = mid + foot + round / lo, to = next - foot - round / lo;
    for (let k = 1; k < 3; k++) put(lo, from + ((to - from) * k) / 3);
  }
  return out;
}

/** How far a gear has turned after `turns` of the crank. */
export const angleOf = (g: Gear, turns: number) => ((turns * g.turn[0]) / g.turn[1]) * TAU;
/** How many turns until every gear is back: the least common multiple of the fractions' lower halves. */
export const turnsOf = (gears: Pick<Gear, "turn">[]) => gears.reduce((n, g) => lcm(n, g.turn[1]), 1);

/** The logo's color a point of the wall shows after `turns`, -1 for none: on a gear, what was printed there before it turned. */
export function shows(t: Train, mark: Mark, turns: number, x: number, y: number): number {
  for (const g of t.gears) {
    const u = x - g.x, v = y - g.y;
    if (Math.hypot(u, v) > face(g, t.module)) continue;
    const a = -angleOf(g, turns), c = Math.cos(a), s = Math.sin(a);
    return labelAt(mark, g.x + c * u - s * v, -(g.y + s * u + c * v));
  }
  return labelAt(mark, x, -y);
}
/** How much of the picture is wrong after `turns`, 0 to 1 of what the logo covers. */
export function broken(t: Train, mark: Mark, turns: number, step = 0.02): number {
  let wrong = 0, all = 0;
  for (let y = -mark.h / 2; y <= mark.h / 2; y += step) for (let x = -mark.w / 2; x <= mark.w / 2; x += step) {
    const real = labelAt(mark, x, -y), now = shows(t, mark, turns, x, y);
    all += +(real >= 0); wrong += +(real !== now);
  }
  return all ? wrong / all : 0;
}

/** Crank gears worth trying, and for each number of turns the tooth counts that come back in it. */
const CRANKS = [24, 28, 30, 32, 36, 40, 42, 48];
const SETS = CRANKS.flatMap((crank) => Array.from({ length: TURNS[1] - TURNS[0] + 1 }, (_, i) => i + TURNS[0]).map((turns) => ({ crank, turns, sizes: Array.from({ length: 43 }, (_, i) => i + 18).filter((z) => turns % (z / gcd(crank, z)) === 0) })))
  .filter(({ sizes, turns, crank }) => sizes.length >= 4 && sizes[sizes.length - 1] >= sizes[0] * 2 && sizes.reduce((n, z) => lcm(n, z / gcd(crank, z)), 1) === turns);

type Disc = { x: number; y: number; r: number; z: number; to: number };

/** Packs `count` gears over the logo and hangs the crank's gear next to them. Null when no try gives a logo that breaks. */
export function gearsOf(mark: Mark, wish: Wish): Train | null {
  const work = packing(mark, wish);
  for (;;) { const step = work.next(); if (step.done) return step.value; }
}
/** The same work in steps of a few milliseconds, so a page can stay awake through it. */
export function* packing(mark: Mark, wish: Wish): Generator<void, Train | null> {
  const count = Math.min(COUNTS[1], Math.max(COUNTS[0], Math.round(wish.count))), sets = SETS.filter((s) => !wish.turns || s.turns === wish.turns);
  let seed = (wish.seed ?? 1) * 2654435761 >>> 0;
  const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const points: { x: number; y: number; w: number }[] = [], side = 24, step = 1 / side;
  let ink = 0;
  for (let y = -mark.h / 2 + step / 2; y < mark.h / 2; y += step) for (let x = -mark.w / 2 + step / 2; x < mark.w / 2; x += step) { const on = labelAt(mark, x, -y) >= 0; ink += +on; points.push({ x, y, w: on ? 1 : 0.3 }); }
  if (!ink || !sets.length) return null;
  const all = points.reduce((n, p) => n + p.w, 0), most = 1.32 * Math.sqrt((mark.w * mark.h) / (Math.PI * count));
  const tries: { score: number; train: Train }[] = [];
  for (let n = 0; n < 220; n++) {
    yield;
    const set = sets[Math.floor(rnd() * sets.length)], big = set.sizes[set.sizes.length - 1], m = (2 * most * (0.82 + 0.3 * rnd())) / big, clear = (2 * TOOTH.over + TOOTH.gap) * m;
    const placed: Disc[] = [], free = points.map(() => true);
    let open = points;
    const inside = (r: number) => r - (TOOTH.under + RIM) * m;
    const gain = (x: number, y: number, r: number) => { let s = 0; const q = inside(r) ** 2; for (const p of open) { const a = p.x - x, b = p.y - y; if (a * a + b * b < q) s += p.w; } return s; };
    const put = (d: Disc) => { placed.push(d); const q = inside(d.r) ** 2; points.forEach((p, i) => { if ((p.x - d.x) ** 2 + (p.y - d.y) ** 2 < q) free[i] = false; }); open = points.filter((_, i) => free[i]); };
    const fits = (x: number, y: number, r: number, but: number) => placed.every((q, k) => k === but || Math.hypot(q.x - x, q.y - y) >= q.r + r + clear - 1e-9);
    { const z = set.sizes[Math.floor(rnd() * set.sizes.length)], p = points[Math.floor(rnd() * points.length)]; put({ x: p.x * 0.8, y: p.y * 0.8, r: (z * m) / 2, z, to: -1 }); }
    while (placed.length < count) {
      const best: { s: number; d: Disc }[] = [];
      for (const z of set.sizes) {
        const r = (z * m) / 2;
        placed.forEach((p, i) => {
          const R = p.r + r, at: number[] = [rnd() * TAU, rnd() * TAU, rnd() * TAU];
          // Next to one gear and as close as it may come to another: that packs tightest.
          placed.forEach((q, k) => { if (k === i) return; const D = Math.hypot(q.x - p.x, q.y - p.y), S = q.r + r + clear, c = (R * R + D * D - S * S) / (2 * R * D); if (Math.abs(c) <= 1) { const a = Math.atan2(q.y - p.y, q.x - p.x), b = Math.acos(c) + 1e-7; at.push(a + b, a - b); } });
          for (const a of at) {
            const x = p.x + R * Math.cos(a), y = p.y + R * Math.sin(a);
            if (Math.abs(x) > mark.w / 2 + r * 0.4 || Math.abs(y) > mark.h / 2 + r * 0.4 || !fits(x, y, r, i)) continue;
            best.push({ s: gain(x, y, r) - all * r * r * 0.6, d: { x, y, r, z, to: i } });
          }
        });
      }
      if (!best.length) break;
      best.sort((a, b) => b.s - a.s);
      put(best[Math.min(best.length - 1, Math.floor(rnd() ** 2 * 3))].d);
    }
    if (placed.length < count) continue;
    const got = points.reduce((s, p, i) => s + (free[i] ? 0 : p.w), 0) / all, r = (set.crank * m) / 2, way = wish.crank ?? -0.6;
    let crank: { s: number; d: Disc } | null = null;
    placed.forEach((p, i) => { for (let k = 0; k < 90; k++) { const a = (k / 90) * TAU, x = p.x + (p.r + r) * Math.cos(a), y = p.y + (p.r + r) * Math.sin(a); if (!fits(x, y, r, i)) continue; const s = x * Math.cos(way) + y * Math.sin(way) - 0.8 * Math.abs(y * Math.cos(way) - x * Math.sin(way)) - gain(x, y, r); if (!crank || s > crank.s) crank = { s, d: { x, y, r, z: set.crank, to: i } }; } });
    if (!crank) continue;
    const train = drive((crank as { d: Disc }).d, placed, m);
    if (train.turns !== set.turns) continue;
    train.cover = points.reduce((s, p, i) => s + (p.w === 1 && !free[i] ? 1 : 0), 0) / ink;
    tries.push({ score: got, train });
  }
  tries.sort((a, b) => b.score - a.score);
  // Every whole turn on the way has to look broken: a gear with nothing but one color on it proves nothing by being off.
  for (const { train } of tries) {
    yield;
    if (Array.from({ length: train.turns - 1 }, (_, k) => k + 1).every((n) => broken(train, mark, n, 0.04) > 0.12)) return train;
  }
  return null;
}

/** Sets the packed discs going from the crank: who drives whom, which way, how fast, and where the teeth stand. */
function drive(crank: Disc, placed: Disc[], m: number): Train {
  const discs = [crank, ...placed], links = [[0, crank.to + 1], ...placed.flatMap((d, i) => (d.to < 0 ? [] : [[i + 1, d.to + 1]]))], gears: Gear[] = [], index = new Map<number, number>();
  const queue: [number, number][] = [[0, -1]];
  for (const [i, by] of queue) {
    const d = discs[i], g: Gear = { x: d.x, y: d.y, teeth: d.z, r: d.r, phase: 0, turn: [1, 1], by: by < 0 ? -1 : index.get(by)! };
    if (g.by >= 0) {
      const p = gears[g.by], f = Math.atan2(g.y - p.y, g.x - p.x), k = gcd(crank.z, d.z);
      g.turn = [(-Math.sign(p.turn[0]) * crank.z) / k, d.z / k];
      // A tooth of the one stands in a gap of the other on the line between them.
      g.phase = f + Math.PI - ((0.5 - ((f - p.phase) * p.teeth) / TAU) * TAU) / d.z;
    }
    index.set(i, gears.length); gears.push(g);
    for (const [a, b] of links) { const j = a === i ? b : b === i ? a : -1; if (j >= 0 && j !== by) queue.push([j, i]); }
  }
  return { gears, module: m, turns: turnsOf(gears), cover: 0 };
}

/**
 * The cutting files, in mm, for pins of 4 mm: the logo's longer side unless its teeth would come out finer than `module`,
 * the holes the pins turn in, the tighter ones that hold them in the board, and the room between parts.
 */
export const CUT = { logo: 200, module: 2, hole: 4.2, grip: 3.9, room: 6 } as const;
/** How big it gets, in mm: the logo's longer side and the board. */
export function cutSize(t: Train): { logo: number; w: number; h: number } {
  const logo = Math.max(CUT.logo, CUT.module / t.module), [w, h] = (["x", "y"] as const).map((a) => (Math.max(...t.gears.map((g) => g[a] + tip(g, t.module))) - Math.min(...t.gears.map((g) => g[a] - tip(g, t.module)))) * logo + 20);
  return { logo, w, h };
}
/** Each color of the logo as a soft picture on the mark's own grid, 0 to 1: its outline at one half has no pixel steps left. */
function inksOf(mark: Mark): Float32Array[] {
  const n = mark.n;
  return mark.colors.map((_, c) => {
    let ink: Float32Array = Float32Array.from(mark.label, (l) => +(l === c));
    for (const step of [1, n, 1, n, 1, n, 1, n]) { const from = ink; ink = from.map((v, i) => (2 * v + (from[i - step] ?? 0) + (from[i + step] ?? 0)) / 4); }
    return ink;
  });
}
/** What of the logo lies within `r` of (x, y), or all of it, as filled outlines around that point, y down, a path for each color. */
function inlay(mark: Mark, inks: Float32Array[], k: number, x = 0, y = 0, r = Infinity): string {
  const cell = 1 / 820, half = Math.min(r, 0.51) + 2 * cell, n = Math.ceil((2 * half) / cell), at = (i: number) => i * cell - half;
  return inks.map((ink, c) => {
    const read = (u: number, v: number) => { const a = (u * 0.8 + 0.5) * mark.n - 0.5, b = (v * 0.8 + 0.5) * mark.n - 0.5, i = Math.floor(a), j = Math.floor(b), p = a - i, q = b - j, o = j * mark.n + i; return i < 0 || j < 0 || i > mark.n - 2 || j > mark.n - 2 ? 0 : (ink[o] * (1 - p) + ink[o + 1] * p) * (1 - q) + (ink[o + mark.n] * (1 - p) + ink[o + mark.n + 1] * p) * q; };
    const field: Float32Array = Float32Array.from({ length: n * n }, (_, i) => { const u = at(i % n), v = at(Math.floor(i / n)); return Math.min(read(x + u, v - y), 0.5 + (r - Math.hypot(u, v)) / cell); });
    const d = trace(field, n, n).map((l) => simplify(l.map(([u, v]) => ({ x: at(u) * k, y: at(v) * k })), 0.05)).filter((l) => l.length > 2).map((l) => `M${l.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("L")}Z`).join("");
    return d && `<path fill="${mark.colors[c]}" fill-rule="evenodd" d="${d}"/>`;
  }).join("");
}
/**
 * Two drawings at true size. `parts`: the gears flat, each with its axle hole and its part of the logo, and the board that
 * holds the axles, with the whole logo for the gaps between the gears. Cut the red lines, color or engrave the fills. `plan`: where each gear sits, seen from the front.
 */
export function cutFiles(t: Train, mark: Mark, name: string): { parts: string; plan: string } {
  const { logo: k, w, h } = cutSize(t), m = t.module, n2 = (v: number) => v.toFixed(2), title = name.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`), hole = `<circle r="${CUT.hole / 2}"/>`, grip = `<circle r="${CUT.grip / 2}"/>`, knob = `<circle cx="${n2(t.gears[0].r * 0.72 * k)}" r="${CUT.grip / 2}"/>`;
  const shape = (g: Gear) => `<path d="M${outline(g.teeth, m).map(([x, y]) => { const c = Math.cos(g.phase), s = Math.sin(g.phase); return `${n2((c * x - s * y) * k)} ${n2(-(s * x + c * y) * k)}`; }).join("L")}Z"/>`;
  const inks = inksOf(mark), fills = (g: Gear, i: number) => (i ? inlay(mark, inks, k, g.x, g.y, face(g, m)) : "");
  const left = Math.min(...t.gears.map((g) => g.x - tip(g, m))), top = Math.max(...t.gears.map((g) => g.y + tip(g, m)));
  const sheet = Math.max(w + 2 * CUT.room, 300), placed: string[] = [];
  let x = CUT.room, y = CUT.room, row = 0;
  for (const [g, i] of t.gears.map((g, i) => [g, i] as const).sort((a, b) => b[0].r - a[0].r)) {
    const d = 2 * tip(g, m) * k;
    if (x + d + CUT.room > sheet) { x = CUT.room; y += row + CUT.room + 5; row = 0; }
    row = Math.max(row, d);
    placed.push(`<g transform="translate(${n2(x + d / 2)} ${n2(y + d / 2)})">${fills(g, i)}<g class="cut">${shape(g)}${hole}${i ? "" : knob}</g><text y="${n2(d / 2 + 4)}">${i ? i : "crank"}</text></g>`);
    x += d + CUT.room;
  }
  y += row + CUT.room + 8;
  const at = (g: { x: number; y: number }) => `translate(${n2((g.x - left) * k + 10)} ${n2((top - g.y) * k + 10)})`, style = '<style>.cut{fill:none;stroke:#f00;stroke-width:.1}.line{fill:#fff;stroke:#111;stroke-width:.25}text{font:3.5px sans-serif;text-anchor:middle;fill:#111}</style>';
  const svg = (a: number, b: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(a)}mm" height="${n2(b)}mm" viewBox="0 0 ${n2(a)} ${n2(b)}"><title>${title}</title>${style}${body}</svg>`;
  const wall = `<g transform="${at({ x: 0, y: 0 })}">${inlay(mark, inks, k)}</g>`;
  const board = `<g transform="translate(${n2((sheet - w) / 2)} ${n2(y)})"><rect class="cut" width="${n2(w)}" height="${n2(h)}" rx="8"/>${wall}${t.gears.map((g, i) => `<g transform="${at(g)}"><g class="cut">${grip}</g><text y="7">${i ? i : "crank"}</text></g>`).join("")}</g>`;
  const plan = t.gears.map((g, i) => `<g transform="${at(g)}"><g class="line">${shape(g)}</g>${fills(g, i)}<g class="line">${hole}${i ? "" : knob}</g><text y="7">${i ? `${i}, ${g.teeth} teeth` : "crank"}</text></g>`).join("");
  return { parts: svg(sheet, y + h + CUT.room, placed.join("") + board), plan: svg(w, h + 12, `${wall}${plan}<text x="${n2(w / 2)}" y="${n2(h + 6)}">Set every gear like this, then turn the crank ${t.turns} times and the logo is whole again.</text>`) };
}

export function gearsLink(origin: string, kit: { id: string } | { packed: string }, count: number, seed: number): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), gears: String(count), ...(seed > 1 ? { set: String(seed) } : {}) });
  return `${origin}/gears?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readGearsLink(search: string, hash: string): { kit: string | null; packed: string | null; count: number; seed: number } {
  const q = new URLSearchParams(search), whole = (v: string | null, lo: number, hi: number, or: number) => { const n = Number(v ?? NaN); return Number.isInteger(n) ? Math.min(hi, Math.max(lo, n)) : or; };
  return { kit: q.get("kit"), packed: hash.replace(/^#/, "") || null, count: whole(q.get("gears"), COUNTS[0], COUNTS[1], 8), seed: whole(q.get("set"), 1, 999, 1) };
}
