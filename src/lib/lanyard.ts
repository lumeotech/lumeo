import { contrast } from "./color.ts";
import { cleanWords, type Pixels } from "./game/link.ts";

/**
 * /lanyard: an event badge on a lanyard. Two parts, both pure. The rig is the physics: a strap of linked points that can
 * go slack but never past its length, and a stiff card under it on a swivel that the strap turns back to the front. It
 * runs in fixed steps, so the same grab and throw always give the same swing. The plan is the print: where the logo,
 * the name, the role and the number go, and how large. Lengths are inches, times are seconds, y is up in the rig and
 * down in the plan.
 */
export type V3 = [number, number, number];
export type Quat = [number, number, number, number];

/** The card, its slot (from the top edge) and how far above the card the swivel sits. */
export const CARD = { w: 3.375, h: 5.25, t: 0.15, r: 0.3 } as const, SLOT = { y: 0.34, w: 0.72, h: 0.17 } as const, CLIP = 1.3;
export const STEP = 1 / 60, LINKS = 22;
/** Substeps to a step, gravity (slower than the real thing, so the eye can follow), and the slack a taut strap still has. */
const SUB = 12, G = 250, SLACK = 1.01;
/** Swivel: how hard the strap turns the card back, and how fast the turning dies. The card's own moments of inertia per mass. */
const TURN_BACK = 13, TURN_DRAG = 1.15, I: V3 = [(CARD.h ** 2 + CARD.t ** 2) / 12, CARD.w ** 2 / 12, (CARD.h ** 2 + CARD.w ** 2) / 12];
export const SWIVEL: V3 = [0, CARD.h / 2 + CLIP, 0];

