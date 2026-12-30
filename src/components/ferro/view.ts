import type { Liquid, Pool } from "@/lib/ferro";

/** The camera, shared by the traced liquid (stage.ts) and the plain drawing that stands in for it (sketch.ts). World: x right, y away from the viewer, z up, in lengths of the logo. */
export type View = { at?: [number, number, number]; yaw?: number; /** Up from the tray, in radians. */ pitch?: number; dist?: number; tan?: number; /** Slides the strip lights. */ lamps?: number; /** Moves the picture in the frame, in half heights. */ shift?: [number, number] };
export type Look = { tray: string; liquid: Liquid; /** The color of the brand liquid. */ ink: string; /** Two colored strip lights. */ glow: [string, string] };
/** What draws the liquid. */
export type Painter = {
  look: (l: Look) => void;
  size: (w: number, h: number) => void;
  /** The engine's level map, as `surface()` gives it, for the pool it came from. */
  pour: (level: Float32Array, p: Pick<Pool, "n" | "half" | "top" | "wide" | "deep">) => void;
  draw: (v: View, samples?: number) => void;
};

export const TAN = 0.27;
export const lin = (hex: string) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
/** What a look means to the light: how much the liquid mirrors head on, its own color, and how bright the room, the tray in it and the lamps are. */
export const lightOf = ({ liquid, ink }: Look) => ({
  f0: liquid === "black" ? [0.085, 0.087, 0.092] : liquid === "chrome" ? [0.86, 0.87, 0.89] : lin(ink).map((v) => 0.07 + 0.3 * v), body: liquid === "brand" ? lin(ink).map((v) => v * 0.85) : [0, 0, 0],
  fill: liquid === "chrome" ? 0.72 : liquid === "brand" ? 0.25 : 0.02, floor: liquid === "black" ? 0.17 : liquid === "chrome" ? 0.3 : 0.4, deep: liquid === "black" ? 0.5 : 0.8, key: liquid === "black" ? 2.4 : liquid === "brand" ? 2.2 : 1.1,
});
/** The eye and the three directions of a view. */
export function cameraOf({ at = [0, 0, 0], yaw = 0, pitch = 1, dist = 3.2 }: View) {
  const F = [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), -Math.sin(pitch)], R = [Math.cos(yaw), -Math.sin(yaw), 0], U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
  return { eye: at.map((v, i) => v - F[i] * dist), F, R, U };
}
/** Where a point of the world lands in the picture, from its middle, in half heights, y up. */
export function project(v: View, p: [number, number, number]): { x: number; y: number; depth: number } {
  const { eye, F, R, U } = cameraOf(v), d = p.map((c, i) => c - eye[i]), dot = (a: number[]) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], z = dot(F), [sx, sy] = v.shift ?? [0, 0];
  return { x: dot(R) / z / (v.tan ?? TAN) + sx, y: dot(U) / z / (v.tan ?? TAN) + sy, depth: z };
}
/** Where on the tray (engine axes) a place in a picture of `wide` to 1 is, both 0 to 1 from the top left. */
export function pick(v: View, wide: number, x: number, y: number): { x: number; y: number } {
  const { eye, F, R, U } = cameraOf(v), tan = v.tan ?? TAN, [sx, sy] = v.shift ?? [0, 0], a = (x * 2 - 1) * wide - sx, b = 1 - y * 2 - sy, d = F.map((f, i) => f + (R[i] * a + U[i] * b) * tan), t = eye[2] / Math.max(1e-3, -d[2]);
  return { x: eye[0] + d[0] * t, y: -(eye[1] + d[1] * t) };
}
