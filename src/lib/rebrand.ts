import { hexToRgb, type RGB } from "./color.ts";
import type { Kit } from "./kit.ts";
import type { Rect } from "./layout.ts";
import type { Doc, LogoNode, Paint } from "./design/model.ts";
import { paintHex } from "./design/model.ts";
import { normalize } from "./design/ops.ts";

/**
 * Rebrand all (/rebrand): every saved design and every old post picture moved from one kit to another.
 *
 * A design stores colors as kit roles and type as kit faces, so the new kit recolors and retypes it by itself; what is
 * left is the logo, whose box has to take the new logo's ratio without leaving its place. A post picture is pixels, so
 * its colors are mapped role by role (with the soft edges between two kit colors) and the old logo is searched for and
 * swapped where it stands on a plain ground. Pure, so it is tested; the page draws and stores.
 */

// ---- designs ------------------------------------------------------------------------------------------------------

/** Which side of a box a logo hugs: the edge it is nearest (in thirds of its parent), else its middle. */
const anchor = (at: number, size: number, room: number): 0 | 0.5 | 1 => {
  const mid = at + size / 2;
  return mid < room / 3 ? 0 : mid > (room * 2) / 3 ? 1 : 0.5;
};

/**
 * The new logo's box in place of an old one: the same area (so it weighs the same), the new ratio, held at the side of
 * its parent the old one sat nearest (a logo in a corner stays in that corner). Never wider or taller than 90% of the room.
 */
export function fitLogo(old: Rect, room: { w: number; h: number } | null, aspect: number): Rect {
  const area = old.w * old.h;
  let w = Math.sqrt(area * aspect), h = w / aspect;
  if (room) { const k = Math.min(1, (room.w * 0.9) / w, (room.h * 0.9) / h); w *= k; h *= k; }
  const ax = room ? anchor(old.x, old.w, room.w) : 0.5, ay = room ? anchor(old.y, old.h, room.h) : 0.5;
  return { x: old.x + (old.w - w) * ax, y: old.y + (old.h - h) * ay, w, h };
}

/** A design in the new kit: every logo refitted to the new ratio in its place, then text re-measured in the new type. */
export function rebrandDoc(d: Doc, kit: Kit): Doc {
  const nodes = { ...d.nodes };
  for (const n of Object.values(d.nodes)) {
    if (n.type !== "logo") continue;
    const p = n.parent ? d.nodes[n.parent] : null;
    nodes[n.id] = { ...n, ...fitLogo(n, p ? { w: p.w, h: p.h } : null, kit.logo.aspect) } as LogoNode;
  }
  return normalize({ ...d, nodes }, kit);
}

// ---- pictures: colors ---------------------------------------------------------------------------------------------

const ROLES: Paint[] = ["ground", "accent", "text", "extra"];

/** Each color of the old kit with the color of the same role in the new one (a role the new kit lacks takes its nearest). */
export function colorPairs(from: Kit, to: Kit): { from: string; to: string; role: Paint }[] {
  return ROLES.filter((r) => from.colors.some((c) => c.role === r)).map((role) => ({ role, from: paintHex(from, role), to: paintHex(to, role) }));
}

/** How far a pixel may sit from the old kit colors (or the line between two of them) and still count as one. */
export const COLOR_TOLERANCE = 26;
/** A pixel this close to one end of a pair is that kit color itself. */
const PURE = 0.06;

type Match = { i: number; j: number; t: number; off: RGB } | null;

/** The nearest old kit color, or the nearest point on the line between two of them (a soft edge or a fade), within tolerance. */
function matchOf(p: RGB, cs: RGB[], tol: number): Match {
  let best: Match = null, bestD = tol * tol;
  for (let i = 0; i < cs.length; i++) for (let j = i; j < cs.length; j++) {
    const a = cs[i], b = cs[j], v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], vv = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
    const t = vv ? Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1] + (p[2] - a[2]) * v[2]) / vv)) : 0;
    const off: RGB = [p[0] - a[0] - t * v[0], p[1] - a[1] - t * v[1], p[2] - a[2] - t * v[2]];
    const d = off[0] * off[0] + off[1] * off[1] + off[2] * off[2];
    if (d <= bestD) { bestD = d; best = { i, j, t, off }; }
  }
  return best;
}

const isPure = (m: NonNullable<Match>) => m.i === m.j || m.t < PURE || m.t > 1 - PURE;

