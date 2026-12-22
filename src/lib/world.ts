/**
 * /world: a brand kit as a small place you walk through, and a camera flight through it saved as a clip. What can be
 * worked out without a screen lives here: the three styles and where you may walk in each, the ready-made flights, how
 * the camera glides between its points, and the share link (a ready-made kit by id, an own kit packed like /play's).
 */

import { cleanWords, LIMITS } from "./game/link.ts";

export const STYLES = ["plaza", "gallery", "terraces"] as const;
export type Style = (typeof STYLES)[number];
/** Each style casts its monument in its own finish. */
export const FINISH_OF: Record<Style, "chrome" | "liquid" | "holo"> = { plaza: "chrome", gallery: "liquid", terraces: "holo" };
export const STYLE_NAMES: Record<Style, string> = { plaza: "Plaza", gallery: "Gallery", terraces: "Terraces" };

/** A camera: where it stands (metres, y up), where it looks (yaw in degrees, 0 towards -z; pitch in degrees, up is positive). */
export type View = { x: number; y: number; z: number; yaw: number; pitch: number };

/** Ground you can stand on: a disc, or a box at a height. The monument stands at the origin, inside `MONUMENT` metres. */
type Area = { r: number; y: number } | { x0: number; x1: number; z0: number; z1: number; y: number };
export const EYE = 1.6, MONUMENT = 2.4, POINTS = { min: 3, max: 5 } as const;
export const AREAS: Record<Style, Area[]> = {
  plaza: [{ r: 9, y: 0 }],
  gallery: [{ x0: -4.1, x1: 4.1, z0: -4.4, z1: 25.5, y: 0 }],
  terraces: [{ r: 6, y: 1.2 }, { x0: -3.6, x1: 3.6, z0: 5.6, z1: 14, y: 0.6 }, { x0: -8, x1: 8, z0: 13.6, z1: 21.6, y: 0 }],
};
/** Where a visit starts: in front of the monument, looking at it. */
export const START: Record<Style, View> = {
  plaza: { x: 0, y: EYE, z: 8.5, yaw: 0, pitch: 4 },
  gallery: { x: 0, y: EYE, z: 18, yaw: 0, pitch: 3 },
  terraces: { x: 0, y: EYE, z: 20, yaw: 0, pitch: 4 },
};

const inArea = (a: Area, x: number, z: number) => ("r" in a ? Math.hypot(x, z) <= a.r : x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1);

/** The floor's height under (x, z), or null where there is none (off the edge, or in the monument). The highest wins. */
export function groundAt(style: Style, x: number, z: number): number | null {
  if (Math.hypot(x, z) < MONUMENT) return null;
  let y: number | null = null;
  for (const a of AREAS[style]) if (inArea(a, x, z) && (y == null || a.y > y)) y = a.y;
  return y;
}

/** One step from (x, z) towards (tx, tz): straight there, else sliding along the wall it ran into, else not at all. */
export function walk(style: Style, x: number, z: number, tx: number, tz: number): { x: number; z: number } {
  for (const [a, b] of [[tx, tz], [tx, z], [x, tz]]) if (groundAt(style, a, b) != null) return { x: a, z: b };
  return { x, z };
}

export const wrapDeg = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
const smooth = (t: number) => t * t * (3 - 2 * t);
const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** A flight's length in seconds: three for each leg and a breath at each end. */
export const flightSeconds = (n: number) => 2 + 3 * Math.max(1, n - 1);

/**
 * The camera at `u` (0 to 1) of a flight through `points`: a Catmull-Rom curve through every point, easing out of the
 * first and into the last. Each turn goes the short way round.
 */
export function flightAt(points: View[], u: number): View {
  if (points.length === 1) return points[0];
  // Yaw unwrapped, so 170° to -170° is a 20° turn and not 340°.
  const yaws = [points[0].yaw];
  for (let i = 1; i < points.length; i++) yaws.push(yaws[i - 1] + wrapDeg(points[i].yaw - points[i - 1].yaw));
  const p = points.map((v, i) => ({ ...v, yaw: yaws[i] })), legs = p.length - 1, f = smooth(Math.min(1, Math.max(0, u))) * legs, i = Math.min(legs - 1, Math.floor(f)), t = f - i;
  const at = (k: number) => p[Math.max(0, Math.min(legs, k))];
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], key = (k: keyof View) => cr(a[k], b[k], c[k], d[k], t);
  return { x: key("x"), y: key("y"), z: key("z"), yaw: wrapDeg(key("yaw")), pitch: key("pitch") };
}