/** `p`: the strap from the hook (0) to the swivel (LINKS). `twist`: turns of the card in radians, not wrapped at a full one. */
export type Rig = { hook: V3; len: number; p: Float64Array; v: Float64Array; c: V3; vc: V3; q: Quat; w: V3; twist: number };
export type Pose = { p: Float64Array; c: V3; q: Quat; twist: number };
/** A finger on the card: the spot on the card it holds (card inches from the middle) and where it is now. */
export type Hand = { at: V3; to: V3 };

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a: Quat, b: Quat): Quat => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const unit = (q: Quat): Quat => { const l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
export const spin = (q: Quat, v: V3): V3 => { const u: V3 = [q[0], q[1], q[2]], t = cross(u, v); return add(add(v, t, 2 * q[3]), cross(u, t), 2); };
const back = (q: Quat, v: V3) => spin([-q[0], -q[1], -q[2], q[3]], v);
const nudge = (q: Quat, r: V3): Quat => { const d = mul([r[0] / 2, r[1] / 2, r[2] / 2, 0], q); return unit([q[0] + d[0], q[1] + d[1], q[2] + d[2], q[3] + d[3]]); };

/** A badge hanging still from `hook`, front to the viewer. */
export function hang(len: number, hook: V3 = [0, 0, 0]): Rig {
  const p = new Float64Array((LINKS + 1) * 3);
  for (let i = 0; i <= LINKS; i++) { p[i * 3] = hook[0]; p[i * 3 + 1] = hook[1] - (len * i) / LINKS; p[i * 3 + 2] = hook[2]; }
  return { hook: [...hook], len, p, v: new Float64Array(p.length), c: [hook[0], hook[1] - len - SWIVEL[1], hook[2]], vc: [0, 0, 0], q: [0, 0, 0, 1], w: [0, 0, 0], twist: 0 };
}

/** What a push of size 1 along `n` at `r` from the card's middle moves there, for a card of mass 1. */
function give(q: Quat, r: V3, n: V3) { const m = back(q, cross(r, n)); return 1 + m[0] ** 2 / I[0] + m[1] ** 2 / I[1] + m[2] ** 2 / I[2]; }
/** Moves and turns the card so that the spot `r` from its middle goes `d`, or part of it. */
function shift(s: Rig, r: V3, d: V3, part = 1) {
  const l = Math.hypot(...d);
  if (l < 1e-9) return;
  const n: V3 = [d[0] / l, d[1] / l, d[2] / l], k = (l * part) / give(s.q, r, n), m = back(s.q, cross(r, n));
  s.c = add(s.c, n, k); s.q = nudge(s.q, spin(s.q, [(m[0] * k) / I[0], (m[1] * k) / I[1], (m[2] * k) / I[2]]));
}

/** Spots on a card that can knock against another: the corners, and the edges between them. `THICK` is more than the card, so fast ones do not slip through. */
const RIM: V3[] = [-1, 0, 1].flatMap((x) => [-1, -0.5, 0, 0.5, 1].flatMap((y) => (x === 0 && Math.abs(y) < 1 ? [] : [[(x * CARD.w) / 2, (y * CARD.h) / 2, 0] as V3]))), THICK = 0.34;
function knock(a: Rig, b: Rig) {
  if (Math.hypot(...sub(a.c, b.c)) > Math.hypot(CARD.w, CARD.h)) return;
  for (const spot of RIM) {
    const r = spin(a.q, spot), at = back(b.q, sub(add(a.c, r), b.c)), room: V3 = [CARD.w / 2 - Math.abs(at[0]), CARD.h / 2 - Math.abs(at[1]), THICK - Math.abs(at[2])];
    if (Math.min(...room) <= 0) continue;
    const side = room[0] < room[2] ? 0 : 2, n: V3 = [0, 0, 0];
    n[side] = Math.sign(at[side]) || 1;
    const out = spin(b.q, n), rb = spin(b.q, at), wa = give(a.q, r, out), wb = give(b.q, rb, out), d = room[side];
    shift(a, r, [out[0] * d, out[1] * d, out[2] * d], wa / (wa + wb)); shift(b, rb, [-out[0] * d, -out[1] * d, -out[2] * d], wb / (wa + wb));
  }
}

/** One step of 1/60 s for badges that hang next to each other. `drag` above 1 brings them to rest sooner. */
export function step(rigs: Rig[], hands: (Hand | null)[] = [], drag = 1): void {
  const h = STEP / SUB;
  for (let k = 0; k < SUB; k++) {
    const was = rigs.map((s) => ({ c: s.c, q: s.q, p: s.p.slice() }));
    for (const s of rigs) {
      const speed = Math.hypot(...s.vc), slow = Math.exp(-h * drag * (0.3 + 0.004 * speed));
      s.vc = [s.vc[0] * slow, s.vc[1] * slow - G * h, s.vc[2] * slow];
      const own = back(s.q, s.w), still = Math.exp(-h * drag * 0.8);
      own[0] *= still; own[2] *= still; own[1] = own[1] * Math.exp(-h * drag * TURN_DRAG) - TURN_BACK * s.twist * h;
      s.w = spin(s.q, own);
      s.c = add(s.c, s.vc, h); s.q = nudge(s.q, [s.w[0] * h, s.w[1] * h, s.w[2] * h]);
      for (let i = 3; i < s.p.length; i++) { s.v[i] = s.v[i] * Math.exp(-h * drag * 2.5) - (i % 3 === 1 ? G * h : 0); s.p[i] += s.v[i] * h; }
    }
    rigs.forEach((s, i) => { const hand = hands[i]; if (hand) { const r = spin(s.q, hand.at); shift(s, r, sub(hand.to, add(s.c, r)), 0.22); } });
    for (let i = 0; i < rigs.length; i++) for (let j = 0; j < rigs.length; j++) if (i !== j) knock(rigs[i], rigs[j]);
    rigs.forEach((s, i) => {
      // The strap cannot be longer than it is, whatever the hand wants.
      for (let m = 0; m < 4; m++) { const r = spin(s.q, SWIVEL), d = sub(add(s.c, r), s.hook), l = Math.hypot(...d); if (l <= s.len) break; shift(s, r, [(d[0] / l) * (s.len - l), (d[1] / l) * (s.len - l), (d[2] / l) * (s.len - l)]); }
      s.vc = [(s.c[0] - was[i].c[0]) / h, (s.c[1] - was[i].c[1]) / h, (s.c[2] - was[i].c[2]) / h];
      const q0 = was[i].q, d = mul(s.q, [-q0[0], -q0[1], -q0[2], q0[3]]), sign = (d[3] < 0 ? -2 : 2) / h;
      s.w = [d[0] * sign, d[1] * sign, d[2] * sign];
      const now = 2 * Math.atan2(s.q[1], s.q[3]);
      s.twist = now + Math.PI * 2 * Math.round((s.twist - now) / (Math.PI * 2));
      follow(s, was[i].p, h);
    });
  }
}

/** The strap weighs next to nothing: it falls and trails on its own, held between the hook and the swivel. */
function follow(s: Rig, was: Float64Array, h: number) {
  const { p } = s, link = (s.len * SLACK) / LINKS, end = add(s.c, spin(s.q, SWIVEL));
  for (let c = 0; c < 3; c++) { p[c] = s.hook[c]; p[LINKS * 3 + c] = end[c]; }
  // Webbing does not fold sharply.
  for (let i = 1; i < LINKS; i++) for (let c = 0; c < 3; c++) p[i * 3 + c] += 0.12 * ((p[i * 3 - 3 + c] + p[i * 3 + 3 + c]) / 2 - p[i * 3 + c]);
  const pull = (i: number, to: number) => {
    const x = p[i * 3] - p[to * 3], y = p[i * 3 + 1] - p[to * 3 + 1], z = p[i * 3 + 2] - p[to * 3 + 2], l = Math.hypot(x, y, z);
    if (l <= link) return 0;
    const k = link / l; p[i * 3] = p[to * 3] + x * k; p[i * 3 + 1] = p[to * 3 + 1] + y * k; p[i * 3 + 2] = p[to * 3 + 2] + z * k;
    return l / link - 1;
  };
  for (let m = 0; m < 40; m++) { let worst = 0; for (let i = LINKS - 1; i > 0; i--) worst = Math.max(worst, pull(i, i + 1)); for (let i = 1; i < LINKS; i++) worst = Math.max(worst, pull(i, i - 1)); if (worst < 1e-3) break; }
  for (let i = 3; i < p.length; i++) s.v[i] = (p[i] - was[i]) / h;
}

/** A flick: the card gets speed (inches a second) and spin (radians a second about its own long axis). */
export function flick(s: Rig, speed: V3, turn = 0) { s.vc = add(s.vc, speed); s.w = add(s.w, spin(s.q, [0, turn, 0])); }
/** Let go of by a hand going that fast: a real throw leaves the fingers with more speed than a small screen shows, and with a turn to the side it went. Set down slowly, it only hangs. `most`: the top speed. */
export function toss(s: Rig, [x, y]: [number, number], most = 66) {
  const fast = Math.hypot(x, y);
  if (fast < 3.5) return;
  const k = Math.min(2, most / fast);
  s.vc = [0, 0, 0]; s.w = [0, 0, 0]; flick(s, [x * k, y * k * 0.6, Math.min(30, fast * 0.8)], Math.sign(x || 1) * Math.min(18, 11 + fast * 0.25));
}
export const still = (s: Rig) => Math.hypot(...s.vc) < 0.25 && Math.hypot(...s.w) < 0.06 && Math.abs(s.twist) < 0.02 && Math.hypot(s.c[0] - s.hook[0], s.c[2] - s.hook[2]) < 0.1;
/** How much longer than its length the strap is now: 1 is just taut. */
export function stretch(s: Rig) { let l = 0; for (let i = 0; i < LINKS; i++) l += Math.hypot(s.p[i * 3 + 3] - s.p[i * 3], s.p[i * 3 + 4] - s.p[i * 3 + 1], s.p[i * 3 + 5] - s.p[i * 3 + 2]); return l / s.len; }

export const poseOf = (s: Rig): Pose => ({ p: s.p.slice(), c: [...s.c], q: [...s.q], twist: s.twist });
/** The badge between two steps, for shutters and screens that do not run at 60. */
export function between(a: Pose, b: Pose, k: number): Pose {
  const m = (x: number, y: number) => x + (y - x) * k, s = a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3] < 0 ? -1 : 1;
  return { p: a.p.map((v, i) => m(v, b.p[i])), c: a.c.map((v, i) => m(v, b.c[i])) as V3, q: unit(a.q.map((v, i) => m(v, b.q[i] * s)) as Quat), twist: m(a.twist, b.twist) };
}