/**
 * Recolors RGBA pixels in place from the old kit to the new one. A pixel at a kit color takes the new color of that role;
 * a pixel between two kit colors (an anti-aliased edge, a fade) takes the same mix of their new colors, but only when its
 * patch runs from one of the two to the other, so the greys of a photo that sits on a black ground are not taken for a
 * fade. Whatever is off the kit (photos, other colors) is left. Returns the share of pixels that changed.
 */
export function recolor(px: Uint8ClampedArray, w: number, h: number, pairs: { from: string; to: string }[], tol = COLOR_TOLERANCE): number {
  const cs = pairs.map((p) => hexToRgb(p.from)), ns = pairs.map((p) => hexToRgb(p.to));
  const n = w * h, ids = new Int32Array(n).fill(-1), matches: NonNullable<Match>[] = [], seen = new Map<number, number>();
  for (let k = 0; k < n; k++) {
    if (px[k * 4 + 3] === 0) continue;
    const key = (px[k * 4] << 16) | (px[k * 4 + 1] << 8) | px[k * 4 + 2];
    let id = seen.get(key);
    if (id === undefined) {
      const m = matchOf([px[k * 4], px[k * 4 + 1], px[k * 4 + 2]], cs, tol);
      id = m ? matches.push(m) - 1 : -1;
      seen.set(key, id);
    }
    ids[k] = id;
  }
  // Pure kit pixels are in. A patch of mixes of colors i and j is in when it touches pure i and pure j (an edge or a fade
  // runs from one to the other); a patch that only borders one of them is a picture of its own.
  const take = new Uint8Array(n), pureOf = (k: number) => { const m = matches[ids[k]]; return m.i === m.j || m.t < PURE ? m.i : m.j; };
  const pure = (k: number) => ids[k] >= 0 && isPure(matches[ids[k]]);
  for (let k = 0; k < n; k++) if (pure(k)) take[k] = 1;
  const done = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (done[s] || ids[s] < 0 || take[s]) continue;
    const pair = matches[ids[s]], patch = [s];
    let touches = 0;
    done[s] = 1;
    for (let q = 0; q < patch.length; q++) {
      const k = patch[q], x = k % w;
      for (const nb of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) {
        if (nb < 0 || nb >= n || ids[nb] < 0) continue;
        if (pure(nb)) { touches |= 1 << pureOf(nb); continue; }
        const m = matches[ids[nb]];
        if (done[nb] || m.i !== pair.i || m.j !== pair.j) continue;
        done[nb] = 1; patch.push(nb);
      }
    }
    if (touches & (1 << pair.i) && touches & (1 << pair.j)) for (const k of patch) take[k] = 1;
  }
  let changed = 0;
  for (let k = 0; k < n; k++) {
    if (!take[k]) continue;
    const m = matches[ids[k]], a = ns[m.i], b = ns[m.j];
    for (let c = 0; c < 3; c++) px[k * 4 + c] = a[c] + m.t * (b[c] - a[c]) + m.off[c];
    changed++;
  }
  return n ? changed / n : 0;
}

// ---- pictures: the logo -------------------------------------------------------------------------------------------

export type Pixels = { data: Uint8ClampedArray; w: number; h: number };
type Spot = { u: number; v: number; c: RGB };
export type Found = Rect & { error: number };

/** Sample points of a logo: where it is solid (with its color) and where it is see-through (its holes and edges). */
export function logoSpots(logo: Pixels, most = 160): { solid: Spot[]; clear: Spot[] } {
  const solid: Spot[] = [], clear: Spot[] = [];
  const step = Math.max(1, Math.floor(Math.sqrt((logo.w * logo.h) / (most * 2))));
  for (let y = Math.floor(step / 2); y < logo.h; y += step) for (let x = Math.floor(step / 2); x < logo.w; x += step) {
    const k = (y * logo.w + x) * 4, a = logo.data[k + 3];
    const s = { u: (x + 0.5) / logo.w, v: (y + 0.5) / logo.h, c: [logo.data[k], logo.data[k + 1], logo.data[k + 2]] as RGB };
    if (a > 230) solid.push(s); else if (a < 20) clear.push(s);
  }
  const thin = <T>(xs: T[], m: number) => (xs.length <= m ? xs : xs.filter((_, i) => i % Math.ceil(xs.length / m) === 0));
  const spread = <T>(xs: T[]) => xs.map((x, i) => [x, (i * 7919) % 104729] as const).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  return { solid: spread(thin(solid, most)), clear: thin(clear, Math.round(most / 2)) };
}

