"use client";

import { hexToRgb } from "@/lib/color";
import type { Img } from "@/lib/embroider";
import type { Pt } from "@/lib/morph";
import { PAGE, place, type Dress, type PopUp } from "@/lib/popup";
import { outline } from "@/lib/popup-files";
import { project, type View } from "./stage";

/**
 * The card as plain shapes on a 2D canvas, seen from the same place as on the stage and lit by the same sun. It is there
 * at once: the page shows it while the graphics driver builds the stage, and for good where there is no 3D.
 */
export type Flat = { card: PopUp; layers: Pt[][][]; floor: Pt[][]; back: Pt[][]; pic: HTMLCanvasElement | null };
export function flatOf(card: PopUp, img: Img | null): Flat {
  let pic: HTMLCanvasElement | null = null;
  if (img) { pic = document.createElement("canvas"); pic.width = img.w; pic.height = img.h; pic.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.w, img.h), 0, 0); }
  return { card, layers: card.layers.map((l) => outline(card, l.paper)), floor: outline(card, card.floor), back: outline(card, card.back), pic };
}

type V3 = [number, number, number];
/** The table lies under the card's two sheets of paper, as on the stage. */
const TABLE = -1.4, HALF = PAGE.w / 2, SHADE = 0.3;
const PAGE_EDGE: Pt[] = [[-HALF, 0], [HALF, 0], [HALF, PAGE.h], [-HALF, PAGE.h]];
/** A color under so much light, 1 being its own. */
const lit = (hex: string, by: number) => `rgb(${hexToRgb(hex).map((v) => Math.round(255 * Math.min(1, by * (v / 255) ** 2.2) ** (1 / 2.2))).join(" ")})`;