/** The ready-made flight for each style, designed round its architecture. */
export const PATHS: Record<Style, View[]> = {
  plaza: [
    { x: 0, y: 9.5, z: 17.5, yaw: 0, pitch: -22 },
    { x: 7.5, y: 3.4, z: 7, yaw: 45, pitch: -2 },
    { x: 6.5, y: 1.4, z: -5, yaw: 128, pitch: 8 },
    { x: -3, y: 1.8, z: -6.2, yaw: 205, pitch: 6 },
    { x: -3.4, y: 2.7, z: 5.8, yaw: -30, pitch: 6 },
  ],
  gallery: [
    { x: 0, y: 4.6, z: 25, yaw: 0, pitch: -6 },
    { x: -2.6, y: 1.7, z: 16, yaw: -50, pitch: 0 },
    { x: 2.6, y: 1.7, z: 9, yaw: 50, pitch: 0 },
    { x: 0, y: 2.4, z: 5, yaw: 0, pitch: 6 },
  ],
  terraces: [
    { x: 9, y: 9, z: 30, yaw: 14, pitch: -16 },
    { x: -6, y: 2.6, z: 17, yaw: -28, pitch: -3 },
    { x: 3.5, y: 2.6, z: 9, yaw: 20, pitch: 2 },
    { x: 0, y: 3.6, z: 4.4, yaw: 0, pitch: 8 },
  ],
};

// ---- the link -------------------------------------------------------------------------------------------------

const num = (v: number, places: number) => String(+v.toFixed(places));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Points as `x_y_z_yaw_pitch`, joined by `~`: short, and nothing in it needs escaping. */
export const encodeFlight = (points: View[]) => points.map((p) => [num(p.x, 1), num(p.y, 1), num(p.z, 1), num(wrapDeg(p.yaw), 0), num(p.pitch, 0)].join("_")).join("~");

/** A flight from a link, or null when it is not 3 to 5 whole points. A link can come from anyone, so every number is held to the world. */
export function decodeFlight(s: string | null): View[] | null {
  if (!s || s.length > 200) return null;
  const parts = s.split("~").map((p) => p.split("_").map(Number));
  if (parts.length < POINTS.min || parts.length > POINTS.max || parts.some((p) => p.length !== 5 || p.some((v) => !Number.isFinite(v)))) return null;
  return parts.map(([x, y, z, yaw, pitch]) => ({ x: clamp(x, -40, 40), y: clamp(y, 0.4, 14), z: clamp(z, -40, 40), yaw: wrapDeg(yaw), pitch: clamp(pitch, -45, 45) }));
}

/** The world's address: a ready-made kit by id (with its tagline), an own kit packed after the # like /play's. */
export function worldLink(origin: string, style: Style, kit: { id: string; line?: string } | { packed: string }, flight?: View[] | null): string {
  const q = new URLSearchParams({ style });
  if ("id" in kit) { q.set("kit", kit.id); if (kit.line) q.set("line", kit.line); }
  if (flight?.length) q.set("fly", encodeFlight(flight));
  return `${origin}/world?${q.toString().replace(/%7E/gi, "~")}${"packed" in kit ? `#${kit.packed}` : ""}`;
}

/** What a /world address asks for. Anything unknown falls back to the plaza and the page's own kit. */
export function readWorldLink(search: string, hash: string): { style: Style; kit: string | null; line: string; packed: string | null; flight: View[] | null } {
  const q = new URLSearchParams(search), style = q.get("style") as Style, packed = hash.replace(/^#/, "");
  return { style: STYLES.includes(style) ? style : "plaza", kit: q.get("kit") || null, line: cleanWords(q.get("line"), LIMITS.message), packed: packed.length > 1 ? packed : null, flight: decodeFlight(q.get("fly")) };
}
