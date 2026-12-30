import { hexToRgb } from "./color.ts";
import { labelAt, type Mark } from "./logo-mark.ts";

/**
 * /bricks: a logo as a set of toy bricks that can really be built. The logo lies on a square base plate as a relief of
 * studded bricks, four or five courses high. Every course is packed with common sizes, big ones first, and laid so
 * its joints miss the joints of the course below. From the same bricks come the building steps and the parts list.
 * One stud is 1 long, x right, y towards the builder, z up in courses. Pure, no browser; the same logo always gives
 * the same bricks.
 */
export const SIZES = ["small", "medium", "large"] as const;
export type Size = (typeof SIZES)[number];
/** The base plate and the logo's longer side, in studs. */
export const SIZE: Record<Size, { name: string; plate: number; logo: number }> = {
  small: { name: "Small", plate: 24, logo: 20 },
  medium: { name: "Medium", plate: 32, logo: 28 },
  large: { name: "Large", plate: 48, logo: 42 },
};
/** Millimeters: a stud's pitch and a brick's height. */
export const PITCH = 8, TALL = 9.6;
/** Fewer bricks than this and a logo is hard to recognize, so the set moves up to a bigger plate when there is one. */
export const FEWEST = 200;
/** The most bricks in one building step. */
export const PER_STEP = 20;
/** The bricks used, small side first. */
export const SHAPES = [[2, 4], [2, 3], [2, 2], [1, 4], [1, 3], [1, 2], [1, 1]] as const;

/** Colors toy bricks are commonly sold in, by plain names; the values are close, not a maker's own. */
export const BRICK_COLORS: readonly (readonly [string, string])[] = [
  ["White", "#F4F4F4"], ["Light gray", "#A0A5A9"], ["Dark gray", "#6C6E68"], ["Black", "#1B1D1F"], ["Tan", "#E4CD9E"], ["Dark tan", "#958A73"], ["Brown", "#582A12"],
  ["Red", "#C91A09"], ["Dark red", "#720E0F"], ["Coral", "#FF698F"], ["Orange", "#FE8A18"], ["Dark orange", "#A95500"], ["Light orange", "#F8BB3D"], ["Yellow", "#FFCD03"], ["Light yellow", "#FFF29C"],
  ["Lime", "#BBE90B"], ["Bright green", "#4B9F4A"], ["Green", "#237841"], ["Dark green", "#184632"], ["Olive green", "#9B9A5A"], ["Sand green", "#A0BCAC"], ["Dark turquoise", "#008F9B"], ["Light aqua", "#ADDDD6"],
  ["Medium azure", "#36AEBF"], ["Dark azure", "#078BC9"], ["Light blue", "#9FC3E9"], ["Medium blue", "#5A93DB"], ["Blue", "#0055BF"], ["Dark blue", "#0A3463"], ["Sand blue", "#6074A1"],
  ["Lavender", "#CDA4DE"], ["Medium lavender", "#AC78BA"], ["Dark purple", "#3F3691"], ["Magenta", "#923978"], ["Dark pink", "#C870A0"], ["Light pink", "#F2B8D4"], ["Nougat", "#D09168"], ["Light nougat", "#F6D7B3"],
];

export type Brick = { x: number; y: number; z: number; /** Studs along x and along y. */ w: number; d: number; /** Index into the build's colors. */ color: number };
/** A logo color and the brick color it is built in. `off` is how far apart they are: 2 is hard to see, 10 is plain. */
export type Match = { from: string; name: string; hex: string; off: number };
export type Step = { from: number; to: number; z: number };
export type Build = { size: Size; plate: number; plateColor: { name: string; hex: string }; colors: Match[]; /** In building order. */ bricks: Brick[]; steps: Step[]; /** Courses on each stud of the plate, row by row. */ tall: Uint8Array; tint: Int8Array; courses: number };

const lab = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459945 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const DARKER = 0.45;
/** Distance between two colors in Oklab, in hundredths. `light`: how much being lighter or darker counts. */
export const colorDistance = (a: string, b: string, light = 1) => { const p = lab(a), q = lab(b); return Math.hypot((p[0] - q[0]) * light, p[1] - q[1], p[2] - q[2]) * 100; };

