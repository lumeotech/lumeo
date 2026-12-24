import { from64, to64 } from "./game/link.ts";
import { dice } from "./game/rules.ts";
import { A4, pdfFile, pdfText } from "./pdf.ts";

/**
 * /maze: a maze whose way through is the logo. One line fills the logo's cells and never crosses itself; every other
 * cell hangs off it as a dead end, so the maze is a tree: one way from start to end, and drawing it colors the logo in.
 * Before that, nothing in the walls may give the logo away: the dead ends are cut into the logo as well as grown
 * around it, and they open onto its edge as often as any other wall is open. Pure, no browser.
 */
export type Maze = { w: number; h: number; /** 1 where there is no wall to the right of a cell, 2 where there is none below it. */ open: Uint8Array; start: number; end: number };
export type Box = { x: number; y: number; w: number; h: number };

export const SIZE_IDS = ["small", "medium", "large"] as const;
export type SizeId = (typeof SIZE_IDS)[number];
export const SIZE: Record<SizeId, { name: string; cells: number }> = { small: { name: "Small", cells: 20 }, medium: { name: "Medium", cells: 32 }, large: { name: "Large", cells: 46 } };
/** Cells of plain maze around the logo on its longer side, as a share of that side. */
const ROOM = 0.14, MOST_CELLS = 64;

/** Where a logo this many times wider than high sits on a grid, in cells. */
export function logoBox(w: number, h: number, aspect: number): Box {
  const room = 2 * ROOM * Math.max(w, h), k = Math.min((w - room) / aspect, h - room);
  return { x: (w - k * aspect) / 2, y: (h - k) / 2, w: k * aspect, h: k };
}

/** The grid for a logo this many times wider than high. Both sides are even. */
export function mazeGrid(aspect: number, size: SizeId): { w: number; h: number; box: Box } {
  const n = SIZE[size].cells, even = (v: number) => Math.round(v / 2) * 2, a = Math.max(0.2, Math.min(5, aspect));
  const short = Math.max(even(n * 0.6), Math.min(n, even(n * Math.min(a, 1 / a) + n * ROOM * 2 * (1 - Math.min(a, 1 / a)))));
  const w = a >= 1 ? n : short, h = a >= 1 ? short : n;
  return { w, h, box: logoBox(w, h, a) };
}

/** The cells the logo covers: those at least 45% inside it. `shape` is the logo cropped to its edges, sw × sh, 1 = logo. */
export function cellMask(shape: ArrayLike<number>, sw: number, sh: number, w: number, h: number, box: Box): Uint8Array {
  const out = new Uint8Array(w * h), S = 8;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const u = Math.floor(((x + (i + 0.5) / S - box.x) / box.w) * sw), v = Math.floor(((y + (j + 0.5) / S - box.y) / box.h) * sh);
      if (u >= 0 && v >= 0 && u < sw && v < sh && shape[v * sw + u]) n++;
    }
    out[y * w + x] = n >= S * S * 0.45 ? 1 : 0;
  }
  return out;
}

const steps = (w: number, h: number) => (i: number) => {
  const x = i % w, out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < w - 1) out.push(i + 1);
  if (i >= w) out.push(i - w);
  if (i < w * (h - 1)) out.push(i + w);
  return out;
};
const shuffle = <T>(a: T[], rnd: () => number) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** The logo in 2 × 2 blocks, its separate parts joined by links one block wide (the shortest there is). */
function blocks(mask: ArrayLike<number>, w: number, h: number): { on: Uint8Array; w: number; h: number } | null {
  const W = w / 2, H = h / 2, near = steps(W, H);
  const full = Uint8Array.from({ length: W * H }, (_, i) => { const a = ((i / W) | 0) * 2 * w + (i % W) * 2; return mask[a] + mask[a + 1] + mask[a + w] + mask[a + w + 1]; });
  // A half-filled block counts only where the logo is too thin to fill one beside it; trim() picks up the cells it leaves.
  const on = full.map((n, i) => (n >= 3 || (n === 2 && !near(i).some((j) => full[j] >= 3)) ? 1 : 0));
  const first = on.indexOf(1);
  if (first < 0) return null;
  for (;;) {
    // Everything already joined to the first part, then outwards from there to the nearest part that is not.
    const from = new Int32Array(W * H).fill(-1), line = [first];
    from[first] = first;
    for (let k = 0; k < line.length; k++) for (const j of near(line[k])) if (on[j] && from[j] < 0) { from[j] = j; line.push(j); }
    let hit = -1;
    for (let k = 0; k < line.length && hit < 0; k++) for (const j of near(line[k])) if (from[j] < 0) { from[j] = line[k]; line.push(j); if (on[j]) { hit = j; break; } }
    if (hit < 0) return { on, w: W, h: H };
    for (let i = from[hit]; from[i] !== i; i = from[i]) on[i] = 1;
  }
}

