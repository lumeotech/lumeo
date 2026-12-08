import type { Layout } from "./layout.ts";
import { frameAt, type Frame, type MotionPreset } from "./motion.ts";

/**
 * The 3D clip: the checked layout as a slab that flies in from depth, turns to show its edge while its layers animate
 * in, catches a light sweep, and comes to rest flat and still. At rest the card's front face is mapped one to one on
 * the frame's pixels (whole-pixel edges, no scaling beyond the fit), so the last frames are the checked layout itself
 * and a proof QR on it reads from the video. Pure numbers: the three.js stage only follows them.
 */

/** Every 3D clip is 16:9 full HD, whatever the visual's format. */
export const STAGE = { width: 1920, height: 1080, fov: 30 } as const;
/** The card covers at most this share of the stage, so its edge and glow have room. */
export const FIT = { w: 0.8, h: 0.84 } as const;
/** The last seconds of every clip are the card at rest. */
export const HOLD = 1.6;
/** The flight never takes longer than this, so a longer clip holds longer. */
const FLIGHT_MAX = 4.6;
const FADE = 0.35;

/** Distance from the camera to the resting card at which one world unit is one stage pixel. */
export const cameraDistance = (fov: number = STAGE.fov, height: number = STAGE.height) => height / 2 / Math.tan((fov * Math.PI) / 360);

export type CardFit = {
  /** Front face size in stage pixels: even, so it centres on whole pixels. */
  width: number;
  height: number;
  /** Layout pixels to card pixels. */
  scale: number;
  /** Corner radius and thickness of the slab, in stage pixels. */
  radius: number;
  depth: number;
  /** Where the front face sits on the stage at rest. */
  left: number;
  top: number;
};

const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);

/** How large a layout of w × h sits on the stage. */
export function fitCard(w: number, h: number): CardFit {
  const s0 = Math.min((STAGE.width * FIT.w) / w, (STAGE.height * FIT.h) / h);
  const width = even(w * s0), height = even(h * s0);
  const scale = Math.min(width / w, height / h);
  const short = Math.min(width, height);
  return {
    width,
    height,
    scale,
    radius: Math.max(4, Math.round(short * 0.018)),
    depth: Math.max(14, Math.round(short * 0.045)),
    left: (STAGE.width - width) / 2,
    top: (STAGE.height - height) / 2,
  };
}

export type CardPose = {
  /** Offset of the card's centre from rest, stage pixels (y up, z toward the camera). */
  x: number;
  y: number;
  z: number;
  /** Rotation in radians (applied X, then Y, then Z). */
  rx: number;
  ry: number;
  rz: number;
  /** 0 → the card is the ground color, 1 → fully shown. */
  alpha: number;
  /** A light band across the front: where it is (0 left edge → 1 right edge) and how bright. 0 at rest. */
  sweep: number;
  sweepStrength: number;
  /** 1 − cos(angle to the camera axis): 0 when the card faces the camera. Drives a slight shading in flight. */
  tilt: number;
};

export const REST_POSE: Readonly<CardPose> = Object.freeze({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, alpha: 1, sweep: 0, sweepStrength: 0, tilt: 0 });

/** Second at which the card comes to rest in a clip of `seconds`. */
export const restAt = (seconds: number) => Math.max(1, Math.min(seconds - HOLD, FLIGHT_MAX));

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number) => { const c = clamp01(x); return c * c * (3 - 2 * c); };

/**
 * The card's pose at time t. Every channel is a damped curve of p = t / restAt that reaches exactly zero, with zero
 * speed, at p = 1: the flight lands without a jolt and the hold is exactly flat.
 */
export function poseAt(t: number, seconds: number): CardPose {
  const T = restAt(seconds);
  if (t >= T) return REST_POSE;
  const p = clamp01(t / T), q = 1 - p;
  const z = -2300 * q ** 5;
  const y = -90 * q ** 3;
  const ry = -0.85 * q * q * Math.cos(2.2 * Math.PI * p);
  const rx = 0.3 * q * q * Math.cos(1.6 * Math.PI * p);
  const rz = 0.07 * q ** 3;
  // The light crosses the face in the second half of the flight and is gone before it lands.
  const a = 0.42, b = 0.9;
  const u = (p - a) / (b - a);
  const inSweep = u > 0 && u < 1;
  const tilt = 1 - Math.cos(rx) * Math.cos(ry);
  return {
    x: 0,
    y,
    z,
    rx,
    ry,
    rz,
    alpha: smooth(t / FADE),
    sweep: inSweep ? -0.25 + 1.5 * smooth(u) : 0,
    sweepStrength: inSweep ? 0.28 * Math.sin(Math.PI * u) : 0,
    tilt,
  };
}

/** True when the pose is the resting pose (the frame shows the checked layout as it is). */
export const atRest = (p: CardPose) => p === REST_POSE;

/** The layers' timeline on the card: the flat clip's own (Rise, Reveal, Zoom), without the background drift. */
export function cardFrame(l: Layout, preset: MotionPreset, t: number, seconds: number): Frame {
  return { ...frameAt(l, preset, t, seconds), bg: { scale: 1, dx: 0, dy: 0 } };
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const saturation = (hex: string) => { const c = rgb(hex); const mx = Math.max(...c), mn = Math.min(...c); return mx === 0 ? 0 : (mx - mn) / mx; };
const lum = (hex: string) => { const [r, g, b] = rgb(hex); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

export type StageColors = { ground: string; glow: string; glow2: string; edge: string; light: boolean };

/**
 * The stage in the kit's own colors: the layout's ground behind everything, the kit's most saturated other color for
 * the glow and the slab's edge, the next one for a second, fainter glow. A one-color kit uses its ground throughout.
 */
export function stageColors(palette: string[], ground: string): StageColors {
  const g = ground.toUpperCase();
  const others = [...new Set(palette.map((c) => c.toUpperCase()))].filter((c) => c !== g).sort((a, b) => saturation(b) - saturation(a));
  const glow = others[0] ?? g;
  return { ground: g, glow, glow2: others[1] ?? glow, edge: glow, light: lum(g) > 0.6 };
}