/** A swing that begins and ends at rest, for a video that loops: `frames` moments at 30 a second, a pose for every badge. */
export function loop(hooks: V3[], len: number, frames: number): Pose[][] {
  const rigs = hooks.map((h) => hang(len, h)), rest = rigs.map(poseOf), out: Pose[][] = [];
  // Neighbors start towards each other.
  rigs.forEach((s, i) => { const way = i % 2 ? -1 : 1; flick(s, [27 * way, 0, 16], 17 * way); });
  // The first moment is the picture a feed shows, so the badge hangs still in it.
  const wait = 8;
  for (let f = 0; f < frames; f++) {
    if (f < wait) { out.push(rest); continue; }
    const k = f / frames, u = Math.min(1, Math.max(0, (k - 0.8) / 0.2)), ease = u * u * (3 - 2 * u);
    // From a still badge into the flick within three frames, and the last of the swing let go before the loop closes.
    out.push(rigs.map((s, i) => between(rest[i], between(poseOf(s), rest[i], ease), Math.min(1, (f - wait) / 3))));
    for (let i = 0; i < 2; i++) step(rigs, [], 1 + 3 * k);
  }
  return out;
}

// The print. Everything below is in inches from the card's top left corner.

export const LAYOUTS = ["poster", "sideways", "number"] as const;
export type LanyardLayout = (typeof LAYOUTS)[number];
export const LAYOUT_NAME: Record<LanyardLayout, string> = { poster: "Big logo", sideways: "Sideways", number: "Big number" };
export const NAME_MAX = 48, ROLE_MAX = 28, MARK_MAX = 6;
export type Design = { layout: LanyardLayout; role: string; mark: string; foil: boolean };
export const cleanDesign = (d: Partial<Record<keyof Design, unknown>>): Design => ({ layout: LAYOUTS.find((l) => l === d.layout) ?? "poster", role: cleanWords(d.role, ROLE_MAX), mark: cleanWords(d.mark, MARK_MAX), foil: d.foil !== false });
export const cleanName = (v: unknown) => cleanWords(v, NAME_MAX);

