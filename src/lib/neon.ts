import { hexToRgb, hsl, rgbToHex, type RGB } from "./color.ts";
import { cleanWords, LIMITS } from "./game/link.ts";

/**
 * /neon: a brand's logo and name bent into glass neon tubes on a wall. What can be worked out without a screen lives
 * here: tracing a shape into tube paths, where the logo and the words stand, the tube colors, the switch-on flicker and
 * the share link. Pure, no browser.
 */

export type Pt = { x: number; y: number };
export type Loop = Pt[];

/**
 * Every outline of a mask (w × h, 1 inside) as closed loops along the pixel edges, corners only. Outer edges run
 * clockwise on screen, holes the other way; two pixels that only touch at a corner stay apart.
 */
export function traceMask(mask: ArrayLike<number>, w: number, h: number): Loop[] {
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] > 0;
  const W = w + 1, from: number[] = [], to: number[] = [], out = new Map<number, number[]>();
  const edge = (ax: number, ay: number, bx: number, by: number) => {
    const a = ay * W + ax, id = from.length;
    from.push(a); to.push(by * W + bx);
    const list = out.get(a);
    if (list) list.push(id); else out.set(a, [id]);
  };
  // Each edge keeps the inside on its right.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inside(x, y)) continue;
    if (!inside(x, y - 1)) edge(x, y, x + 1, y);
    if (!inside(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
    if (!inside(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
    if (!inside(x - 1, y)) edge(x, y + 1, x, y);
  }
  const used = new Uint8Array(from.length), loops: Loop[] = [];
  const dir = (e: number) => [(to[e] % W) - (from[e] % W), Math.floor(to[e] / W) - Math.floor(from[e] / W)];
  for (let first = 0; first < from.length; first++) {
    if (used[first]) continue;
    const walk: number[] = [];
    let e = first;
    for (;;) {
      used[e] = 1;
      walk.push(e);
      if (to[e] === from[first]) break;
      const [dx, dy] = dir(e), open = (out.get(to[e]) ?? []).filter((n) => !used[n]);
      // Where two edges leave one corner, turn right: towards this edge's own inside.
      const next = open.find((n) => { const [nx, ny] = dir(n); return nx === -dy && ny === dx; }) ?? open[0];
      if (next === undefined) break;
      e = next;
    }
    // Corners only: a point where the walk keeps its direction says nothing.
    const loop = walk.filter((e, i) => { const [ax, ay] = dir(e), [bx, by] = dir(walk[(i + 1) % walk.length]); return ax !== bx || ay !== by; })
      .map((e) => ({ x: to[e] % W, y: Math.floor(to[e] / W) }));
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

const along = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

/** How far p is from the line through a and b. */
function off(p: Pt, a: Pt, b: Pt) {
  const L = along(a, b);
  return L ? Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / L : along(p, a);
}

function rdp(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts;
  let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = off(pts[i], pts[0], pts[pts.length - 1]); if (d > far) { far = d; at = i; } }
  if (far <= tol) return [pts[0], pts[pts.length - 1]];
  return [...rdp(pts.slice(0, at + 1), tol).slice(0, -1), ...rdp(pts.slice(at), tol)];
}

/** A closed loop with the points that sit within `tol` of a straight run left out (Ramer–Douglas–Peucker). */
export function simplify(loop: Loop, tol: number): Loop {
  if (loop.length < 4) return loop;
  let far = 0, at = 0;
  loop.forEach((p, i) => { const d = along(p, loop[0]); if (d > far) { far = d; at = i; } });
  const a = rdp(loop.slice(0, at + 1), tol), b = rdp([...loop.slice(at), loop[0]], tol);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

/**
 * A path with its corners rounded off, the way glass bends: Chaikin's corner cutting, `passes` times. An open path
 * keeps its two ends where they are.
 */
export function smooth(loop: Loop, passes = 3, closed = true): Loop {
  let p = loop;
  for (let k = 0; k < passes && p.length > 2; k++) {
    const cut = (closed ? p : p.slice(0, -1)).flatMap((a, i) => {
      const b = p[(i + 1) % p.length];
      return [{ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 }];
    });
    p = closed ? cut : [p[0], ...cut.slice(1, -1), p[p.length - 1]];
  }
  return p;
}

export const loopLength = (loop: Loop, closed = true) => loop.reduce((s, p, i) => s + (closed || i < loop.length - 1 ? along(p, loop[(i + 1) % loop.length]) : 0), 0);

/** One bent piece of glass: a closed loop round an outline, or an open stroke along the middle of a letter. */
export type Tube = { pts: Pt[]; closed: boolean };

/**
 * A mask as tube paths: its outlines, straightened within `tol` pixels, bent round and without loops shorter than
 * `shortest` (specks and the tiny counters a glass bender would leave out). Longest first.
 */
export function tubePaths(mask: ArrayLike<number>, w: number, h: number, tol = 0.9, shortest = 24): Tube[] {
  return traceMask(mask, w, h)
    .filter((l) => loopLength(l) >= shortest)
    .map((l) => ({ pts: smooth(simplify(l, tol), 3), closed: true }))
    .sort((a, b) => loopLength(b.pts) - loopLength(a.pts));
}

/** Zhang–Suen thinning: the mask worn down to lines one pixel wide along its middle, keeping how its parts connect. */
export function thin(mask: ArrayLike<number>, w: number, h: number): Uint8Array {
  const m = Uint8Array.from(mask, (v) => (v ? 1 : 0)), at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? m[y * w + x] : 0);
  for (let changed = true; changed; ) {
    changed = false;
    for (const step of [0, 1]) {
      const gone: number[] = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!m[y * w + x]) continue;
        const p = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)];
        const n = p.reduce((a, b) => a + b, 0);
        if (n < 2 || n > 6) continue;
        let turns = 0;
        for (let i = 0; i < 8; i++) if (!p[i] && p[(i + 1) % 8]) turns++;
        if (turns !== 1) continue;
        const [n2, , n4, , n6, , n8] = p;
        if (step === 0 ? n2 * n4 * n6 || n4 * n6 * n8 : n2 * n4 * n8 || n2 * n6 * n8) continue;
        gone.push(y * w + x);
      }
      for (const i of gone) m[i] = 0;
      if (gone.length) changed = true;
    }
  }
  return m;
}

