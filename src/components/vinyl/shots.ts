import { hexToRgb } from "@/lib/color";
import { needleAngle, radiusAt, spinAt, strobe, trackStart, type Side } from "@/lib/vinyl";
import type { View } from "./stage";

/** Where the camera stands and how the deck looks at a moment: the page and the saved video share it. No drawing here. */
export type V3 = [number, number, number];
export type Look = "record" | "front" | "spine" | "back";
export type Cam = Pick<View, "eye" | "at" | "fov"> & { up: V3 };
export type Deck = { side: Side; waves: Float32Array[]; /** Sample under the needle. */ n: number; /** The disc's turn away from the groove, while the needle is off it. */ off: number; /** How far from the hole the needle stands, and how high over the disc. */ out: number; lift: number };

const FOV = 24, HALF_TAN = Math.tan((FOV / 2) * (Math.PI / 180)), Z = 2.1;
/** The arm at rest, beside the record. */
export const REST = 210, UP = 24;
/** The two sleeves lie on the same table, far enough to the right of the deck that no picture shows a corner of another. */
const FRONT: [number, number] = [900, 0], BACK: [number, number] = [900, -1300];
const c01 = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (v: number) => { const k = c01(v); return k * k * k * (k * (6 * k - 15) + 10); };
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mix3 = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const len = (a: V3) => Math.hypot(...a), sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A color as the share of light it throws back. */
export const linear = (hex: string) => hexToRgb(hex).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
/** The arm's round parts for a needle's tip and a post: from, radius, to, radius. The shader tells them apart by their place in the list. */
export function pipes(T: V3, post: V3): number[][] {
  const d = unit([post[0] - T[0], post[1] - T[1], 0]), on = (k: number, z: number): V3 => [T[0] + d[0] * k, T[1] + d[1] * k, T[2] + z], back: V3 = [post[0], post[1], 24], w = unit([back[0] - T[0], back[1] - T[1], back[2] - T[2]]), past = (k: number): V3 => [back[0] + w[0] * k, back[1] + w[1] * k, back[2] + w[2] * k];
  return [
    [...T, 0.035, ...on(0.04, 0.55), 0.17], [...on(-0.25, 0.62), 0.16, ...on(9, 3.4), 0.3],
    [...on(33, 11.4), 4.2, ...back, 4.6], [...on(31, 11), 6.2, ...on(41, 11.7), 6.2], [...back, 4.6, ...past(30), 4.6], [...past(24), 15, ...past(52), 15],
    [post[0], post[1], 0, 15, post[0], post[1], 32, 15], [post[0], post[1], 0, 31, post[0], post[1], 7, 31],
  ];
}

/** Looks down on `w` by `h` mm around a point, leaning back by `tilt`. */
function over(x: number, y: number, w: number, h: number, aspect: number, tilt = 0): Cam {
  const d = Math.max(h, w / aspect) / 2 / HALF_TAN;
  return { eye: [x, y - d * Math.sin(tilt), d * Math.cos(tilt)], at: [x, y, 0], up: [0, 1, 0], fov: FOV };
}
/** On a wide stage the record leaves room on its left for the words. */
const whole = (aspect: number) => (aspect > 1.5 ? over(-22, -4, 700, 338, aspect, 0.5) : over(14, -6, 352, 340, aspect, 0.42));
const NEAR = 6.4;
/** How many times bigger things are at `zoom` (0 to 1) than on the whole record. */
export const power = (zoom: number, aspect: number) => { const c = whole(aspect), d = len(sub(c.eye, c.at)); return (d / NEAR) ** zoom; };

/** From the whole record at 0 down into the groove at 1. The distance shrinks by the same part each step, so it feels even all the way. */
function dive(zoom: number, aspect: number, tip: V3, a: number): Cam {
  const c = whole(aspect);
  if (zoom <= 0) return c;
  const g = c01(zoom), back = sub(c.eye, c.at), far = len(back), dist = far * (NEAR / far) ** g, out: V3 = [Math.cos(a), Math.sin(a), 0], along: V3 = [-Math.sin(a), Math.cos(a), 0], turn = ease(g * 1.25);
  const way = unit(mix3(unit(back), [out[0] * Math.cos(1) - along[0] * 0.16, out[1] * Math.cos(1) - along[1] * 0.16, Math.sin(1)], turn)), on = mix3(c.at, tip, 1 - (1 - g) ** 3.2), at: V3 = [on[0] - along[0] * 0.95 * g ** 8, on[1] - along[1] * 0.95 * g ** 8, on[2]];
  return { eye: [at[0] + way[0] * dist, at[1] + way[1] * dist, at[2] + way[2] * dist], at, up: unit(mix3([0, 1, 0], [-out[0], -out[1], 0], turn)), fov: FOV };
}