/** Widths the badge's typeface comes in, in percent; a name takes the one that fills its box best. */
export const WIDTHS = [62.5, 75, 87.5, 100, 112.5, 125] as const;
/** Size of the ink of `text` at type size 1 and the given width: how wide, how far above and below the line. */
export type Measure = (text: string, width: number) => { w: number; up: number; down: number };
export type Box = { x: number; y: number; w: number; h: number };
export type Fit = { lines: { text: string; x: number; y: number }[]; size: number; width: number };

const GAP = 0.13;
function splits(text: string): string[][] {
  const words = text.split(" "), out = [[text]];
  for (let i = 1; i < words.length; i++) out.push([words.slice(0, i).join(" "), words.slice(i).join(" ")]);
  // A long run without spaces (Japanese, Thai, a handle) may break anywhere, between whole letters.
  const seg = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map((s) => s.segment);
  if (words.length === 1 && seg.length > 14) { const m = Math.ceil(seg.length / 2); out.push([seg.slice(0, m).join(""), seg.slice(m).join("")]); }
  return out;
}
/** The largest setting of `text` whose ink stays inside `box`, on one line or two. `most`: the largest type size; `align`: left, or right. */
export function fit(text: string, box: Box, measure: Measure, { most = Infinity, lines = 2, align = "left", low = false }: { most?: number; lines?: number; align?: "left" | "right"; /** Sits on the box's floor instead of its middle. */ low?: boolean } = {}): Fit | null {
  if (!text) return null;
  let best: (Fit & { fill: number }) | null = null;
  for (const set of splits(text).filter((s) => s.length <= lines)) for (const width of WIDTHS) {
    const m = set.map((t) => measure(t, width)), wide = Math.max(...m.map((v) => v.w), 1e-6), tall = m.reduce((a, v) => a + v.up + v.down, 0) + GAP * (set.length - 1);
    const size = Math.min(most, box.w / wide, box.h / Math.max(tall, 1e-6)), fill = size * tall * m.reduce((a, v) => a + v.w, 0) / set.length;
    if (best && fill * size <= best.fill) continue;
    let y = box.y + (box.h - tall * size) * (low ? 1 : 0.5);
    best = { size, width, fill: fill * size, lines: set.map((t, i) => { y += m[i].up * size; const line = { text: t, x: box.x + (align === "right" ? box.w - m[i].w * size : 0), y }; y += (m[i].down + GAP) * size; return line; }) };
  }
  return best && { lines: best.lines, size: best.size, width: best.width };
}