/** One line through every cell of the blocks: a random tree over the blocks, walked all the way round. */
function walkRound(b: { on: Uint8Array; w: number; h: number }, w: number, rnd: () => number): number[] {
  const near = steps(b.w, b.h), first = b.on.indexOf(1), seen = new Uint8Array(b.on.length), tree = new Set<string>(), edge: [number, number][] = [];
  const add = (i: number) => { seen[i] = 1; for (const j of near(i)) if (b.on[j] && !seen[j]) edge.push([i, j]); };
  add(first);
  while (edge.length) { const [i, j] = edge.splice(Math.floor(rnd() * edge.length), 1)[0]; if (seen[j]) continue; tree.add(`${Math.min(i, j)}:${Math.max(i, j)}`); add(j); }
  const joined = (i: number, j: number) => tree.has(`${Math.min(i, j)}:${Math.max(i, j)}`);
  const beside = (c: number) => {
    const x = c % w, y = (c / w) | 0, i = (y >> 1) * b.w + (x >> 1), ox = x % 2, oy = y % 2, out: number[] = [], sx = ox ? 1 : -1, sy = oy ? 1 : -1;
    const across = x + sx >= 0 && x + sx < w && joined(i, i + sx), down = joined(i, i + sy * b.w);
    // Out through a side the tree crosses; along the inside of a side it does not.
    out.push(across ? c + sx : c - sy * w, down ? c + sy * w : c - sx);
    return out;
  };
  const start = ((first / b.w) | 0) * 2 * w + (first % b.w) * 2, path = [start];
  for (let was = -1, at = start; ;) { const [p, q] = beside(at), to = p === was ? q : p; if (to === start) return path; path.push(to); was = at; at = to; }
}

/** Pushes the line out into logo cells the blocks missed and pulls it back from cells that are not logo. */
function trim(path: number[], mask: ArrayLike<number>, w: number, h: number) {
  const used = new Uint8Array(w * h), near = steps(w, h);
  for (const i of path) used[i] = 1;
  for (let again = true; again;) {
    again = false;
    for (let k = 0; k + 1 < path.length; k++) {
      const a = path[k], b = path[k + 1], turn = Math.abs(b - a) === 1 ? w : 1;
      for (const d of [turn, -turn]) {
        const p = a + d, q = b + d;
        if (!near(a).includes(p) || !near(b).includes(q) || used[p] || used[q] || !mask[p] || !mask[q]) continue;
        path.splice(k + 1, 0, p, q); used[p] = used[q] = 1; again = true;
        break;
      }
    }
    for (let k = 0; k + 3 < path.length; k++) {
      if (mask[path[k + 1]] || mask[path[k + 2]] || !near(path[k]).includes(path[k + 3])) continue;
      used[path[k + 1]] = used[path[k + 2]] = 0; path.splice(k + 1, 2); again = true;
    }
  }
  while (path.length > 2 && !mask[path[0]]) path.shift();
  while (path.length > 2 && !mask[path[path.length - 1]]) path.pop();
}

/**
 * Shuffles a line without leaving its cells: an end joins a neighbour, and the line is cut just past it (a "backbite").
 * Enough of them and nothing is left of the tree it came from. The last ones pick the two ends furthest apart.
 */
