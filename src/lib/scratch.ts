import { contrast, hexToRgb, hsl, luminance, rgbToHex, type RGB } from "./color.ts";
import { cleanWords, decodeGame, encodeGame, from64, LIMITS, type Shared } from "./game/link.ts";

/**
 * A scratch card: news under a layer of foil. Pure, no browser: the share link, how much is scratched off, the shavings
 * and the hand that scratches the card in the saved video. Lengths are in card heights, from the card's middle, y up.
 */
export const FOILS = ["brand", "gold", "chrome", "holo"] as const, SHAPES = ["wide", "square"] as const;
export type Foil = (typeof FOILS)[number];
export type Shape = (typeof SHAPES)[number];
export type Card = { headline: string; line: string; foil: Foil; shape: Shape };
export type Point = [number, number];

export const WORDS = { headline: LIMITS.title, line: LIMITS.message } as const;
export const ASPECT: Record<Shape, number> = { wide: 1.7, square: 1 };
/** The printed frame around the foil, how wide one stroke is (its radius), and how much has to be gone before the rest lets go. */
export const FRAME = 0.04, BRUSH = 0.085, ENOUGH = 0.6;

// ---- the link

/** `packed` is the logo, the brand's name, colors and font as every other Lumeo link carries them (lib/game/link). The words go in with them, the foil and shape after a ~. */
export function cardLink(origin: string, packed: string, card: Card): string | null {
  const s = decodeGame(packed), headline = cleanWords(card.headline, WORDS.headline);
  if (!s || !headline) return null;
  const words = encodeGame({ ...s.game, title: headline, message: cleanWords(card.line, WORDS.line) }, from64(packed.split(".")[2]));
  return `${origin}/scratch#${words}~${FOILS.indexOf(card.foil)}${SHAPES.indexOf(card.shape)}`;
}
/** The card a link carries, null when there is none, "broken" when anything about it is off. */
export function readCard(hash: string): { card: Card; packed: string; brand: Shared["game"] } | "broken" | null {
  const s = hash.replace(/^#/, "");
  if (!s) return null;
  const [packed, look = "", more] = s.split("~"), foil = FOILS[Number(look[0])], shape = SHAPES[Number(look[1])], made = decodeGame(packed);
  if (!made || !foil || !shape || look.length !== 2 || more !== undefined) return "broken";
  return { packed, brand: made.game, card: { headline: made.game.title, line: made.game.message, foil, shape } };
}

// ---- its colors

export type Look = { paper: string; ray: string; text: string; foil: string; ink: string; table: string };
const mix = (a: string, b: string, k: number) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex(x.map((v, i) => v + (y[i] - v) * k) as RGB); };
const lum = (c: string) => luminance(hexToRgb(c)), WHITE = "#FFFFFF", INK = "#121014";
/** The news is printed on the brand's strongest color, the foil takes the next one, and the table is a dark shade of the paper. */
export function lookOf(colors: string[]): Look {
  const vivid = (c: string) => { const [, s, l] = hsl(hexToRgb(c)); return s * (1 - Math.abs(2 * l - 1)); };
  const strong = [...new Set(colors)].filter((c) => vivid(c) > 0.12 && lum(c) > 0.03).sort((a, b) => vivid(b) - vivid(a)), plain = !strong.length;
  const paper = strong[0] ?? "#F5F1E8", dark = contrast(INK, paper) > contrast(WHITE, paper), text = [...colors.filter((c) => contrast(c, paper) >= 4.5).sort((a, b) => contrast(b, paper) - contrast(a, paper)), dark ? INK : WHITE][0];
  const metal = strong[1] ?? strong[0] ?? "#8E8A94";
  return { paper, text, ray: mix(paper, lum(paper) > 0.6 ? INK : WHITE, 0.13), foil: lum(metal) < 0.1 ? mix(metal, WHITE, 0.25) : metal, ink: mix(paper, INK, plain ? 0.9 : 0.2), table: mix(paper, "#0B080C", plain ? 0.86 : 0.74) };
}

// ---- what is scratched off

/** How far each cell of the foil is scratched, 0 to 255. From half on it counts as gone. */
export type Mask = { w: number; h: number; aspect: number; data: Uint8Array; gone: number };
const CELLS = 480, HALF = 128;
export const panel = (aspect: number) => ({ w: aspect - FRAME * 2, h: 1 - FRAME * 2 });
export function newMask(aspect: number): Mask {
  const p = panel(aspect), h = Math.round(CELLS * p.h), w = Math.round(CELLS * p.w);
  return { w, h, aspect, data: new Uint8Array(w * h), gone: 0 };
}
export const share = (m: Mask) => m.gone / m.data.length;
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const wave = (x: number) => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return hash(i) * (1 - k) + hash(i + 1) * k; };

/** One rub from a to b. Grit on the edge that scratches leaves fine lines along the way it went. Gives how many cells came off. */
export function rub(m: Mask, a: Point, b: Point, r = BRUSH): number {
  const p = panel(m.aspect), k = m.w / p.w, X = (v: number) => (v + p.w / 2) * k, Y = (v: number) => (p.h / 2 - v) * k, [ax, ay, bx, by] = [X(a[0]), Y(a[1]), X(b[0]), Y(b[1])], R = r * k;
  const dx = bx - ax, dy = by - ay, long = Math.hypot(dx, dy) || 1, before = m.gone;
  if (![ax, ay, bx, by, R].every(Number.isFinite)) return 0;
  for (let y = Math.max(0, Math.floor(Math.min(ay, by) - R)); y < Math.min(m.h, Math.max(ay, by) + R); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - R)); x < Math.min(m.w, Math.max(ax, bx) + R); x++) {
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (long * long))), d = Math.hypot(x - ax - dx * t, y - ay - dy * t) / R;
    if (d >= 1) continue;
    const side = ((x - ax) * dy - (y - ay) * dx) / long, grit = wave(side * 0.42 + 40) * 0.6 + wave(side * 0.13 + 9) * 0.4, v = Math.min(255, Math.max(0, (1 - d) * 430 * (0.45 + grit) - 26)), i = y * m.w + x;
    if (v > m.data[i]) { if (m.data[i] < HALF && v >= HALF) m.gone++; m.data[i] = v; }
  }
  return m.gone - before;
}