const at = (img: Pixels, x: number, y: number): RGB => {
  const k = (Math.min(img.h - 1, Math.max(0, Math.round(y))) * img.w + Math.min(img.w - 1, Math.max(0, Math.round(x)))) * 4;
  return [img.data[k], img.data[k + 1], img.data[k + 2]];
};
const diff = (a: RGB, b: RGB) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 765;

/**
 * How well the logo's colors match the picture in box r (0 is exact, 1 is opposite). A logo of one flat color would
 * match any patch of that color, so its see-through spots must differ from its solid ones in the picture: else 1.
 */
function errorAt(img: Pixels, s: { solid: Spot[]; clear: Spot[] }, r: Rect, giveUp = Infinity): number {
  const d = img.data, W = img.w, H = img.h;
  const k = (u: number, v: number) => (Math.min(H - 1, Math.max(0, Math.round(r.y + v * r.h))) * W + Math.min(W - 1, Math.max(0, Math.round(r.x + u * r.w)))) * 4;
  let e = 0;
  for (let i = 0; i < s.solid.length; i++) {
    const p = s.solid[i], q = k(p.u, p.v);
    e += (Math.abs(d[q] - p.c[0]) + Math.abs(d[q + 1] - p.c[1]) + Math.abs(d[q + 2] - p.c[2])) / 765;
    if ((i & 7) === 7 && e / (i + 1) > giveUp) return 1;
  }
  e /= s.solid.length;
  if (s.clear.length >= 6) {
    let apart = 0;
    for (const p of s.clear) {
      const here = at(img, r.x + p.u * r.w, r.y + p.v * r.h);
      let m = 1;
      for (let i = 0; i < Math.min(24, s.solid.length); i++) m = Math.min(m, diff(here, s.solid[i].c));
      apart += m;
    }
    if (apart / s.clear.length < 0.06) return 1;
  }
  return e;
}

/** A logo counts as found below this error. */
export const FOUND_BELOW = 0.1;

/**
 * Where the old logo stands in a picture, at the kit's ratio and upright, between 5% and 50% of the picture's short
 * side: a coarse search on every 2nd pixel at sizes 10% apart, then a fine one around the best. Null when it is not there.
 */
export function findLogo(img: Pixels, logo: Pixels, aspect: number): Found | null {
  const s = logoSpots(logo);
  if (s.solid.length < 8) return null;
  const short = Math.min(img.w, img.h);
  let best: Found | null = null;
  const tryBox = (r: Rect) => {
    if (r.x < 0 || r.y < 0 || r.x + r.w > img.w || r.y + r.h > img.h) return;
    const e = errorAt(img, s, r, best ? best.error * 1.6 : 0.35);
    if (!best || e < best.error) best = { ...r, error: e };
  };
  for (let h = short * 0.05; h <= short * 0.5; h *= 1.1) {
    const w = h * aspect;
    for (let y = 0; y + h <= img.h; y += 2) for (let x = 0; x + w <= img.w; x += 2) tryBox({ x, y, w, h });
  }
  if (!best) return null;
  for (let round = 0; round < 2; round++) {
    const b: Found = best;
    for (const k of [0.96, 0.98, 1, 1.02, 1.04]) for (let dy = -2; dy <= 2; dy += 0.5) for (let dx = -2; dx <= 2; dx += 0.5) {
      const h = b.h * k, w = h * aspect;
      tryBox({ x: b.x + (b.w - w) / 2 + dx, y: b.y + (b.h - h) / 2 + dy, w, h });
    }
  }
  return (best as Found).error < FOUND_BELOW ? best : null;
}

/**
 * The one color round a box (a ring just outside it), or null when the ring is not plain: a logo standing on a photo
 * or a fade cannot be lifted off cleanly, so it is left.
 */
export function plainAround(img: Pixels, r: Rect, pad = 3): RGB | null {
  const ring: RGB[] = [];
  const x0 = r.x - pad, y0 = r.y - pad, x1 = r.x + r.w + pad, y1 = r.y + r.h + pad;
  for (let i = 0; i <= 24; i++) {
    const fx = x0 + ((x1 - x0) * i) / 24, fy = y0 + ((y1 - y0) * i) / 24;
    for (const [x, y] of [[fx, y0], [fx, y1], [x0, fy], [x1, fy]]) if (x >= 0 && y >= 0 && x < img.w && y < img.h) ring.push(at(img, x, y));
  }
  if (ring.length < 20) return null;
  const mean = [0, 1, 2].map((c) => ring.reduce((a, p) => a + p[c], 0) / ring.length) as RGB;
  return ring.every((p) => diff(p, mean) < 0.05) ? mean.map(Math.round) as RGB : null;
}