export type Inks = { ground: string; panel: string; onGround: string; onPanel: string; accent: string };
const BLACK = "#101014", WHITE = "#FFFFFF";
/** The first of the brand's colors that reads on `ground`, or black or white. */
export const readable = (ground: string, colors: string[], least = 4.5) => [...colors, BLACK, WHITE].find((c) => contrast(c, ground) >= least) ?? "#000000";
/** The card's colors out of the brand's, in the brand's own order. The logo lies on `ground`, the name on `panel`. */
export function inksOf(colors: string[], logo: string[]): Inks {
  const all = [...new Set([...colors, WHITE, BLACK])], shows = (g: string) => Math.min(...(logo.length ? logo : [readable(g, [])]).map((c) => contrast(c, g)));
  const ground = all.find((c) => shows(c) >= 1.9) ?? [...all].sort((a, b) => shows(b) - shows(a))[0];
  const panel = all.find((c) => c !== ground && contrast(c, ground) >= 1.6) ?? readable(ground, []);
  return { ground, panel, onGround: readable(ground, [panel, ...colors]), onPanel: readable(panel, [...colors.filter((c) => c !== panel).sort((a, b) => contrast(b, panel) - contrast(a, panel))]), accent: all.find((c) => c !== ground && c !== panel) ?? panel };
}