function mix(path: number[], w: number, h: number, rnd: () => number): number[] {
  const near = steps(w, h), L = path.length, at = new Int32Array(w * h).fill(-1), rounds = L * 12, apart = () => Math.hypot((path[0] % w) - (path[L - 1] % w), ((path[0] / w) | 0) - ((path[L - 1] / w) | 0));
  path.forEach((c, i) => { at[c] = i; });
  let best = path.slice(), far = -1;
  for (let r = 0; r < rounds; r++) {
    const tail = rnd() < 0.5, end = tail ? path[L - 1] : path[0], to = near(end).filter((j) => at[j] >= 0 && Math.abs(at[j] - at[end]) > 1);
    if (!to.length) continue;
    const j = at[to[Math.floor(rnd() * to.length)]];
    for (let a = tail ? j + 1 : 0, b = tail ? L - 1 : j - 1; a < b; a++, b--) { [path[a], path[b]] = [path[b], path[a]]; at[path[a]] = a; at[path[b]] = b; }
    if (r > rounds * 0.7 && apart() > far) { far = apart(); best = path.slice(); }
  }
  return best;
}

/** Short cuts in the line, away from the logo's edge: the cells they skip become dead ends inside it, as there are outside. */
function bite(path: number[], mask: ArrayLike<number>, w: number, h: number, share: number, rnd: () => number): number[] {
  const near = steps(w, h), inside = (c: number) => near(c).every((j) => mask[j]);
  let out = path, left = Math.round(path.length * share);
  for (let tries = 0; left >= 2 && tries < path.length * 8; tries++) {
    const i = 1 + Math.floor(rnd() * (out.length - 4)), ways = near(out[i]).map((c) => out.indexOf(c) - i - 1).filter((n) => n >= 2 && n <= Math.min(4, left) && i + n + 1 < out.length - 1 && out.slice(i + 1, i + n + 1).every(inside));
    if (!ways.length) continue;
    const n = ways[Math.floor(rnd() * ways.length)];
    out = [...out.slice(0, i + 1), ...out.slice(i + n + 1)]; left -= n;
  }
  return out;
}

/** How much of the logo is left to dead ends, and how much of the line's edge opens onto one. Set so both sides of the edge look alike. */
const TUNE = { bites: 0.06, doors: 0.4 };

/** The maze for a logo's cells, or null when no cell is in the logo. The same cells and seed always give the same maze. */
export function makeMaze(mask: ArrayLike<number>, w: number, h: number, seed: number): Maze | null {
  const rnd = dice(seed), b = blocks(mask, w, h);
  if (!b) return null;
  const line = walkRound(b, w, rnd);
  // Trimmed again after each shuffle: every new line reaches cells of the logo the one before it could not.
  let full = line;
  for (let k = 0; k < 8; k++) { trim(full, mask, w, h); full = mix(full, w, h, rnd); }
  const path = bite(full, mask, w, h, TUNE.bites, rnd), near = steps(w, h), open = new Uint8Array(w * h), done = new Uint8Array(w * h);
  const join = (a: number, c: number) => { const i = Math.min(a, c); open[i] |= Math.abs(a - c) === 1 ? 1 : 2; done[a] = done[c] = 1; };
  for (let i = 0; i + 1 < path.length; i++) join(path[i], path[i + 1]);

  // Doors from the line into the cells it does not use, at least one for each separate patch of them.
  const doors: [number, number][] = [], patch = new Int32Array(w * h).fill(-1);
  for (const p of path) for (const c of near(p)) if (!done[c]) doors.push([p, c]);
  let patches = 0;
  for (let i = 0; i < w * h; i++) {
    if (done[i] || patch[i] >= 0) continue;
    const line = [i]; patch[i] = patches;
    for (const c of line) for (const j of near(c)) if (!done[j] && patch[j] < 0) { patch[j] = patches; line.push(j); }
    patches++;
  }
  const tips: number[][] = [], met = new Set<number>(), want = Math.round(doors.length * TUNE.doors);
  shuffle(doors, rnd);
  for (const need of [true, false]) for (const [p, c] of doors) {
    if (done[c] || (need ? met.has(patch[c]) : tips.length >= want)) continue;
    met.add(patch[c]); join(p, c); tips.push([c]);
  }
  // Every dead end grows at once, a step at a time, backing up when it is stuck.
  while (tips.length) {
    const k = Math.floor(rnd() * tips.length), t = tips[k], c = t[t.length - 1], to = near(c).filter((j) => !done[j]);
    if (!to.length) { t.pop(); if (!t.length) tips.splice(k, 1); continue; }
    t.push(to[Math.floor(rnd() * to.length)]);
    join(c, t[t.length - 1]);
  }
  return { w, h, open, start: path[0], end: path[path.length - 1] };
}