/**
 * The nearest brick color for each logo color. A violet a little too dark still reads as the brand's, a blue does not,
 * so when picking, the hue counts for more; the distance shown is the full one. Two logo colors only share one when the next free color would be plainly off.
 */
export function matchColors(colors: string[]): Match[] {
  const used = new Set<string>();
  return colors.map((from) => {
    const near = BRICK_COLORS.map(([name, hex]) => ({ from, name, hex, off: Math.round(colorDistance(from, hex) * 10) / 10, far: colorDistance(from, hex, DARKER) })).sort((a, b) => a.far - b.far);
    const { far: _, ...pick } = near.find((m) => !used.has(m.name) && m.far < near[0].far + 8) ?? near[0];
    used.add(pick.name);
    return pick;
  });
}

/** The distance in words. */
export const matchWords = (off: number) => (off < 2.5 ? "Looks the same." : off < 6 ? "A close match." : off < 10 ? "A little different." : "Clearly different: common bricks have no good match.");

const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Which studs the logo covers, and in which of its colors: the commonest one of 7 × 7 points under each stud. */
function footprint(mark: Mark, plate: number, logo: number): Int8Array {
  const tint = new Int8Array(plate * plate).fill(-1), S = 7, count = new Int32Array(mark.colors.length);
  for (let y = 0; y < plate; y++) for (let x = 0; x < plate; x++) {
    count.fill(0);
    let on = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const l = labelAt(mark, (x + (i + 0.5) / S - plate / 2) / logo, (y + (j + 0.5) / S - plate / 2) / logo); if (l >= 0) { on++; count[l]++; } }
    if (on * 2 >= S * S) tint[y * plate + x] = count.indexOf(Math.max(...count));
  }
  // A lone stud in a color of its own reads as a mistake: it goes, or takes the color around it.
  const was = tint.slice();
  for (let y = 0; y < plate; y++) for (let x = 0; x < plate; x++) {
    const i = y * plate + x, near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => (x + a < 0 || y + b < 0 || x + a >= plate || y + b >= plate ? -1 : was[(y + b) * plate + x + a]));
    if (was[i] < 0 || near.includes(was[i])) continue;
    tint[i] = near.find((c) => c >= 0) ?? -1;
  }
  return tint;
}

/**
 * Fills one course. Row by row, the first free stud gets the brick that scores best: many studs, few joints straight
 * above a joint of the course below, no single studs left behind. Several tries with a little chance in them, the best kept.
 */
function packCourse(want: Int8Array, below: Int32Array | null, n: number, z: number): { bricks: Brick[]; ids: Int32Array } {
  const joint = (a: number, b: number) => (below && a >= 0 && b >= 0 && below[a] >= 0 && below[b] >= 0 && below[a] !== below[b] ? 1 : 0);
  let best: { bricks: Brick[]; ids: Int32Array; cost: number } | null = null;
  for (let go = 0; go < 60; go++) {
    // Odd courses run across the even ones, and every other try starts from the far corner.
    const chance = random(z * 977 + go * 31 + 7), across = (z + (go >> 1)) % 2 === 1, back = go % 2 === 1, ids = new Int32Array(n * n).fill(-1), bricks: Brick[] = [];
    const at = (u: number, v: number) => { if (u < 0 || v < 0 || u >= n || v >= n) return -1; const p = back ? n - 1 - u : u, q = back ? n - 1 - v : v; return across ? p * n + q : q * n + p; };
    let cost = 0;
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) {
      const c = at(u, v), color = want[c];
      if (color < 0 || ids[c] >= 0) continue;
      const open = (a: number, b: number) => { const i = at(a, b); return i >= 0 && want[i] === color && ids[i] < 0; };
      let pick: [number, number, number] | null = null, top = -Infinity;
      for (const [s, l] of SHAPES) for (const [w, d] of s === l ? [[l, l]] : [[l, s], [s, l]]) {
        let fits = true;
        for (let b = 0; b < d && fits; b++) for (let a = 0; a < w && fits; a++) fits = open(u + a, v + b);
        if (!fits) continue;
        let over = 0, lone = 0;
        const held = new Set<number>();
        for (let b = 0; b < d; b++) { over += joint(at(u + w - 1, v + b), at(u + w, v + b)) + joint(at(u, v + b), at(u - 1, v + b)); }
        for (let a = 0; a < w; a++) { over += joint(at(u + a, v), at(u + a, v - 1)) + joint(at(u + a, v + d - 1), at(u + a, v + d)); }
        if (below) for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) held.add(below[at(u + a, v + b)]);
        const mine = (a: number, b: number) => a >= u && a < u + w && b >= v && b < v + d;
        for (let b = v - 1; b <= v + d; b++) for (let a = u - 1; a <= u + w; a++) if (!mine(a, b) && open(a, b) && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => open(a + i, b + j) && !mine(a + i, b + j))) lone++;
        const score = w * d - 1.6 * over + 0.8 * held.size - 5 * lone + chance() * 1.6;
        if (score > top) { top = score; pick = [w, d, over]; }
      }
      const [w, d, over] = pick!;
      let x = n, y = n;
      for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) { const i = at(u + a, v + b); ids[i] = bricks.length; x = Math.min(x, i % n); y = Math.min(y, (i / n) | 0); }
      bricks.push({ x, y, z, w: across ? d : w, d: across ? w : d, color });
      cost += 1 + 0.35 * over + (w * d === 1 ? 2.5 : 0);
    }
    if (!best || cost < best.cost) best = { bricks, ids, cost };
  }
  return best!;
}

