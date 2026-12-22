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

/** How far a pixel may sit from the old kit's colors (or a mix of two or three of them) and still count as one. */
export const COLOR_TOLERANCE = 26;
/** A pixel this close to one kit color is that color itself. */
const PURE = 0.06;

/** A pixel as a mix of old kit colors: their indexes, their weights (adding to 1) and what is left over. */
type Match = { idx: number[]; w: number[]; off: RGB };

const sub = (a: RGB, b: RGB): RGB => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: RGB, b: RGB) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The nearest old kit color, or the nearest mix of two (a soft edge, a fade) or of three (two glows over a ground), within
 * tolerance. A mix of three counts only where its weights all stay between 0 and 1; past that the edges of the mix answer.
 */
function matchOf(p: RGB, cs: RGB[], tol: number): Match | null {
  let best: Match | null = null, bestD = tol * tol;
  const offer = (idx: number[], w: number[], off: RGB) => { const d = dot(off, off); if (d <= bestD) { bestD = d; best = { idx, w, off }; } };
  for (let i = 0; i < cs.length; i++) {
    const d = sub(p, cs[i]);
    offer([i], [1], d);
    for (let j = i + 1; j < cs.length; j++) {
      const e = sub(cs[j], cs[i]), ee = dot(e, e), t = ee ? Math.max(0, Math.min(1, dot(d, e) / ee)) : 0;
      offer([i, j], [1 - t, t], [d[0] - t * e[0], d[1] - t * e[1], d[2] - t * e[2]]);
      for (let k = j + 1; k < cs.length; k++) {
        const f = sub(cs[k], cs[i]), ef = dot(e, f), ff = dot(f, f), det = ee * ff - ef * ef;
        if (Math.abs(det) < 1e-6) continue;
        const s = (dot(d, e) * ff - dot(d, f) * ef) / det, u = (dot(d, f) * ee - dot(d, e) * ef) / det;
        if (s < 0 || u < 0 || s + u > 1) continue;
        offer([i, j, k], [1 - s - u, s, u], [d[0] - s * e[0] - u * f[0], d[1] - s * e[1] - u * f[1], d[2] - s * e[2] - u * f[2]]);
      }
    }
  }
  return best;
}

/** The kit color a pixel is, when it is one (-1 for a mix). */
const pureOf = (m: Match) => { const top = m.w.indexOf(Math.max(...m.w)); return m.w[top] > 1 - PURE ? m.idx[top] : -1; };
/** A patch counts as smooth below this mean step between neighbors (summed over the three channels). */
const SMOOTH = 6;

/**
 * Recolors RGBA pixels in place from the old kit to the new one. A pixel at a kit color takes the new color of that role;
 * a mix of kit colors (an anti-aliased edge, a fade, a glow) takes the same mix of their new colors. Mixes come in patches,
 * and a patch is taken only when it borders a pure kit color and is either an edge (most of it touches one) or smooth (a
 * fade or a glow): a photo is neither, so its greys are not taken for a fade. Whatever is off the kit stays. Returns the
 * share of pixels that changed.
 */
export function recolor(px: Uint8ClampedArray, w: number, h: number, pairs: { from: string; to: string }[], tol = COLOR_TOLERANCE): number {
  const cs = pairs.map((p) => hexToRgb(p.from)), ns = pairs.map((p) => hexToRgb(p.to));
  const n = w * h, ids = new Int32Array(n).fill(-1), matches: Match[] = [], pures: number[] = [], seen = new Map<number, number>();
  for (let k = 0; k < n; k++) {
    if (px[k * 4 + 3] === 0) continue;
    const key = (px[k * 4] << 16) | (px[k * 4 + 1] << 8) | px[k * 4 + 2];
    let id = seen.get(key);
    if (id === undefined) {
      const m = matchOf([px[k * 4], px[k * 4 + 1], px[k * 4 + 2]], cs, tol);
      id = m ? matches.push(m) - 1 : -1;
      if (m) pures.push(pureOf(m));
      seen.set(key, id);
    }
    ids[k] = id;
  }
  const take = new Uint8Array(n), pure = (k: number) => ids[k] >= 0 && pures[ids[k]] >= 0;
  for (let k = 0; k < n; k++) if (pure(k)) take[k] = 1;
  const done = new Uint8Array(n), step = (a: number, b: number) => Math.abs(px[a * 4] - px[b * 4]) + Math.abs(px[a * 4 + 1] - px[b * 4 + 1]) + Math.abs(px[a * 4 + 2] - px[b * 4 + 2]);
  for (let s = 0; s < n; s++) {
    if (done[s] || ids[s] < 0 || take[s]) continue;
    const patch = [s];
    let touches = false, edge = 0, steps = 0, links = 0;
    done[s] = 1;
    for (let q = 0; q < patch.length; q++) {
      const k = patch[q], x = k % w;
      let byPure = false;
      for (const nb of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) {
        if (nb < 0 || nb >= n || ids[nb] < 0) continue;
        if (pure(nb)) { touches = byPure = true; continue; }
        steps += step(k, nb); links++;
        if (done[nb]) continue;
        done[nb] = 1; patch.push(nb);
      }
      if (byPure) edge++;
    }
    if (touches && (edge * 2 >= patch.length || steps / Math.max(1, links) < SMOOTH)) for (const k of patch) take[k] = 1;
  }
  let changed = 0;
  for (let k = 0; k < n; k++) {
    if (!take[k]) continue;
    const m = matches[ids[k]];
    for (let c = 0; c < 3; c++) px[k * 4 + c] = m.idx.reduce((a, i, j) => a + m.w[j] * ns[i][c], 0) + m.off[c];
    changed++;
  }
  return n ? changed / n : 0;
}