// ---- walking it -----------------------------------------------------------------------------------------------

/** The cells you can step to from one cell. */
export function exits(m: Maze, i: number): number[] {
  const out: number[] = [];
  if (i % m.w > 0 && m.open[i - 1] & 1) out.push(i - 1);
  if (m.open[i] & 1) out.push(i + 1);
  if (i >= m.w && m.open[i - m.w] & 2) out.push(i - m.w);
  if (m.open[i] & 2) out.push(i + m.w);
  return out;
}

/** For every cell the cell before it on the way from the start, and how far out it is. A cell nothing reaches has depth -1. */
export function mazeTree(m: Maze): { back: Int32Array; depth: Int32Array } {
  const back = new Int32Array(m.w * m.h).fill(-1), depth = back.slice(), line = [m.start];
  depth[m.start] = 0;
  for (const c of line) for (const j of exits(m, c)) if (depth[j] < 0) { depth[j] = depth[c] + 1; back[j] = c; line.push(j); }
  return { back, depth };
}
export type Tree = ReturnType<typeof mazeTree>;

/** The way from the start to a cell. */
export function wayTo(t: Tree, c: number): number[] {
  const out = [c];
  while (t.back[out[out.length - 1]] >= 0) out.push(t.back[out[out.length - 1]]);
  return out.reverse();
}

/** One cell back towards the start, then on to the last cell where the way there forked (or the start itself). */
export function lastFork(m: Maze, t: Tree, c: number): number {
  do c = t.back[c] < 0 ? c : t.back[c]; while (t.back[c] >= 0 && exits(m, c).length < 3);
  return c;
}

/** Follows a corridor from one cell through the next, and stops where there is a choice, a dead end or the end. */
export function runOn(m: Maze, from: number, next: number): number {
  while (next !== m.end && next !== m.start) {
    const on = exits(m, next).filter((c) => c !== from);
    if (on.length !== 1) break;
    from = next; next = on[0];
  }
  return next;
}

/** Where a pull towards a point (in cells) takes you: along open cells, for as long as each one is closer to it. */
export function pull(m: Maze, c: number, x: number, y: number): number {
  const far = (i: number) => Math.hypot((i % m.w) + 0.5 - x, Math.floor(i / m.w) + 0.5 - y);
  for (;;) {
    const near = exits(m, c).reduce((a, b) => (far(b) < far(a) ? b : a), c);
    if (near === c || far(near) > far(c) - 0.15 || c === m.end) return c;
    c = near;
  }
}

// ---- the link and the print ------------------------------------------------------------------------------------

const LINK = /^m1\.([\w-]+)\.(1\..+)$/;
/**
 * The share link: the maze itself, wall by wall, then the logo and its words packed the way /play packs them, all after
 * the #. A link opens the same maze in every browser, and nothing in it can be read as a name before it is solved.
 */
export function mazeLink(origin: string, m: Maze, packed: string): string {
  const n = m.w * m.h, b = new Uint8Array(6 + Math.ceil(n / 4));
  b.set([m.w, m.h, m.start >> 8, m.start & 255, m.end >> 8, m.end & 255]);
  for (let i = 0; i < n; i++) b[6 + (i >> 2)] |= m.open[i] << ((i & 3) * 2);
  return `${origin}/maze#m1.${to64(b)}.${packed}`;
}