/**
 * A mask as single strokes along its middle, the way neon letters are bent: thinned, then walked from end to end and
 * from fork to fork. Spurs off a fork shorter than `spur` (thinning leaves them at corners) go; a short piece on its own (the dot of an i) stays.
 */
export function strokePaths(mask: ArrayLike<number>, w: number, h: number, tol = 0.8, spur = 10): Tube[] {
  const m = thin(mask, w, h), on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] > 0;
  // A corner neighbour counts only when no side neighbour already joins the two: no false forks on a staircase.
  const near = (i: number) => {
    const x = i % w, y = (i / w) | 0, out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || !on(x + dx, y + dy)) continue;
      if (dx && dy && (on(x + dx, y) || on(x, y + dy))) continue;
      out.push((y + dy) * w + x + dx);
    }
    return out;
  };
  const links = new Map<number, number[]>();
  m.forEach((v, i) => { if (v) links.set(i, near(i)); });
  const walked = new Set<string>(), key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`), pt = (i: number) => ({ x: (i % w) + 0.5, y: ((i / w) | 0) + 0.5 });
  const tubes: { path: number[]; closed: boolean; spur: boolean }[] = [];
  const walk = (from: number, next: number) => {
    const path = [from];
    let prev = from, cur = next;
    walked.add(key(from, next));
    for (;;) {
      path.push(cur);
      const ahead = links.get(cur)!.filter((n) => n !== prev && !walked.has(key(cur, n)));
      if (links.get(cur)!.length !== 2 || !ahead.length) break;
      walked.add(key(cur, ahead[0]));
      prev = cur; cur = ahead[0];
    }
    return path;
  };
  for (const [i, n] of links) {
    if (n.length === 2) continue;
    for (const j of n) if (!walked.has(key(i, j))) {
      const path = walk(i, j), ends = [path[0], path[path.length - 1]].map((e) => links.get(e)!.length);
      tubes.push({ path, closed: false, spur: ends.some((d) => d >= 3) && ends.some((d) => d === 1) });
    }
    if (!n.length) tubes.push({ path: [i], closed: false, spur: false });
  }
  // What is left has no ends: rings, like an o.
  for (const [i, n] of links) if (n.length === 2 && !walked.has(key(i, n[0]))) tubes.push({ path: walk(i, n[0]).slice(0, -1), closed: true, spur: false });
  return tubes
    .map((t) => ({ ...t, pts: t.path.map(pt) }))
    .filter((t) => (t.spur ? loopLength(t.pts, false) >= spur : t.closed ? loopLength(t.pts) >= spur : true))
    .map(({ pts, closed }) => ({ closed, pts: closed ? smooth(simplify(pts, tol), 3) : smooth(pts.length > 2 ? rdp(pts, tol) : pts, 3, false) }))
    .sort((a, b) => loopLength(b.pts, b.closed) - loopLength(a.pts, a.closed));
}

/** The box around some loops. */
export function boundsOf(loops: Loop[]): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of loops) for (const p of l) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return x1 < x0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Where the tube clips go on a path: evenly along it, about every `spacing`, at least two, with the way the tube runs there. */
export function bracketsOn(loop: Loop, spacing: number, closed = true): { x: number; y: number; angle: number }[] {
  const total = loopLength(loop, closed), count = Math.max(2, Math.round(total / spacing)), out: { x: number; y: number; angle: number }[] = [];
  if (loop.length < 2) return loop.slice(0, 1).map((p) => ({ ...p, angle: 0 }));
  const last = closed ? loop.length - 1 : loop.length - 2;
  let i = 0, walked = 0;
  for (let k = 0; k < count; k++) {
    const want = ((k + 0.5) * total) / count;
    for (;;) {
      const a = loop[i % loop.length], b = loop[(i + 1) % loop.length], d = along(a, b);
      if (walked + d >= want || i >= last) {
        const u = d ? Math.min(1, (want - walked) / d) : 0;
        out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, angle: Math.atan2(b.y - a.y, b.x - a.x) });
        break;
      }
      walked += d; i++;
    }
  }
  return out;
}

/** One tube in a sign unit is this wide; the logo's longer side is LOGO_SIDE units. */
export const TUBE = 3.2;
export const LOGO_SIDE = 120;

type Box = { w: number; h: number };
/** Moves a part's own coordinates into the sign's: p' = p × k + (dx, dy). */
export type Place = { k: number; dx: number; dy: number };

/**
 * Where the logo and the words stand in the sign, each from its own box (null when left out). `wide`: side by side for a
 * wide frame, else the words under the logo. The sign's top left is (0, 0).
 */
export function arrange(logo: Box | null, words: Box | null, wide: boolean): { logo: Place | null; words: Place | null; w: number; h: number } {
  const lk = logo ? LOGO_SIDE / Math.max(logo.w, logo.h, 1) : 0, lw = logo ? logo.w * lk : 0, lh = logo ? logo.h * lk : 0;
  if (!words) return { logo: logo && { k: lk, dx: 0, dy: 0 }, words: null, w: lw, h: lh };
  // The words' letters are about a third of the logo high, never so long that the sign turns into a strip.
  let wh = logo ? Math.max(26, Math.min(44, lh * 0.42)) : 60, wk = wh / Math.max(words.h, 1);
  const most = logo ? Math.max(lw * (wide ? 2.4 : 2), 240) : 460;
  if (words.w * wk > most) { wk = most / words.w; wh = words.h * wk; }
  const ww = words.w * wk;
  if (!logo) return { logo: null, words: { k: wk, dx: 0, dy: 0 }, w: ww, h: wh };
  const gap = TUBE * 7;
  if (wide) {
    const h = Math.max(lh, wh);
    return { logo: { k: lk, dx: 0, dy: (h - lh) / 2 }, words: { k: wk, dx: lw + gap, dy: (h - wh) / 2 }, w: lw + gap + ww, h };
  }
  const w = Math.max(lw, ww);
  return { logo: { k: lk, dx: (w - lw) / 2, dy: 0 }, words: { k: wk, dx: (w - ww) / 2, dy: lh + gap }, w, h: lh + gap + wh };
}

/** The sign's scale and top left in a frame W × H, as big as fits with room around it for the light and the cable. */
export function fitSign(sign: Box, W: number, H: number, room = 0.72): { k: number; x: number; y: number } {
  // A tall frame is narrow: there the sign may take more of the width.
  const k = Math.min((W * (W < H ? 0.86 : room)) / Math.max(sign.w, 1), (H * room * 0.92) / Math.max(sign.h, 1));
  return { k, x: (W - sign.w * k) / 2, y: (H - sign.h * k) / 2 - H * 0.03 };
}

function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l), f = (n: number) => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return rgbToHex([f(0), f(8), f(4)] as RGB);
}

/** Warm white neon, for a kit with no color in it. */
export const WHITE_NEON = "#FFF1DC";

/**
 * The tube colors from a kit's palette: the most colorful of its colors for the logo, the next hue for the words, or
 * warm white when there is no other (a cream or grey is a white, not a color). A color too dark to glow is lifted,
 * keeping its hue. A palette of greys and black lights up all in warm white.
 */
export function neonColors(palette: string[]): { logo: string; words: string } {
  const lit = palette.map((c) => { const [h, s, l] = hsl(hexToRgb(c)); return { h, s, l, score: s * (1 - Math.abs(l - 0.55)) }; })
    .filter((c) => c.s * (1 - Math.abs(2 * c.l - 1)) >= 0.15).sort((a, b) => b.score - a.score);
  const glow = (c: { h: number; s: number; l: number }) => hslToHex(c.h, Math.max(c.s, 0.7), Math.min(0.72, Math.max(c.l, 0.58)));
  if (!lit.length) return { logo: WHITE_NEON, words: WHITE_NEON };
  const other = lit.find((c) => Math.min(Math.abs(c.h - lit[0].h), 360 - Math.abs(c.h - lit[0].h)) > 25);
  return { logo: glow(lit[0]), words: other ? glow(other) : WHITE_NEON };
}

/** How long the video loop is, in seconds. */
export const LOOP_SECONDS = 6;

// Switching on: short bursts while the gas strikes, then the tube holds. [from, to, level], seconds after the switch.
const STRIKE: [number, number, number][] = [[0, 0.05, 1], [0.05, 0.16, 0], [0.16, 0.2, 0.55], [0.2, 0.33, 0.05], [0.33, 0.37, 1], [0.37, 0.45, 0.2]];
const STRUCK = 0.45;

/**
 * How bright a part's tubes are `s` seconds after it is switched on, 0 to 1: a short flicker, then full, settling the
 * last few percent over the next second. `part` 1 strikes a little differently from 0, so logo and words don't blink as one.
 */
export function strike(s: number, part = 0): number {
  if (s < 0) return 0;
  const k = part ? 0.8 : 1;
  for (const [a, b, level] of STRIKE) if (s >= a * k && s < b * k) return level;
  return s < STRUCK * k ? 0 : Math.min(1, 0.9 + 0.1 * Math.min(1, (s - STRUCK * k) / 1));
}

/** When each part is switched on in the loop, and when everything goes off again. */
export const ON_AT = [0.45, 1.05] as const;
export const OFF_AT = 5.35;

/**
 * A part's brightness at t seconds of the 6 second loop: dark, the logo strikes, then the words, both hold, and a
 * quick fade to dark before the end, so the clip loops without a jump.
 */
export function loopPower(t: number, part: 0 | 1): number {
  const at = ((t % LOOP_SECONDS) + LOOP_SECONDS) % LOOP_SECONDS;
  if (at >= OFF_AT) return Math.max(0, 1 - (at - OFF_AT) / 0.14);
  return strike(at - ON_AT[part], part);
}

export const WALLS = ["brick", "concrete", "tile", "glass"] as const;
export type Wall = (typeof WALLS)[number];
export const WALL_NAME: Record<Wall, string> = { brick: "Brick", concrete: "Concrete", tile: "Tile", glass: "Dark glass" };

export const PARTS = ["both", "logo", "words"] as const;
export type Parts = (typeof PARTS)[number];
export const PARTS_NAME: Record<Parts, string> = { both: "Logo and words", logo: "Logo", words: "Words" };

/** The words' longest length: the brand game's title, so one link carries both. */
export const WORDS_MAX = LIMITS.title;
export const cleanSignWords = (v: unknown) => cleanWords(v, WORDS_MAX);

type Look = { wall: Wall; parts: Parts };

/** The share link: a ready-made kit by its id with the words in the address, or the whole sign packed after the # in /play's format. */
export function neonLink(origin: string, look: Look, kit: { id: string; words: string } | { packed: string }): string {
  const q = new URLSearchParams({ wall: look.wall });
  if (look.parts !== "both") q.set("show", look.parts);
  if ("packed" in kit) return `${origin}/neon?${q}#${kit.packed}`;
  q.set("kit", kit.id);
  if (kit.words) q.set("t", kit.words);
  return `${origin}/neon?${q}`;
}

/** What a /neon address asks for. Without a kit or a packed sign it is the maker; with one it opens the sign full screen. */
export function readNeonLink(search: string, hash: string): Look & { kit: string | null; words: string; packed: string | null } {
  const q = new URLSearchParams(search), wall = q.get("wall") as Wall, parts = q.get("show") as Parts, packed = hash.replace(/^#/, "");
  return {
    wall: WALLS.includes(wall) ? wall : "brick",
    parts: PARTS.includes(parts) ? parts : "both",
    kit: q.get("kit") || null,
    words: cleanSignWords(q.get("t")),
    packed: packed.length > 1 ? packed : null,
  };
}