const PAD = 0.24, W = CARD.w, H = CARD.h;
export type Plan = { /** The part in the second color. */ panel: Box; foil: Box; logo: Box; /** Turned a quarter to the left: the fit is in a box lying down whose bottom left corner is `turn`. */ turn: { x: number; y: number } | null; name: Fit | null; role: Fit | null; mark: Fit | null; /** Which color each piece of text stands on. */ on: { name: "panel" | "ground"; role: "panel" | "ground"; mark: "panel" | "ground" }; boxes: { name: Box; role: Box; mark: Box } };
/** The front, laid out by rule from what is on it. */
export function plan(d: Design, name: string, measure: Measure): Plan {
  const one = { lines: 1 };
  if (d.layout === "sideways") {
    // The name climbs the card in the wide column; logo and number share the narrow one.
    const col = 2.02, x = W - col, boxes = { name: { x: 0, y: 0, w: H - PAD * 2 - 0.4, h: 1.18 }, role: { x: 0, y: 0, w: H - PAD * 2 - 0.4, h: 0.21 }, mark: { x: 0.17, y: H - PAD - 0.62, w: x - 0.34, h: 0.62 } };
    boxes.role.y = boxes.name.h + 0.17;
    return { panel: { x, y: 0, w: col, h: H }, foil: { x: x - 0.09, y: 0, w: 0.09, h: H }, logo: { x: 0.17, y: 0.78, w: x - 0.34, h: 1.3 }, turn: { x: x + (col - 1.56) / 2, y: H - PAD }, name: fit(name, boxes.name, measure), role: fit(d.role, boxes.role, measure, { ...one, most: 0.3 }), mark: fit(d.mark, boxes.mark, measure, { ...one, low: true }), on: { name: "panel", role: "panel", mark: "ground" }, boxes };
  }
  const low = d.layout === "number" ? 1.62 : 2.18, y = H - low, name_ = { x: PAD, y: y + 0.27, w: W - PAD * 2, h: low - 0.27 - PAD - 0.36 };
  const panel = { x: 0, y, w: W, h: low }, foil = { x: 0, y: y - 0.09, w: W, h: 0.09 }, foot = H - PAD - 0.21;
  if (d.layout === "number") {
    const boxes = { name: name_, role: { x: PAD, y: foot, w: W - PAD * 2, h: 0.21 }, mark: { x: PAD, y: 1.62, w: W - PAD * 2, h: y - 1.62 - 0.3 } };
    return { panel, foil, logo: { x: PAD, y: 0.72, w: W - PAD * 2, h: 0.7 }, turn: null, name: fit(name, boxes.name, measure), role: fit(d.role, boxes.role, measure, { ...one, most: 0.3 }), mark: fit(d.mark, boxes.mark, measure, one), on: { name: "panel", role: "panel", mark: "ground" }, boxes };
  }
  const boxes = { name: name_, role: { x: PAD, y: foot, w: d.mark ? 1.9 : W - PAD * 2, h: 0.21 }, mark: { x: W - PAD - 0.85, y: foot - 0.02, w: 0.85, h: 0.23 } };
  return { panel, foil, logo: { x: 0.42, y: 0.74, w: W - 0.84, h: y - 0.74 - 0.32 }, turn: null, name: fit(name, boxes.name, measure), role: fit(d.role, boxes.role, measure, { ...one, most: 0.3 }), mark: fit(d.mark, boxes.mark, measure, { ...one, align: "right", most: 0.32 }), on: { name: "panel", role: "panel", mark: "panel" }, boxes };
}

/**
 * A link carries the logo about 100 pixels wide in at most 16 colors. This draws it again at `side` pixels: the soft pixels at
 * its rim say where the edge runs, colors far apart meet in a sharp line, and near ones melt into the gradient they were cut from.
 */