/** The maze and the packed logo in a link, or null when it is cut short or is not a maze with exactly one way through. */
export function readMazeLink(hash: string): { maze: Maze; packed: string } | null {
  const [, cells, packed] = LINK.exec(hash.replace(/^#/, "")) ?? [];
  if (!cells || cells.length > 2000) return null;
  let b: Uint8Array;
  try { b = from64(cells); } catch { return null; }
  const [w, h] = b, n = w * h;
  if (!(w >= 4 && h >= 4 && w <= MOST_CELLS && h <= MOST_CELLS) || b.length !== 6 + Math.ceil(n / 4)) return null;
  const open = Uint8Array.from({ length: n }, (_, i) => (b[6 + (i >> 2)] >> ((i & 3) * 2)) & 3), maze = { w, h, open, start: b[2] * 256 + b[3], end: b[4] * 256 + b[5] };
  return maze.start < n && maze.end < n && maze.start !== maze.end && oneWay(maze) ? { maze, packed } : null;
}

/** True when every cell can be reached and there is only one way between any two: as many openings as cells, less one. */
export function oneWay(m: Maze): boolean {
  let doors = 0;
  for (let i = 0; i < m.w * m.h; i++) {
    if ((m.open[i] & 1 && i % m.w === m.w - 1) || (m.open[i] & 2 && i >= m.w * (m.h - 1))) return false;
    doors += (m.open[i] & 1) + (m.open[i] >> 1);
  }
  return doors === m.w * m.h - 1 && mazeTree(m).depth.every((d) => d >= 0);
}

export type Wall = [number, number, number, number];
/** The walls as straight lines, in cells, each as long as it runs: the frame first. */
export function wallsOf(m: Maze): Wall[] {
  const { w, h, open } = m, out: Wall[] = [[0, 0, w, 0], [0, h, w, h], [0, 0, 0, h], [w, 0, w, h]];
  const runs = (long: number, wide: number, shut: (a: number, b: number) => boolean, put: (a: number, from: number, to: number) => Wall) => {
    for (let a = 0; a < wide - 1; a++) for (let b = 0; b < long; b++) { if (!shut(a, b)) continue; const from = b; while (b + 1 < long && shut(a, b + 1)) b++; out.push(put(a + 1, from, b + 1)); }
  };
  runs(h, w, (x, y) => !(open[y * w + x] & 1), (x, a, b) => [x, a, x, b]);
  runs(w, h, (y, x) => !(open[y * w + x] & 2), (y, a, b) => [a, y, b, y]);
  return out;
}

/** The maze on one A4 page, unnamed, and the way through it with the name on the next. */
export function mazePdf(m: Maze, name: string): Uint8Array {
  const u = Math.min((A4.w - 30) / m.w, 225 / m.h), ox = (A4.w - u * m.w) / 2, oy = 42, f = (v: number) => (Math.round(v * 100) / 100).toString(), foot = oy + u * m.h + 9;
  const at = (c: number) => ({ x: ox + ((c % m.w) + 0.5) * u, y: oy + (Math.floor(c / m.w) + 0.5) * u });
  const disc = (c: number, r: number) => { const { x, y } = at(c), k = r * 0.5523; return `${f(x + r)} ${f(y)} m ${f(x + r)} ${f(y + k)} ${f(x + k)} ${f(y + r)} ${f(x)} ${f(y + r)} c ${f(x - k)} ${f(y + r)} ${f(x - r)} ${f(y + k)} ${f(x - r)} ${f(y)} c ${f(x - r)} ${f(y - k)} ${f(x - k)} ${f(y - r)} ${f(x)} ${f(y - r)} c ${f(x + k)} ${f(y - r)} ${f(x + r)} ${f(y - k)} ${f(x + r)} ${f(y)} c`; };
  const walls = `0 G 1 J ${f(u * 0.13)} w ${wallsOf(m).map(([a, b, c, d]) => `${f(ox + a * u)} ${f(oy + b * u)} m ${f(ox + c * u)} ${f(oy + d * u)} l`).join(" ")} S`;
  const ends = `0 g ${disc(m.start, u * 0.3)} f 0 G ${f(u * 0.13)} w ${disc(m.end, u * 0.27)} S`;
  const way = wayTo(mazeTree(m), m.end).map((c, i) => { const p = at(c); return `${f(p.x)} ${f(p.y)} ${i ? "l" : "m"}`; }).join(" ");
  const head = (big: string, small: string) => `${pdfText(ox, 24, 7.5, big, "0 0 0", true)} ${pdfText(ox, 32, 4, small)}`;
  return pdfFile([
    { ...A4, body: `${head("Whose logo is this?", "Draw a line from the dot to the ring. The line fills in the logo.")} ${walls} ${ends} ${pdfText(ox, foot, 3, "Made with Lumeo: lumeo.technology/maze")}` },
    { ...A4, body: `${head(`The answer: ${name}`, "The way through, from the dot to the ring.")} 0.72 0.78 0.76 RG 2 J ${f(u)} w ${way} S ${walls} ${ends}` },
  ]);
}