export function drawFlat(canvas: HTMLCanvasElement, f: Flat, d: Dress, view: View): void {
  const x = canvas.getContext("2d")!, W = canvas.width, H = canvas.height, { card: c } = f, deg = Math.min(100, view.open), a = (deg * Math.PI) / 180;
  const size = Math.hypot(...view.sun), sun = view.sun.map((v) => v / size) as V3, put = (p: V3): Pt => { const q = project(view, p); return [W / 2 + q.x * H, H / 2 - q.y * H]; };
  /** The way the layers and the back look, and how much light they, the floor and the wall get. */
  const n: V3 = [0, -Math.cos(a), Math.sin(a)], light = (v: number) => 0.36 + 1.02 * Math.max(0, v), face = light(sun[1] * n[1] + sun[2] * n[2]), ground = light(sun[1]), wall = light(sun[2]);
  const up = (depth: number) => ([q, s]: Pt): V3 => { const [y, z] = place(depth, s, deg); return [q, y, z]; }, down = ([q, s]: Pt): V3 => [q, 0, s];
  const path = (loops: Pt[][], to: (p: Pt) => V3) => { const p = new Path2D(); for (const l of loops) { l.forEach((q, i) => p[i ? "lineTo" : "moveTo"](...put(to(q)))); p.closePath(); } return p; };
  const fill = (p: Path2D, color: string) => { x.fillStyle = color; x.fill(p, "evenodd"); };
  /** The shadow `loops` throw on a plane with normal `m` through `o`, only where that plane's own shape is. */
  const shadow = (loops: Pt[][], from: (p: Pt) => V3, m: V3, o: V3, on: Path2D, color: string) => {
    const down1 = sun[0] * m[0] + sun[1] * m[1] + sun[2] * m[2]; if (down1 < 0.05) return;
    x.save(); x.clip(on, "evenodd");
    fill(path(loops, (q) => { const p = from(q), t = ((p[0] - o[0]) * m[0] + (p[1] - o[1]) * m[1] + (p[2] - o[2]) * m[2]) / down1; return [p[0] - sun[0] * t, p[1] - sun[1] * t, p[2] - sun[2] * t]; }), color);
    x.restore();
  };

  // The room: a wall over a table, each with the card's shadow on it.
  const a0 = put([-90, TABLE, -view.wall]), b0 = put([90, TABLE, -view.wall]), slope = (b0[1] - a0[1]) / (b0[0] - a0[0]), left = a0[1] - a0[0] * slope, right = left + W * slope, over = new Path2D(), under = new Path2D(), far = (p: Path2D, y: number) => { p.moveTo(0, left); p.lineTo(W, right); p.lineTo(W, y); p.lineTo(0, y); p.closePath(); };
  far(over, 0); far(under, H); x.setTransform(1, 0, 0, 1, 0, 0); fill(under, lit(d.world, ground)); x.fillStyle = lit(d.world, wall); x.fill(over);
  shadow([PAGE_EDGE], up(0), [0, 0, 1], [0, 0, -view.wall], over, lit(d.world, SHADE)); for (const to of [up(0), down]) shadow([PAGE_EDGE], to, [0, 1, 0], [0, TABLE, 0], under, lit(d.world, SHADE));

  // Seen from in front of the back page, the layers hide each other from the back on; seen from behind it, the other way round.
  const front = view.eye[1] * n[1] + view.eye[2] * n[2] > 0, rim = Math.max(1, H / 900), order = c.layers.map((_, i) => i), backs = path(f.back, up(0));
  const edge = (p: Path2D) => { x.strokeStyle = lit(d.sheet, 0.8); x.lineWidth = rim; x.stroke(p); };
  const back = () => {
    if (!front) return fill(path([PAGE_EDGE], up(0)), lit(d.behind, light(-sun[1] * n[1] - sun[2] * n[2])));
    fill(path([PAGE_EDGE], up(0)), lit(d.behind, SHADE)); fill(backs, lit(d.sheet, face));
    shadow(f.layers[order.length - 1], up(c.layers[order.length - 1].depth), n, [0, 0, 0], backs, lit(d.sheet, SHADE));
  };
  fill(path([PAGE_EDGE], down), lit(d.behind, SHADE)); fill(path(f.floor, down), lit(d.sheet, ground)); if (front) back();
  for (const i of front ? order.reverse() : order) {
    const l = c.layers[i], to = up(l.depth), p = path(f.layers[i], to), o: V3 = [0, 0, l.depth];
    const straps = () => { for (const s of c.straps) if (s.layer === i) fill(path([[[s.x0, s.from], [s.x1, s.from], [s.x1, s.to], [s.x0, s.to]]], ([q, depth]) => up(depth)([q, s.at])), lit(d.inks[i], ground)); };
    straps(); fill(p, front ? lit(d.inks[i], face) : lit(d.sheet, SHADE));
    if (front && !i && f.pic) picture(x, p, f.pic, c.logo, (q) => put(to(q)), Math.min(1, face));
    if (front && i) shadow(f.layers[i - 1], up(c.layers[i - 1].depth), n, o, p, lit(d.inks[i], SHADE));
    edge(p);
  }
  if (!front) back();
  x.strokeStyle = lit(d.sheet, 0.8); x.lineWidth = rim * 2; x.beginPath(); for (const [i, q] of [PAGE_EDGE[3], PAGE_EDGE[2]].entries()) x[i ? "lineTo" : "moveTo"](...put(down(q))); x.stroke();
}
/** The logo's own picture on the front layer, in upright strips, each a little slanted: near enough to the way it recedes. */
function picture(x: CanvasRenderingContext2D, on: Path2D, pic: HTMLCanvasElement, l: PopUp["logo"], put: (p: Pt) => Pt, light: number): void {
  const n = 12, w = pic.width / n;
  x.save(); x.clip(on, "evenodd"); x.imageSmoothingQuality = "high"; x.filter = light < 0.98 ? `brightness(${light ** (1 / 2.2)})` : "none";
  for (let i = 0; i < n; i++) {
    const at = (k: number) => l.x - l.w / 2 + (l.w * k) / n, a = put([at(i), l.y + l.h]), b = put([at(i + 1), l.y + l.h]), c = put([at(i), l.y]), more = i < n - 1 ? 1 : 0;
    x.setTransform((b[0] - a[0]) / w, (b[1] - a[1]) / w, (c[0] - a[0]) / pic.height, (c[1] - a[1]) / pic.height, a[0], a[1]); x.drawImage(pic, i * w, 0, w + more, pic.height, 0, 0, w + more, pic.height);
  }
  x.restore();
}
