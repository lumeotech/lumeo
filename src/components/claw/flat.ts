"use client";

import { BALL, BOX, CHUTE, RAIL, THICK, type LogoToy, type Machine } from "@/lib/claw";
import { hexToRgb } from "@/lib/color";
import type { Dress, View } from "./stage";
import { paintLine } from "./sticker";

/**
 * The machine as plain shapes on a 2D canvas, seen from the same place as on the stage. It is there at once: the page
 * shows it, with the toys falling in, while the graphics driver gets the stage ready.
 */
type V3 = readonly [number, number, number];

const linear = (hex: string) => hexToRgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
/** What each toy is cast in, and what the small one inside a capsule is: the same on the stage. */
export function castsOf(m: Machine, d: Dress): { color: string; small: string }[] {
  let logos = 0, rounds = 0;
  return Array.from({ length: m.n }, (_, i) => {
    const color = d.shells[(m.kind[i] ? rounds++ : logos++) % d.shells.length], other = d.shells[(rounds + 1) % d.shells.length];
    return { color, small: other === color ? d.light : other };
  });
}
/** A color of the logo on a toy of color `on`: its own, unless it would not show. */
export function inkOn(own: string, on: string, d: Dress): string {
  const a = linear(own), b = linear(on);
  return a.reduce((t, v, i) => t + Math.abs(v - b[i]), 0) < 0.35 ? (b[0] * 0.3 + b[1] * 0.59 + b[2] * 0.11 > 0.5 ? d.ink : d.light) : own;
}
/** A color under so much light, 1 being its own, and a little of the room's shine. */
const lit = (hex: string, by: number) => `rgb(${linear(hex).map((v) => Math.round(255 * Math.min(1, v * by + 0.03) ** (1 / 2.2))).join(" ")})`;

