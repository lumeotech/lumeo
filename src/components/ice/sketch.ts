"use client";

import { hexToRgb } from "@/lib/color";
import type { Img } from "@/lib/embroider";
import { momentAt, puddleEdge, SPAN, toAir, toLogo, type Block } from "@/lib/ice";
import { setting, type Shoot } from "./scene";

/**
 * The same studio on a flat canvas, for the seconds before the real one is built, and for browsers that cannot build it.
 * The block is the engine's own field at the same moment, cut into a few slices; the camera is the real one's.
 */
type P = [number, number, number];
/** The back wall, the sun and the water's color, as in stage.ts. */
const BACK = -2.6, SUN: P = [0.5, 1.42, -0.6], SHADE = [0.4, 0.33, 0.38];
/** The field is read this coarsely, and drawn this finely with the values between. */
const COARSE = 96, FINE = 512;

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const tone = (c: number) => { const v = Math.min(1, (c * (1 + c / 9)) / (1 + c * 0.24)); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
const sheet = () => { const c = document.createElement("canvas"); c.width = c.height = FINE; return c; };

/** What is ice at the depth z, once everything under `level` has melted, in one color, with a bright rim if asked. */
function slice(b: Block, level: number, sunk: number, z: number, [r, g, bl]: number[], rim: boolean): HTMLCanvasElement {
  const v = new Float32Array(COARSE * COARSE).fill(1), mid = b.foot + b.h / 2, step = SPAN / COARSE, c = sheet(), x = c.getContext("2d")!, out = x.createImageData(FINE, FINE);
  for (let j = 0; j < COARSE; j++) for (let i = 0; i < COARSE; i++) {
    const px = (i + 0.5) * step - SPAN / 2, py = mid + SPAN / 2 - (j + 0.5) * step;
    if (Math.abs(px) < b.half + step && py > -step && py < b.tall + step) v[j * COARSE + i] = Math.max(level * Math.max(0, toLogo(b, px, py, z)) - (1 - level) * toAir(b, px, py, z), sunk - py);
  }
  // Cell by cell between four readings, and only where there is ice.
  const px = FINE / COARSE, data = out.data;
  for (let j = 0; j < COARSE - 1; j++) for (let i = 0; i < COARSE - 1; i++) {
    const k = j * COARSE + i, a = v[k], e = v[k + 1], c0 = v[k + COARSE], f = v[k + COARSE + 1];
    // Over its own slope, or an edge that thins out slowly would be a smear.
    const slope = Math.max(1e-6, Math.hypot(e - a, c0 - a)) / px;
    if (Math.min(a, e, c0, f) >= slope) continue;
    for (let n = Math.ceil((j + 0.5) * px - 0.5); n < (j + 1.5) * px - 0.5; n++) for (let m = Math.ceil((i + 0.5) * px - 0.5); m < (i + 1.5) * px - 0.5; m++) {
      const s = (m + 0.5) / px - 0.5 - i, t = (n + 0.5) / px - 0.5 - j, far = ((a * (1 - s) + e * s) * (1 - t) + (c0 * (1 - s) + f * s) * t) / slope;
      if (far >= 1) continue;
      const lit = +rim * Math.max(0, Math.min(1, far / 2 + 4)) * 0.6, o = (n * FINE + m) * 4;
      data[o] = r + (255 - r) * lit; data[o + 1] = g + (255 - g) * lit; data[o + 2] = bl + (255 - bl) * lit; data[o + 3] = 255 * Math.min(1, 0.5 - far / 2);
    }
  }
  x.putImageData(out, 0, 0);
  return c;
}

/** The last slices of a block: a new clock or a new room does not cut it again. */
type Slices = { z: number; pic: HTMLCanvasElement }[];
const cuts = new WeakMap<Block, { level: number; back: Slices; front: Slices }>();

/** `block` and `print` are null while the logo is still being read: then there is the room and its clock. */
export function sketcher(canvas: HTMLCanvasElement, block: Block | null, print: Img | null, room: string, font: string): Shoot {
  const g = canvas.getContext("2d")!, set = setting(block ?? { half: 0.67, tall: 1.3 }, room, font), back = hexToRgb(room).map((v) => linear(v / 255)), hue = (k: number | number[]) => `rgb(${back.map((c, i) => tone(c * (typeof k === "number" ? k : k[i])))})`;
  const logo = sheet(), dark = sheet();
  if (block && print) {
    const raw = document.createElement("canvas"), k = FINE / SPAN / Math.max(print.w, print.h), a = logo.getContext("2d")!, b = dark.getContext("2d")!;
    raw.width = print.w; raw.height = print.h; raw.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(print.rgba), print.w, print.h), 0, 0);
    a.imageSmoothingQuality = "high"; a.drawImage(raw, (FINE - print.w * k) / 2, (FINE - print.h * k) / 2, print.w * k, print.h * k);
    b.drawImage(logo, 0, 0); b.globalCompositeOperation = "source-atop"; b.fillStyle = "rgba(0,0,0,.38)"; b.fillRect(0, 0, FINE, FINE);
  }
  return (part, left, freeze, _t, w, h, _passes, turn = 0.3) => {
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const { view: { eye, at, fov }, wall } = set(part, left, freeze.words, w, h), a = part >= 1 ? turn * 0.7 : turn, C = Math.cos(a), S = Math.sin(a), pitch = Math.atan2(at[1] - eye[1], eye[2] - at[2]), cp = Math.cos(pitch), sp = Math.sin(pitch), zoom = h / 2 / Math.tan(fov / 2);
    /** From the room to the picture; the camera only ever looks straight ahead and a little down. */
    const see = ([x, y, z]: P) => { const v = y - eye[1], f = eye[2] - z, deep = v * sp + f * cp; return [w / 2 + (x / deep) * zoom, h / 2 - ((v * cp - f * sp) / deep) * zoom]; };
    const turned = ([x, y, z]: P): P => [C * x + S * z, y, C * z - S * x];
    /** Lays a square picture over three corners: up left, up right, down left. */
    const lay = (pic: HTMLCanvasElement, ...corners: P[]) => { const [p, q, r] = corners.map(see); g.setTransform((q[0] - p[0]) / pic.width, (q[1] - p[1]) / pic.width, (r[0] - p[0]) / pic.height, (r[1] - p[1]) / pic.height, p[0], p[1]); g.drawImage(pic, 0, 0); g.resetTransform(); };
    const shape = (points: number[][]) => { g.beginPath(); points.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); };
    const line = see([0, 0, BACK])[1], top = see([0, 3, BACK])[1], wash = (a: number, b: number) => { const c = g.createLinearGradient(0, line, 0, top); c.addColorStop(0, hue(a)); c.addColorStop(1, hue(b)); return c; };
    g.imageSmoothingQuality = "high";
    g.fillStyle = wash(0.72, 0.85); g.fillRect(0, 0, w, h);
    g.fillStyle = wash(0.94, 1.1); shape([[-6, -2.6], [6, 4], [6, 6.6], [-6, 0]].map(([x, y]) => see([x, y, BACK]))); g.fill();
    const up = (wall.wide * wall.sheet.height) / wall.sheet.width / 2;
    lay(wall.sheet, [wall.x - wall.wide / 2, wall.y + up, BACK], [wall.x + wall.wide / 2, wall.y + up, BACK], [wall.x - wall.wide / 2, wall.y - up, BACK]);
    g.fillStyle = hue(0.9); g.fillRect(0, line, w, h - line);
    if (!block || !print) return;

    const { level, sunk, puddle } = momentAt(block, part), mid = block.foot + block.h / 2, R = SPAN / 2;
    let cut = cuts.get(block)!;
    if (cut?.level !== level) {
      const all = (f: number[], color: number[]) => (level >= 1 ? [] : f.map((k) => ({ z: k * block.thick, pic: slice(block, level, sunk, k * block.thick, color, Math.abs(k) > 0.9) })));
      cut = { level, back: all([-0.92, -0.45, 0], [146, 188, 200]), front: all([0.5, 0.92], [166, 206, 217]) };
      cuts.set(block, cut);
      for (const { pic } of cut.front) { const x = pic.getContext("2d")!; x.globalCompositeOperation = "source-atop"; x.fillStyle = "rgba(255,255,255,.4)"; for (const [from, wide] of [[0.2, 0.06], [0.29, 0.02]]) { x.beginPath(); x.moveTo((from + 0.3) * FINE, 0); x.lineTo((from + 0.3 + wide) * FINE, 0); x.lineTo((from - 0.2 + wide) * FINE, FINE); x.lineTo((from - 0.2) * FINE, FINE); x.fill(); } }
    }
    const logos = [-1, -0.6, -0.2, 0.2, 0.6, 1].map((k) => ({ z: block.deep * (1 - (1 - k) * (0.35 + 0.65 * level)), // Ice makes what is in it look less deep.
      pic: k === 1 ? logo : dark }));
    /** A slice standing up, or upside down in the water, or lying where the sun throws its shadow. */
    const stand = (pic: HTMLCanvasElement, z: number, to: (p: P) => P) => lay(pic, ...([[-R, mid + R], [R, mid + R], [-R, mid - R]] as const).map(([x, y]) => turned(to([x, y - sunk, z]))));
    const upright = (flip: 1 | -1) => {
      for (const { pic, z } of cut.back) stand(pic, z, ([x, y, d]) => [x, y * flip, d]);
      for (const { pic, z } of cut.front) stand(pic, z, ([x, y, d]) => [x, y * flip, d]);
      for (const { pic, z } of logos) stand(pic, z, ([x, y, d]) => [x, y * flip, d]);
      g.globalAlpha *= 0.17; for (const { pic, z } of cut.front) stand(pic, z, ([x, y, d]) => [x, y * flip, d]);
    };
    const shade = sheet(), s = shade.getContext("2d")!; s.drawImage(cut.back[2]?.pic ?? logo, 0, 0); s.globalCompositeOperation = "source-in"; s.fillStyle = hue(SHADE.map((c) => c + (1 - c) * 0.6)); s.fillRect(0, 0, FINE, FINE);
    for (const k of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]) stand(shade, k * (level < 1 ? block.thick : block.deep), ([x, y, z]) => [x - (y * SUN[0]) / SUN[1], 0, z - (y * SUN[2]) / SUN[1]]);
    if (puddle > 0) {
      g.save();
      shape(Array.from({ length: 120 }, (_, i) => { const q = (i / 120) * 2 * Math.PI, r = puddle * puddleEdge(q); return see(turned([Math.cos(q) * r, 0, Math.sin(q) * r])); }));
      g.fillStyle = "rgba(20,0,20,.06)"; g.fill(); g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = h / 500; g.stroke(); g.clip(); g.globalAlpha = 0.6; upright(-1);
      g.restore();
    }
    upright(1); g.globalAlpha = 1;
  };
}