/**
 * Null when nothing of the logo is left even on the biggest plate. A thin or very wide logo covers little, so it gets
 * the first plate from `size` up that takes enough bricks; `plate` says which one it became.
 */
export function buildOf(mark: Mark, size: Size = "medium", plateHex?: string): Build | null {
  const b = buildOn(mark, size, plateHex), up = SIZES[SIZES.indexOf(size) + 1];
  return (up && (!b || b.bricks.length < FEWEST) && buildOf(mark, up, plateHex)) || b;
}
function buildOn(mark: Mark, size: Size, plateHex?: string): Build | null {
  const { plate, logo } = SIZE[size], tint = footprint(mark, plate, logo), area = mark.colors.map((_, c) => tint.reduce((n, v) => n + (v === c ? 1 : 0), 0)), all = area.reduce((a, b) => a + b, 0);
  if (all < 24) return null;
  const colors = matchColors(mark.colors), most = Math.max(...area), tall = new Uint8Array(plate * plate);
  // A color that covers little stands a course higher than the rest.
  tint.forEach((c, i) => { if (c >= 0) tall[i] = area[c] === most || area[c] > all * 0.35 ? 4 : 5; });
  const courses = Math.max(...tall), bricks: Brick[] = [], steps: Step[] = [];
  let below: Int32Array | null = null;
  for (let z = 0; z < courses; z++) {
    const c = packCourse(tint.map((v, i) => (tall[i] > z ? v : -1)), below, plate, z), order = c.bricks.map((b, i) => ({ b, i }));
    // Built from the far side to the near one, a band at a time, so a hand never reaches over new bricks.
    order.sort((p, q) => Math.floor((p.b.y + p.b.d / 2) / 6) - Math.floor((q.b.y + q.b.d / 2) / 6) || p.b.x - q.b.x || p.b.y - q.b.y);
    const parts = Math.ceil(order.length / PER_STEP), first = bricks.length;
    for (let s = 0; s < parts; s++) steps.push({ from: first + Math.round((s * order.length) / parts), to: first + Math.round(((s + 1) * order.length) / parts), z });
    bricks.push(...order.map((o) => o.b));
    below = c.ids;
  }
  const plain = ["White", "Black", "Light gray", "Dark blue"].map((n) => BRICK_COLORS.find(([m]) => m === n)!), worst = (hex: string) => Math.min(...colors.map((c) => colorDistance(c.hex, hex)));
  const on = plateHex ? BRICK_COLORS.map((c) => ({ c, d: colorDistance(c[1], plateHex) })).sort((a, b) => a.d - b.d)[0].c : plain.sort((a, b) => worst(b[1]) - worst(a[1]))[0];
  return { size, plate, plateColor: { name: on[0], hex: on[1] }, colors, bricks, steps, tall, tint, courses };
}