// ---- pictures: the logo -------------------------------------------------------------------------------------------

export type Pixels = { data: Uint8ClampedArray; w: number; h: number };
type Spot = { dx: number; dy: number; c: RGB };
type Spots = { w: number; h: number; solid: Spot[]; clear: Spot[] };
export type Found = Rect & { error: number };

/** Sample points of the logo drawn at one size: where it is solid (with its color) and where it is see-through. */
export function logoSpots(logo: Pixels, most = 160): Spots {
  const solid: Spot[] = [], clear: Spot[] = [];
  for (let y = 0; y < logo.h; y++) for (let x = 0; x < logo.w; x++) {
    const k = (y * logo.w + x) * 4, a = logo.data[k + 3], s = { dx: x, dy: y, c: [logo.data[k], logo.data[k + 1], logo.data[k + 2]] as RGB };
    if (a > 200) solid.push(s); else if (a < 10) clear.push(s);
  }
  const thin = <T>(xs: T[], m: number) => (xs.length <= m ? xs : xs.filter((_, i) => i % Math.ceil(xs.length / m) === 0));
  // Spread out, so the first few already cover the whole logo and a wrong spot is dropped early.
  const spread = <T>(xs: T[]) => xs.map((x, i) => [x, (i * 7919) % 104729] as const).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  return { w: logo.w, h: logo.h, solid: spread(thin(solid, most)), clear: thin(clear, Math.round(most / 2)) };
}

const at = (img: Pixels, x: number, y: number): RGB => {
  const k = (Math.min(img.h - 1, Math.max(0, Math.round(y))) * img.w + Math.min(img.w - 1, Math.max(0, Math.round(x)))) * 4;
  return [img.data[k], img.data[k + 1], img.data[k + 2]];
};
const diff = (a: RGB, b: RGB) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 765;

/**
 * How well the logo's colors match the picture with its corner at (x, y) (0 is exact, 1 is opposite). A dark logo on a
 * dark ground, or a logo of one flat color, would match any patch of that color, so the match must be far better than
 * the picture's own ground there (read at the logo's see-through spots) would be: else 1.
 */
function errorAt(img: Pixels, s: Spots, x: number, y: number, giveUp = Infinity): number {
  const d = img.data, W = img.w;
  let e = 0;
  for (let i = 0; i < s.solid.length; i++) {
    const p = s.solid[i], q = ((y + p.dy) * W + x + p.dx) * 4;
    e += (Math.abs(d[q] - p.c[0]) + Math.abs(d[q + 1] - p.c[1]) + Math.abs(d[q + 2] - p.c[2])) / 765;
    if ((i & 7) === 7 && e / (i + 1) > giveUp) return 1;
  }
  e /= s.solid.length;
  if (s.clear.length >= 6) {
    let ground = 0;
    const n = Math.min(48, s.solid.length);
    for (let i = 0; i < n; i++) { const c = s.clear[(i * 7) % s.clear.length]; ground += diff(at(img, x + c.dx, y + c.dy), s.solid[i].c); }
    ground /= n;
    if (ground < 0.08 || e > ground * 0.4) return 1;
  }
  return e;
}

/** A logo counts as found below this error. */
export const FOUND_BELOW = 0.1;

/**
 * Where the old logo stands in a picture, upright and at the kit's ratio, between 4% (and at least 16 px) and 50% of the picture's short side.
 * `logoAt(h)` draws the logo h pixels tall, so thin strokes line up at every size. A coarse search (steps of about a
 * 14th of the logo, sizes 10% apart), then a fine one around the best. Null when it is not there.
 */
export function findLogo(img: Pixels, logoAt: (h: number) => Pixels | null, aspect: number): Found | null {
  const cache = new Map<number, Spots | null>();
  const spots = (h: number) => {
    const k = Math.max(4, Math.round(h));
    if (!cache.has(k)) { const l = logoAt(k); const s = l && logoSpots(l); cache.set(k, s && s.solid.length >= 8 ? s : null); }
    return cache.get(k)!;
  };
  const short = Math.min(img.w, img.h);
  let best: (Found & { stride: number }) | null = null;
  const tryAt = (s: Spots, x: number, y: number, stride: number) => {
    if (x < 0 || y < 0 || x + s.w > img.w || y + s.h > img.h) return;
    const e = errorAt(img, s, x, y, best ? best.error * 1.6 : 0.35);
    if (!best || e < best.error) best = { x, y, w: s.w, h: s.h, error: e, stride };
  };
  // Below 16 px a logo has too few pixels to tell from a patch of its color.
  for (let h = Math.max(16, short * 0.04); h <= short * 0.5 && h * aspect <= img.w; h *= 1.1) {
    const s = spots(h);
    if (!s) continue;
    const stride = Math.max(1, Math.round(h / 14));
    for (let y = 0; y + s.h <= img.h; y += stride) for (let x = 0; x + s.w <= img.w; x += stride) tryAt(s, x, y, stride);
  }
  if (!best) return null;
  const b = best as Found & { stride: number }, cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = b.stride + 1;
  for (let k = 0.9; k <= 1.101; k += 0.02) {
    const s = spots(b.h * k);
    if (!s) continue;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) tryAt(s, Math.round(cx - s.w / 2) + dx, Math.round(cy - s.h / 2) + dy, 1);
  }
  const f = best as Found & { stride: number };
  return f.error < FOUND_BELOW ? { x: f.x, y: f.y, w: f.w, h: f.h, error: f.error } : null;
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