export function crisp({ w, h, rgba }: Pixels, side: number): Pixels {
  const names = new Map<number, number>(), of = new Uint8Array(w * h), col: Float32Array = new Float32Array(w * h * 3), a: Float32Array = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { const [r, g, b] = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]], key = (r << 16) | (g << 8) | b; if (!names.has(key)) names.set(key, names.size & 255); of[i] = names.get(key)!; a[i] = rgba[i * 4 + 3] / 255; }
  const pal = [...names.keys()].map((k) => [k >> 16, (k >> 8) & 255, k & 255]), n = pal.length, kin: Float32Array = new Float32Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) kin[i * n + j] = Math.exp(-((Math.hypot(pal[i][0] - pal[j][0], pal[i][1] - pal[j][1], pal[i][2] - pal[j][2]) / 55) ** 2));
  const R = 7, bell = (sigma: number, d2: number) => Math.exp(-d2 / (2 * sigma * sigma));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, c = [0, 0, 0]; let sum = 0;
    if (!a[i]) continue;
    for (let v = Math.max(0, y - R); v <= Math.min(h - 1, y + R); v++) for (let u = Math.max(0, x - R); u <= Math.min(w - 1, x + R); u++) { const j = v * w + u, k = a[j] * kin[of[i] * n + of[j]] * bell(3.2, (u - x) ** 2 + (v - y) ** 2); sum += k; for (let m = 0; m < 3; m++) c[m] += k * pal[of[j]][m]; }
    for (let m = 0; m < 3; m++) col[i * 3 + m] = c[m] / sum;
  }
  const z = side / Math.max(w, h), W = Math.round(w * z), H = Math.round(h * z), out = new Uint8ClampedArray(W * H * 4), votes: Float32Array = new Float32Array(n);
  // Most of a picture is empty or one flat color; only the pixels near an edge need the long way.
  const kind = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let empty = true, flat = true; for (let v = y - 3; v <= y + 3; v++) for (let u = x - 3; u <= x + 3; u++) { const k = u < 0 || v < 0 || u >= w || v >= h ? -1 : v * w + u; if (k >= 0 && a[k]) empty = false; if (k < 0 || a[k] < 1 || kin[of[k] * n + of[y * w + x]] < 0.6) flat = false; } kind[y * w + x] = empty ? 0 : flat ? 2 : 1; }
  // Where each row and column falls in the small picture, and its weights: sharp and soft for the rim, soft for the colors.
  const taps = (size: number) => { const at = new Int32Array(size), k: Float32Array = new Float32Array(size * 15); for (let o = 0; o < size; o++) { const p = (o + 0.5) / z - 0.5, c = Math.round(p); at[o] = c; for (let d = 0; d < 5; d++) [0.6, 0.95, 1].forEach((sigma, m) => { k[o * 15 + m * 5 + d] = bell(sigma, (c + d - 2 - p) ** 2); }); for (let m = 0; m < 3; m++) { let t = 0; for (let d = 0; d < 5; d++) t += k[o * 15 + m * 5 + d]; for (let d = 0; d < 5; d++) k[o * 15 + m * 5 + d] /= t; } } return [at, k] as const; };
  const [ax, kx] = taps(W), [ay, ky] = taps(H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cx = ax[x], cy = ay[y], here = kind[Math.min(h - 1, Math.max(0, cy)) * w + Math.min(w - 1, Math.max(0, cx))], o = (y * W + x) * 4;
    if (!here) continue;
    let solid = 1, best = -1;
    if (here === 1) {
      let sharp = 0, soft = 0; votes.fill(0);
      for (let v = 0; v < 5; v++) for (let u = 0; u < 5; u++) { const p = cx + u - 2, q = cy + v - 2; if (p < 0 || q < 0 || p >= w || q >= h) continue; const i = q * w + p, k = a[i]; if (!k) continue; sharp += k * kx[x * 15 + u] * ky[y * 15 + v]; soft += k * kx[x * 15 + 5 + u] * ky[y * 15 + 5 + v]; votes[of[i]] += k * kx[x * 15 + 10 + u] * ky[y * 15 + 10 + v]; }
      // The soft reading gives a smooth rim; the sharp one keeps a hairline that the soft one would lose.
      solid = (Math.max(soft, sharp - 0.08) - 0.5) * z * 1.6 + 0.5;
      if (solid <= 0) continue;
      for (let k = 0; k < n; k++) if (best < 0 || votes[k] > votes[best]) best = k;
    }
    let sum = 0, r = 0, g = 0, b = 0;
    for (let v = 0; v < 5; v++) for (let u = 0; u < 5; u++) { const p = cx + u - 2, q = cy + v - 2; if (p < 0 || q < 0 || p >= w || q >= h) continue; const i = q * w + p, k = kx[x * 15 + 10 + u] * ky[y * 15 + 10 + v] * a[i] * (best < 0 ? 1 : kin[best * n + of[i]]); sum += k; r += k * col[i * 3]; g += k * col[i * 3 + 1]; b += k * col[i * 3 + 2]; }
    out[o] = r / sum; out[o + 1] = g / sum; out[o + 2] = b / sum; out[o + 3] = Math.min(1, solid) * 255;
  }
  return { w: W, h: H, rgba: out };
}

