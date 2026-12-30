import type { Scan, Wall } from "@/lib/laser";

/** What a picture of the street is made of. Lengths are feet, x right, y up, the wall at z = 0 and the street toward +z. */
export type V3 = [number, number, number];
/** `lens` is the focal length in half picture heights; `shift` slides the picture like an architect's camera, so walls stay upright. */
export type View = { eye: V3; at: V3; lens: number; shift: [number, number] };
export type Shot = {
  wall: Wall; scan: Scan; view: View; time?: number;
  /** The moment the river stands at. It is part of the kept picture, so only a film that can wait moves it. */
  flow?: number;
  /** How bright each point's line on the wall and its light in the air are. All on when left out. */
  line?: (i: number) => number; air?: (i: number) => number;
  /** Where the dot itself is, as a point of the scan. */
  dot?: number | null;
  /** How strong the dot and its one ray are, 1 when left out. */
  ray?: number;
  /** Averaged passes for the buildings, and how many of them one draw may add: a page adds one a frame, so it never stalls. */
  passes?: number; step?: number;
  projector?: V3; beams?: number; thick?: number;
  /** Middle and half height of the mark, when not the wall's own. */
  place?: { x: number; y: number; r: number };
};
/** Where the mark sits on each wall and how tall half of it is: 40 feet on the tower. */
export const PLACE: Record<Wall, { x: number; y: number; r: number }> = { tower: { x: 0, y: 35, r: 20 }, brick: { x: 0, y: 28, r: 18 }, water: { x: 0, y: 32, r: 18 } };
export const PROJECTOR: V3 = [27, 4.2, 52];

/** The street seen from across the road for a picture of any shape: the mark whole, walls upright, the projector low in the right corner. */
export function frameFor(wall: Wall, aspect: number): Pick<Shot, "view" | "projector"> {
  const [eye, middle]: [V3, number] = wall === "tower" ? [[-24, 6, 92], 29.5] : wall === "brick" ? [[-20, 6, 90], 26] : [[10, 9, 97], 27];
  const lens = Math.min(2.7, 2.15 * Math.max(0.5, aspect)), far = eye[2], sx = (-eye[0] / far) * lens + Math.max(0, aspect - 1) * 0.2, sy = ((middle - eye[1]) / far) * lens, near = 26;
  return { view: { eye, at: [eye[0], eye[1], eye[2] - 10], lens, shift: [sx, sy] }, projector: [eye[0] + ((0.78 * aspect + sx) * near) / lens, Math.max(3.4, eye[1] + ((-0.86 + sy) * near) / lens), far - near] };
}