// ---- the shavings

/** A curl of foil, in screen heights from the middle of the picture. `rest`: it lies on the pile. */
export type Shaving = { x: number; y: number; z: number; vx: number; vy: number; vz: number; turn: [number, number, number]; spin: [number, number, number]; size: number; wide: number; curl: number; rest: boolean };
export const MOST = 320;
const G = 2.6, BINS = 72;
const chance = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** The state of one card being scratched. `edge`: half the picture's width and how low its floor is, in picture heights. */
export function newPlay(shape: Shape, edge: { x: number; y: number } = { x: 0.9, y: 0.5 }, seed = 11) {
  const mask = newMask(ASPECT[shape]), rnd = chance(seed), pile = new Float32Array(BINS), shavings: Shaving[] = [];
  let next = 0, owed = 0;
  const put = (s: Shaving) => { shavings[next] = s; next = (next + 1) % MOST; };
  return {
    mask, shavings, edge, peel: 0, flash: 0, done: false,
    /** `at`: where that is in the picture; `scale`: how many picture heights the card is high; `push`: the way the hand goes there, per second. */
    rub(a: Point, b: Point, at: Point, scale: number, push: Point, calm = false, r = BRUSH) {
      const off = rub(mask, a, b, r);
      if (!calm) for (owed += off / 330; owed >= 1; owed--) {
        const u = rnd() - 0.5, l = Math.hypot(...push) || 1, out = (rnd() - 0.5) * 0.9, big = scale * (0.7 + rnd() * rnd() * 1.5);
        put({ x: at[0] + u * r * scale, y: at[1] + (rnd() - 0.5) * r * scale, z: 0.02, vx: push[0] * 0.28 - (push[1] / l) * out + (rnd() - 0.5) * 0.5, vy: push[1] * 0.2 + (push[0] / l) * out + 0.35 + rnd() * 0.6, vz: 0.1 + rnd() * 0.5, turn: [rnd() * 6, rnd() * 6, rnd() * 6], spin: [(rnd() - 0.5) * 16, (rnd() - 0.5) * 16, (rnd() - 0.5) * 12], size: 0.105 * big, wide: 0.017 * scale * (0.6 + rnd() * 0.8), curl: 1.6 + rnd() * 5.5, rest: false });
      }
      return off;
    },
    step(dt: number) {
      if (this.done && this.peel < 1) this.peel = Math.min(1, this.peel + dt / 1.15);
      else if (this.peel >= 1 && this.flash < 1) this.flash = Math.min(1, this.flash + dt / 0.9);
      if (share(mask) >= ENOUGH) this.done = true;
      for (const s of shavings) {
        if (s.rest) continue;
        s.vy -= G * dt; const drag = Math.exp(-dt * 1.3); s.vx *= drag; s.vy *= drag; s.vz = (s.vz - s.z * 2 * dt) * drag;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z = Math.max(0, s.z + s.vz * dt);
        for (const i of [0, 1, 2]) s.turn[i] += s.spin[i] * dt;
        const bin = Math.floor(((s.x + edge.x) / (edge.x * 2)) * BINS);
        if (bin < 0 || bin >= BINS) { if (s.y < -edge.y - 0.2) s.rest = true; continue; }
        // It rolls to the lower side of the pile before it lies still.
        const low = [bin, bin - 1, bin + 1].filter((b) => b >= 0 && b < BINS).sort((a, b) => pile[a] - pile[b])[0], top = -edge.y + pile[low] + s.size * 0.12;
        if (s.y <= top && s.vy < 0) { s.y = top; s.x += ((low - bin) * edge.x * 2) / BINS; s.turn[0] = 1.2 + s.turn[0] % 0.5; s.rest = true; pile[low] += s.size * 0.085; }
      }
    },
    /** Is anything still moving? */
    busy() { return (this.done && this.flash < 1) || shavings.some((s) => !s.rest); },
  };
}
export type Play = ReturnType<typeof newPlay>;

// ---- the hand in the saved video

/** Three zigzags across the card, the way a person rushes it: uneven turns, a lift between them. `t` runs 0 to 1. */
export function handAt(t: number, aspect: number): { at: Point; down: boolean } {
  const w = aspect / 2 - 0.1, u = Math.min(0.99999, Math.max(0, t)) * 3, n = Math.floor(u), f = u - n, down = f < 0.88, k = Math.min(1, f / 0.88), turns = 5 + n, q = k * turns, i = Math.floor(q), e = (1 - Math.cos((q - i) * Math.PI)) / 2;
  const top = [0.4, 0.1, -0.2][n], x = (j: number) => (j % 2 ? 1 : -1) * w * (0.86 + 0.14 * hash(j + n * 9)) * (n === 1 ? -1 : 1), y = (j: number) => top - (j / turns) * 0.27 + (hash(j * 3 + n) - 0.5) * 0.05;
  return { at: [x(i) + (x(i + 1) - x(i)) * e, y(i) + (y(i + 1) - y(i)) * e + Math.sin(e * Math.PI) * 0.03], down };
}