/** The design's link. The name a person types is not part of it. */
export function lanyardLink(origin: string, d: Design, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams();
  if ("id" in kit) q.set("kit", kit.id);
  q.set("l", d.layout);
  if (d.role) q.set("r", d.role);
  if (d.mark) q.set("n", d.mark);
  if (!d.foil) q.set("f", "0");
  return `${origin}/lanyard?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
/** What a /lanyard address asks for. `made`: it came from a design's link, so the visitor only has a name to add. */
export function readLanyardLink(search: string, hash: string): { kit: string | null; packed: string | null; design: Design; made: boolean } {
  const q = new URLSearchParams(search), packed = hash.replace(/^#/, "");
  return { kit: q.get("kit") || null, packed: packed.length > 1 ? packed : null, made: q.has("l"), design: cleanDesign({ layout: q.get("l"), role: q.get("r"), mark: q.get("n"), foil: q.get("f") !== "0" }) };
}

/** What a printer wants around the card: color past the cut on every side, and room for the cut marks. */
export const BLEED = 0.125, MARGIN = 0.5;
/** A PDF with a page for each picture (JPEG, card plus bleed), cut marks at the corners and the slot drawn as a hairline to punch along. */
export function lanyardPdf(pictures: { jpeg: Uint8Array; w: number; h: number }[]): Uint8Array<ArrayBuffer> {
  const n = (v: number) => String(Math.round(v * 72 * 100) / 100), pw = CARD.w + MARGIN * 2, ph = CARD.h + MARGIN * 2, enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = []; let size = 0;
  const push = (p: string | Uint8Array) => { const b = typeof p === "string" ? enc.encode(p) : p; parts.push(b); size += b.length; }, obj = (...body: (string | Uint8Array)[]) => { at.push(size); push(`${at.length} 0 obj\n`); body.forEach(push); push("\nendobj\n"); };
  const x0 = MARGIN, y0 = MARGIN, x1 = MARGIN + CARD.w, y1 = MARGIN + CARD.h, a = MARGIN - BLEED - 0.05, b = 0.08, mark = (x: number, y: number, u: number, v: number) => `${n(x)} ${n(y)} m ${n(u)} ${n(v)} l S `;
  const cuts = [x0, x1].map((x) => mark(x, b, x, a) + mark(x, ph - b, x, ph - a)).join("") + [y0, y1].map((y) => mark(b, y, a, y) + mark(pw - b, y, pw - a, y)).join("");
  // The slot: two straight sides and two round ends.
  const r = SLOT.h / 2, cx = pw / 2, cy = y1 - SLOT.y, l = cx - SLOT.w / 2 + r, m = cx + SLOT.w / 2 - r, k = r * 1.3333;
  const slot = `${n(l)} ${n(cy + r)} m ${n(m)} ${n(cy + r)} l ${n(m + k)} ${n(cy + r)} ${n(m + k)} ${n(cy - r)} ${n(m)} ${n(cy - r)} c ${n(l)} ${n(cy - r)} l ${n(l - k)} ${n(cy - r)} ${n(l - k)} ${n(cy + r)} ${n(l)} ${n(cy + r)} c s`;
  push("%PDF-1.4\n");
  obj("<< /Type /Catalog /Pages 2 0 R >>");
  obj(`<< /Type /Pages /Kids [${pictures.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${pictures.length} >>`);
  pictures.forEach((p, i) => {
    const body = `q ${n(CARD.w + BLEED * 2)} 0 0 ${n(CARD.h + BLEED * 2)} ${n(MARGIN - BLEED)} ${n(MARGIN - BLEED)} cm /Im0 Do Q 0.5 w 0 G ${cuts}0.5 w 1 0 1 RG ${slot}`, box = [x0, y0, x1, y1].map(n).join(" ");
    obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pw)} ${n(ph)}] /TrimBox [${box}] /BleedBox [${[x0 - BLEED, y0 - BLEED, x1 + BLEED, y1 + BLEED].map(n).join(" ")}] /Resources << /XObject << /Im0 ${4 + i * 3} 0 R >> >> /Contents ${5 + i * 3} 0 R >>`);
    obj(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, "\nendstream");
    obj(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  const xref = size;
  push(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((v) => `${String(v).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${at.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