export function camOf(look: Look, zoom: number, aspect: number, side: Side, n: number): Cam {
  if (look === "front") return aspect > 1.5 ? over(FRONT[0] - 28, 0, 700, 345, aspect) : over(FRONT[0], 0, 336, 345, aspect);
  if (look === "back") return aspect > 1.5 ? over(BACK[0] - 28, BACK[1], 700, 345, aspect) : over(BACK[0], BACK[1], 336, 345, aspect);
  // Low, from the left, along the whole of the edge.
  if (look === "spine") { const d = Math.max(60, 330 / aspect) / 2 / HALF_TAN + 82, x = FRONT[0] - 157; return { eye: [x + 90 - d * Math.cos(0.42), 0, d * Math.sin(0.42)], at: [x + 90, 0, 2], up: [0, 0, 1], fov: FOV }; }
  const r = radiusAt(side, n), a = needleAngle(r);
  return dive(zoom, aspect, [r * Math.cos(a), r * Math.sin(a), Z], a);
}
/** Between two cameras: what the camera looks at and where it stands both slide. */
export function between(a: Cam, b: Cam, k: number): Cam {
  const g = ease(k), up = mix3(a.up, b.up, g);
  return { eye: mix3(a.eye, b.eye, g), at: mix3(a.at, b.at, g), up: len(up) < 0.05 ? b.up : unit(up), fov: FOV };
}

/** Close up the disc is far too fast for the eye, so it is lit like under a strobe: each picture waits for a crest. */
export const STROBE = 0.35;
export const shown = (d: Deck, zoom: number) => (zoom > STROBE ? strobe(d.side, d.waves, d.n) : d.n);
export function deckView(d: Deck, cam: Cam, n = d.n): View {
  // The arm can only swing about its post, so the needle's way is an arc of its own, even beyond the rim.
  const a = needleAngle(d.out);
  return {
    // Over the sleeves the lamps stand where no glare crosses the print.
    ...cam, lamps: [1420 * c01((cam.at[0] - 200) / 500), -880 * c01(-cam.at[1] / 1200)], needle: { x: d.out * Math.cos(a), y: d.out * Math.sin(a), z: Z + d.lift },
    things: [{ kind: "disc", slot: 0, x: 0, y: 0, z: Z, spin: spinAt(d.side, n) + d.off }, { kind: "sleeve", slot: 0, x: FRONT[0], y: FRONT[1], z: 3.4, turn: 0 }, { kind: "sleeve", slot: 1, x: BACK[0], y: BACK[1], z: 3.4, turn: 0 }],
  };
}
/** Where on the disc's face, or beside it, a point of the stage lies (from the stage's middle, in parts of its height, y up). */
export function touch(cam: Cam, x: number, y: number): [number, number] | null {
  const f = unit(sub(cam.at, cam.eye)), s = unit(cross(f, cam.up)), t = cross(s, f), foc = 0.5 / HALF_TAN, d = [0, 1, 2].map((i) => s[i] * x + t[i] * y + f[i] * foc);
  if (d[2] >= 0) return null;
  const k = (Z - cam.eye[2]) / d[2];
  return [cam.eye[0] + d[0] * k, cam.eye[1] + d[1] * k];
}

// ---- the video ----------------------------------------------------------------------------------------------------

/** Seconds: the record is out of its sleeve, the needle lands, the camera goes down and comes back up. */
export const CLIP = { all: 12, land: 2, down: 3, there: 4.9, up: 9.4, back: 11.1 };
/** The needle lands where the first track says it all a second time, so there is music on both sides of it. */
export const clipFrom = (side: Side) => trackStart(side, 0) + side.loops[0];
export function clipAt(t: number, side: Side, waves: Float32Array[], aspect: number): { view: View; /** Under the strobe: no motion blur. */ still: boolean } {
  const from = clipFrom(side), n = from + (t - CLIP.land) * 48000, r = radiusAt(side, Math.max(from, n)), out = mix(REST, r, ease((t - 0.9) / 0.8)), lift = UP * (1 - ease((t - 1.55) / 0.45));
  const zoom = ease((t - CLIP.down) / (CLIP.there - CLIP.down)) * (1 - ease((t - CLIP.up) / (CLIP.back - CLIP.up))), d: Deck = { side, waves, n: Math.max(0, n), off: 0, out, lift }, still = zoom > STROBE;
  const wide = over(-60, -4, 620, 345, aspect), open = ease((t - 0.35) / 1.1), cam = between(wide, camOf("record", zoom, aspect, side, Math.max(from, n)), ease((t - 0.6) / 1.5)), v = deckView(d, cam, still ? shown(d, zoom) : d.n), turn = -0.12;
  // The record begins half out of its sleeve, slides to the deck, and the sleeve goes off to the left.
  const dx = -150 * (1 - open), sx = -300 - 420 * open, slide = (1 - ease((t - 0.5) / 0.9)) * 460;
  v.things = [{ kind: "disc", slot: 0, x: dx * Math.cos(turn), y: dx * Math.sin(turn), z: Z, spin: spinAt(side, still ? shown(d, zoom) : n) }];
  if (open < 1) v.things.push({ kind: "sleeve", slot: 0, x: sx * Math.cos(turn), y: sx * Math.sin(turn), z: 4.2, turn });
  if (v.needle) { v.needle.x += slide; v.needle.ox = slide; }
  const lamp = ease((t - CLIP.down) / 1) * (1 - ease((t - CLIP.up) / 1.2)), u = c01((t - CLIP.down) / (CLIP.up - CLIP.down));
  v.lamps = [lamp * mix(60, 420, u), -lamp * mix(40, 330, u)];
  return { view: v, still };
}