export function drawFlat(canvas: HTMLCanvasElement, v: View, d: Dress, name: string, font: string, logo: LogoToy | null, m: Machine | null): void {
  const c = canvas.getContext("2d")!, W = canvas.width, H = canvas.height, sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const back = unit(sub(v.eye, v.at)), right = unit(cross([0, 1, 0], back)), up = cross(back, right), zoom = H / 2 / Math.tan((v.fov * Math.PI) / 360);
  const deep = (p: V3) => -dot(sub(p, v.eye), back), put = (p: V3): [number, number] => { const q = sub(p, v.eye), k = zoom / Math.max(1, -dot(q, back)); return [W / 2 + dot(q, right) * k, H / 2 - dot(q, up) * k]; };
  const path = (l: V3[], p = new Path2D()) => { l.forEach((q, i) => p[i ? "lineTo" : "moveTo"](...put(q))); p.closePath(); return p; }, fill = (p: Path2D, color: string) => { c.fillStyle = color; c.fill(p); };
  /** A bar with round ends between two points, `r` thick. */
  const bar = (a: V3, b: V3, r: number, color: string) => { c.strokeStyle = color; c.lineWidth = (2 * r * zoom) / deep(a); c.beginPath(); c.moveTo(...put(a)); c.lineTo(...put(b)); c.stroke(); };
  const { x: BX, z: BZ, h: BH } = BOX, X = BX + 2.6, Z = BZ + 2.6, steel = "#C9CFD8";
  c.setTransform(1, 0, 0, 1, 0, 0); c.lineCap = c.lineJoin = "round";

  // The room, the wall behind the toys with the name on it, the floor and the chute.
  c.fillStyle = lit(d.room, 1.35); c.fillRect(0, 0, W, H); const far = put([0, -67, -900])[1]; c.fillStyle = d.tile ?? "#F6F7FA"; c.fillRect(0, far, W, H - far);
  for (const x of [-1, 1]) bar([x * X, -2, -Z], [x * X, BH, -Z], 2, lit(d.body, 0.6));
  const rear = path([[-BX, 0, -BZ], [BX, 0, -BZ], [BX, BH, -BZ], [-BX, BH, -BZ]]); fill(rear, lit(d.wall, 1.25));
  { const [x0, y0] = put([-BX, BH, -BZ]), [x1] = put([BX, BH, -BZ]), [, y1] = put([0, 0, -BZ]), [r, g, b] = linear(d.wall); c.fillStyle = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? d.ink : d.light; paintLine(c, name, font, (x0 + x1) / 2, y0 + (y1 - y0) * 0.36, (x1 - x0) * 0.8, (y1 - y0) * 0.26); }
  fill(path([[-BX, 0, -BZ], [BX, 0, -BZ], [BX, 0, BZ], [CHUTE.x, 0, BZ], [CHUTE.x, 0, CHUTE.z], [-BX, 0, CHUTE.z]]), lit(d.wall, 0.95)); fill(path([[-BX, 0, CHUTE.z], [CHUTE.x, 0, CHUTE.z], [CHUTE.x, 0, BZ], [-BX, 0, BZ]]), lit(d.ink, 0.7));

  if (m && logo) {
    const casts = castsOf(m, d), order = Array.from({ length: m.n }, (_, i) => i).sort((a, b) => deep([m.p[b * 3], m.p[b * 3 + 1], m.p[b * 3 + 2]]) - deep([m.p[a * 3], m.p[a * 3 + 1], m.p[a * 3 + 2]]));
    for (const i of order) {
      const o: V3 = [m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]], [x, y, z, w] = m.q.subarray(i * 4, i * 4 + 4), { color, small } = casts[i], scale = zoom / deep(o), [sx, sy] = put(o);
      // The three directions of the toy itself, in the room.
      const ax: V3 = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], ay: V3 = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], az: V3 = [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)], sees = unit(sub(v.eye, o));
      const cast = (hex: string, size: number) => {
        const near = dot(az, sees) > 0 ? 1 : -1, light = 0.72 + 0.5 * Math.max(0, near * (az[1] * 0.8 + az[2] * 0.5)), at = (s: number) => ([a, b]: readonly [number, number]): V3 => [0, 1, 2].map((k) => o[k] + size * (ax[k] * a + ay[k] * b + az[k] * s)) as unknown as V3;
        const all = (loops: LogoToy["core"], s: number) => { const p = new Path2D(); for (const l of loops) path(l.map(at(s)), p); return p; };
        c.lineWidth = 2 * THICK * size * scale;
        for (const [s, by] of [[-0.45, light * 0.62], [0.2, light]] as const) { const p = all(logo.core, near * s * THICK); c.strokeStyle = c.fillStyle = lit(hex, by); c.stroke(p); c.fill(p); }
        for (const v2 of logo.inks) { c.fillStyle = lit(inkOn(v2.color, hex, d), light); c.fill(all(v2.loops, near * THICK), "evenodd"); }
      };
      if (!m.kind[i]) { cast(color, 1); continue; }
      const r = BALL * scale, u = dot(ay, right), t = -dot(ay, up), tilt = Math.abs(dot(ay, sees)), turn = Math.atan2(t, u) + Math.PI / 2;
      c.fillStyle = "rgb(255 255 255 / .3)"; c.beginPath(); c.arc(sx, sy, r, 0, 7); c.fill(); cast(small, 0.5);
      // The colored half reaches from the belt to the side away from the clear one.
      c.fillStyle = lit(color, 1); c.beginPath(); c.arc(sx, sy, r, turn, turn + Math.PI); c.ellipse(sx, sy, r, r * tilt, turn, Math.PI, 0, dot(ay, sees) > 0); c.fill();
      c.strokeStyle = "rgb(255 255 255 / .55)"; c.lineWidth = r * 0.06; c.beginPath(); c.arc(sx, sy, r, 0, 7); c.stroke(); c.fillStyle = "rgb(255 255 255 / .8)"; c.beginPath(); c.ellipse(sx - r * 0.3, sy - r * 0.55, r * 0.26, r * 0.12, -0.5, 0, 7); c.fill();
    }
  }

  // The chute's glass, the rails and the claw, then the front of the cabinet over all of it.
  fill(path([[-BX, 0, CHUTE.z], [CHUTE.x, 0, CHUTE.z], [CHUTE.x, CHUTE.tall, CHUTE.z], [-BX, CHUTE.tall, CHUTE.z]]), "rgb(255 255 255 / .16)"); fill(path([[CHUTE.x, 0, CHUTE.z], [CHUTE.x, 0, BZ], [CHUTE.x, CHUTE.tall, BZ], [CHUTE.x, CHUTE.tall, CHUTE.z]]), "rgb(255 255 255 / .2)");
  bar([-BX, CHUTE.tall, CHUTE.z], [CHUTE.x, CHUTE.tall, CHUTE.z], 0.55, steel); bar([CHUTE.x, CHUTE.tall, CHUTE.z], [CHUTE.x, CHUTE.tall, BZ], 0.55, steel);
  for (const z of [-1.9, 1.9]) bar([-BX, RAIL.y + 0.6, z], [BX, RAIL.y + 0.6, z], 0.55, steel);
  const [hx, hy, hz]: V3 = m ? [m.claw.p[0], m.claw.p[1], m.claw.p[2]] : [4, RAIL.y - RAIL.up, 0]; bar([hx - 1.6, RAIL.y + 0.6, hz], [hx + 1.6, RAIL.y + 0.6, hz], 1.5, "#EDEFF3"); bar([hx, RAIL.y, hz], [hx, hy, hz], 0.2, steel);
  for (const a of [0.5, 2.6, 4.7]) { const p = (r: number, y: number): V3 => [hx + Math.cos(a) * r, hy + y, hz + Math.sin(a) * r]; bar(p(1.5, -0.6), p(5.4, -3), 0.5, steel); bar(p(5.4, -3), p(5.2, -7.5), 0.5, steel); bar(p(5.2, -7.5), p(1.6, -11), 0.5, "#EDEFF3"); }
  bar([hx, hy - 0.4, hz], [hx, hy + 0.6, hz], 1.9, "#EDEFF3");
  const box = (x0: number, x1: number, y0: number, y1: number, color: string) => fill(path([[x0, y0, Z + 2.2], [x1, y0, Z + 2.2], [x1, y1, Z + 2.2], [x0, y1, Z + 2.2]]), color);
  box(-X - 2.3, X + 2.3, -65, -3.6, lit(d.body, 0.85)); for (const x of [-1, 1]) bar([x * X, 0, Z], [x * X, BH, Z], 2.1, lit(d.body, 1)); box(-X - 5, X + 5, BH + 3.4, BH + 20, lit(d.body, 1)); box(-X - 0.6, X + 0.6, BH + 5.6, BH + 17.4, "#FFFFFF");
  for (const y of [-1.6, BH + 1.2]) bar([-X - 0.4, y, Z], [X + 0.4, y, Z], 2.1, lit(d.trim, 0.86));
  c.fillStyle = "#FFFDF4"; c.strokeStyle = "#8E929B"; c.lineWidth = (0.22 * zoom) / deep([0, BH, Z]); for (const [x, y] of bulbsAt()) { const [a, b] = put([x, y, Z + 2.6]); c.beginPath(); c.arc(a, b, (0.98 * zoom) / deep([x, y, Z + 2.6]), 0, 7); c.fill(); c.stroke(); }
}

/** The bulbs round the window: up one side, along the top, down the other. */
export function bulbsAt(): [number, number][] {
  const X = BOX.x + 2.6, nx = 18, ny = 14, at = (i: number) => 0.8 + (i * (BOX.h - 1.8)) / (ny - 1), side = Array.from({ length: ny }, (_, i) => i);
  return [...side.map((i): [number, number] => [-X, at(i)]), ...Array.from({ length: nx - 1 }, (_, i): [number, number] => [-X + ((i + 1) * 2 * X) / nx, BOX.h + 1.4]), ...side.reverse().map((i): [number, number] => [X, at(i)])];
}
