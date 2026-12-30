import type { Look, Puzzle } from "@/lib/jigsaw";

/** Where the camera stands, without three: the page places its first, flat picture with this while the real one is still being made ready. */
export const THICK = 0.24;
export type V3 = [number, number, number];
export type View = { eye: V3; at: V3; fov: number; up?: V3; /** Lens radius, for a shallow focus on `at`. */ lens?: number };

/** Looks at a table w × h cells so that all of it is in the picture. */
export function viewOf(w: number, h: number, aspect: number, slant: number, turn = 0): View {
  const s = (slant * Math.PI) / 180, a = (turn * Math.PI) / 180, t = Math.tan((14 * Math.PI) / 180), far = Math.max(h / 2 / t, w / 2 / (t * aspect)) + (h / 2) * Math.sin(s) + 0.4;
  return { at: [0, 0, 0], eye: [-Math.sin(a) * Math.sin(s) * far, -Math.cos(a) * Math.sin(s) * far, Math.cos(s) * far], fov: 28, up: [Math.sin(a), Math.cos(a), 0] };
}
export const wholeView = (p: Puzzle, aspect: number) => viewOf(p.cols * 1.24, p.rows * 1.24, aspect, 22, -7);
export const tableOf = (look: Look, p: Puzzle) => ({ hexes: [...look.table], lines: [[0.5, -1, p.rows * 0.22]] as V3[] });

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** A CSS matrix that lays a flat element, `px` pixels to a cell and its top left at (x, y, z) on the table, into a picture w × h. */
export function layFlat(v: View, w: number, h: number, [x, y, z]: V3, px: number): string {
  const back = unit(sub(v.eye, v.at)), side = unit(cross(v.up ?? [0, 1, 0], back)), up = cross(back, side), f = h / 2 / Math.tan((v.fov * Math.PI) / 360), o = sub([x, y, z], v.eye), d: V3[] = [[1 / px, 0, 0], [0, -1 / px, 0], o];
  // Each column: picture x and y times the depth, and the depth.
  const [a, b, c] = d.map((q) => { const deep = -dot(q, back); return [dot(q, side) * f + (w / 2) * deep, -dot(q, up) * f + (h / 2) * deep, deep]; });
  return `matrix3d(${[a[0], a[1], 0, a[2], b[0], b[1], 0, b[2], 0, 0, 1, 0, c[0], c[1], 0, c[2]].join(",")})`;
}
