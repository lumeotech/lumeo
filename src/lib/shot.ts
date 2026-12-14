import type { Scene } from "./finish.ts";
import { openShader } from "./shader-scene.ts";

/** A team's own screenshot or product photo, standing in its scene. It is read in the browser and sent nowhere. */
export type Shot = { shot: string; back: string };

/** How far the near edge turns to the viewer, in radians, and how far the eye is, in card widths. */
const YAW = 0.42, EYE = 2.6, STRIPS = 320;

/** The card's size in the picture (1 = the picture's side), so that it fits the half of a poster that shows, with room around it. */
export function shotSize(aspect: number): { w: number; h: number } {
  const w = Math.min(0.58, 0.54 * aspect);
  return { w, h: w / aspect };
}

/** The screenshot on a card with round corners, as tall as it is drawn. */
function card(img: HTMLImageElement, w: number, h: number) {
  const c = document.createElement("canvas"), ctx = c.getContext("2d")!, phone = w / h < 0.7, r = phone ? w * 0.12 : Math.min(w, h) * 0.045, edge = phone ? w * 0.028 : Math.max(2, w * 0.004);
  c.width = Math.round(w); c.height = Math.round(h);
  const round = (inset: number) => { ctx.beginPath(); ctx.roundRect(inset, inset, c.width - inset * 2, c.height - inset * 2, Math.max(0, r - inset)); };
  round(0); ctx.fillStyle = phone ? "#0B0B0D" : "#FFFFFF"; ctx.fill();
  ctx.save(); round(edge); ctx.clip();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, edge, edge, c.width - edge * 2, c.height - edge * 2);
  ctx.restore();
  return c;
}

/** The card turned about its upright middle, seen from EYE: drawn in upright strips, each a little larger the nearer it is. */
function turned(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, cx: number, cy: number, yaw: number) {
  const W = c.width, sin = Math.sin(yaw), cos = Math.cos(yaw), eye = EYE * W, x = (u: number) => cx + (u * cos * eye) / (eye + u * sin);
  for (let i = 0; i < STRIPS; i++) {
    const u0 = (i / STRIPS - 0.5) * W, u1 = ((i + 1) / STRIPS - 0.5) * W, h = (c.height * eye) / (eye + ((u0 + u1) / 2) * sin);
    ctx.drawImage(c, (i / STRIPS) * W, 0, W / STRIPS, c.height, x(u0), cy - h / 2, x(u1) - x(u0) + 0.6, h);
  }
}

/** Opens the shot as a scene: in a clip the card slides in and turns a little while the scene moves behind it. */
export async function openShot({ shot, back }: Shot, palette: string[], size = 1600): Promise<Scene> {
  const img = new Image();
  img.src = shot;
  await img.decode();
  const scene = openShader(back, palette, size), { w, h } = shotSize(img.naturalWidth / img.naturalHeight), face = card(img, w * size, h * size), side = document.createElement("canvas"), e = side.getContext("2d")!;
  // The card's edge is its own outline, darker.
  side.width = face.width; side.height = face.height;
  e.drawImage(face, 0, 0); e.globalCompositeOperation = "source-atop"; e.fillStyle = "rgba(20,18,22,.72)"; e.fillRect(0, 0, side.width, side.height);
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d")!, flat = document.createElement("canvas"), f = flat.getContext("2d")!;
  canvas.width = canvas.height = flat.width = flat.height = size;
  return {
    canvas, close: scene.close,
    draw(at, fine) {
      scene.draw(at, fine);
      const inn = 1 - (1 - Math.min(1, at / 0.24)) ** 3, yaw = -YAW - (1 - at) * 0.3, cy = size * (0.5 + (1 - inn) * 0.85), px = size / 1600;
      f.clearRect(0, 0, size, size);
      for (let i = 4; i > 0; i--) turned(f, side, size * 0.485 + i * 2.6 * px, cy, yaw);
      turned(f, face, size * 0.485, cy, yaw);
      // Light from the upper left runs over the face.
      f.globalCompositeOperation = "source-atop";
      const s = size * (0.1 + at * 0.5), g = f.createLinearGradient(s - size * 0.3, 0, s + size * 0.3, size * 0.35);
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,.16)"); g.addColorStop(0.52, "rgba(255,255,255,.03)"); g.addColorStop(1, "rgba(255,255,255,0)");
      f.fillStyle = g; f.fillRect(0, 0, size, size);
      f.globalCompositeOperation = "source-over";
      ctx.shadowColor = "transparent"; ctx.drawImage(scene.canvas, 0, 0);
      ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 90 * px; ctx.shadowOffsetX = 26 * px; ctx.shadowOffsetY = 60 * px;
      ctx.drawImage(flat, 0, 0);
    },
  };
}