export type Check = { covered: boolean; overlaps: number; /** Bricks with nothing right under them. */ loose: number; /** Groups that do not hold together through the plate. */ groups: number; /** Joints straight above a joint, as a part of all joints from the second course up. */ stacked: number; ordered: boolean };
/** Goes over a finished set the way a builder would. */
export function checkBuild(b: Build): Check {
  const n = b.plate, at = Array.from({ length: b.courses }, () => new Int32Array(n * n).fill(-1)), up = b.bricks.map((_, i) => i).concat(b.bricks.length), find = (i: number): number => (up[i] === i ? i : (up[i] = find(up[i])));
  let overlaps = 0, loose = 0, joints = 0, over = 0, ordered = true;
  b.bricks.forEach((k, i) => { for (let y = k.y; y < k.y + k.d; y++) for (let x = k.x; x < k.x + k.w; x++) { if (at[k.z][y * n + x] >= 0) overlaps++; at[k.z][y * n + x] = i; } });
  b.bricks.forEach((k, i) => {
    let held = 0;
    for (let y = k.y; y < k.y + k.d; y++) for (let x = k.x; x < k.x + k.w; x++) { const under = k.z ? at[k.z - 1][y * n + x] : b.bricks.length; if (under < 0) continue; held++; up[find(i)] = find(under); if (k.z && under >= i) ordered = false; }
    if (!held) loose++;
  });
  for (let z = 1; z < b.courses; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (const s of [1, n]) {
    const i = y * n + x, j = i + s;
    if ((s === 1 && x === n - 1) || j >= n * n || at[z][i] < 0 || at[z][j] < 0 || at[z][i] === at[z][j]) continue;
    // Two colors side by side must have their joint there in every course.
    if (b.tint[i] !== b.tint[j]) continue;
    joints++;
    if (at[z - 1][i] !== at[z - 1][j]) over++;
  }
  const covered = b.tall.every((t, i) => at.every((c, z) => c[i] >= 0 === z < t) && (t === 0 || at[t - 1][i] < 0 || b.bricks[at[t - 1][i]].color === b.tint[i]));
  return { covered, overlaps, loose, groups: new Set(up.map((_, i) => find(i))).size, stacked: joints ? over / joints : 0, ordered };
}

export type Part = { w: number; d: number; color: number; count: number };
export const partName = (p: { w: number; d: number }) => `${Math.min(p.w, p.d)} x ${Math.max(p.w, p.d)}`;
/** The bricks from `from` to `to` counted by color and size, biggest first; the whole set when left out. */
export function partsOf(b: Build, from = 0, to = b.bricks.length): Part[] {
  const m = new Map<string, Part>();
  for (const k of b.bricks.slice(from, to)) { const w = Math.min(k.w, k.d), d = Math.max(k.w, k.d), key = `${k.color}:${w}:${d}`, had = m.get(key); if (had) had.count++; else m.set(key, { w, d, color: k.color, count: 1 }); }
  return [...m.values()].sort((p, q) => p.color - q.color || q.w * q.d - p.w * p.d || q.w - p.w);
}

/** The parts as a table for a shop or a parts site. */
export const partsCsv = (b: Build) => [["Quantity", "Part", "Color", "Color value"], ...partsOf(b).map((p) => [p.count, `Brick ${partName(p)}`, b.colors[p.color].name, b.colors[p.color].hex]), [1, `Base plate ${b.plate} x ${b.plate}`, b.plateColor.name, b.plateColor.hex]].map((r) => r.join(",")).join("\r\n") + "\r\n";

export function bricksLink(origin: string, size: Size, kit: { id: string } | { packed: string }): string {
  return `${origin}/bricks?${new URLSearchParams({ size, ...("id" in kit ? { kit: kit.id } : {}) })}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readBricksLink(search: string, hash: string): { size: Size; kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), size = q.get("size") as Size, packed = hash.replace(/^#/, "");
  return { size: SIZES.includes(size) ? size : "medium", kit: q.get("kit"), packed: packed.length > 1 ? packed : null };
}

const TABLES = ["#00A9E6", "#FFC400", "#F0331F", "#0B62E0", "#1FA35B", "#7B3FE4"];
/** The table's color: the box color farthest from every brick and from the plate. */
export function tableFor(b: Build): string {
  const far = (hex: string) => Math.min(...[b.plateColor.hex, ...b.colors.map((c) => c.hex)].map((c) => colorDistance(c, hex)));
  return [...TABLES].sort((p, q) => far(q) - far(p))[0];
}
