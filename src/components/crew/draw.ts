"use client";

import { gradeInks, gradeLut, gradePixels, headerFaces, wallPlan } from "@/lib/crew";
import { rgbToHex } from "@/lib/color";
import { holoColors } from "@/lib/holo";
import type { FontKey } from "@/lib/kit";
import { openShader, shaderScene } from "@/lib/shader-scene";
import { placed, type Place } from "@/lib/wear";
import { FONT_VAR } from "../render";

/** Everything is drawn on canvases in this browser; no photo is uploaded. */
export type CrewKit = { name: string; logo: { pic: CanvasImageSource; w: number; h: number }; colors: string[]; display: FontKey; body: FontKey; scene: string | null };
export type Art = { lut: Uint8Array; ground: string; text: string; accent: string; chrome: string[]; display: string; body: string; scene: (w: number, h: number) => CanvasImageSource };
export type Member = { pic: CanvasImageSource; name: string; role: string };

/** The photo's share of the profile picture's width; the rest is the ring. */
export const PHOTO = 0.84;

export async function openArt(kit: CrewKit): Promise<Art> {
  const css = getComputedStyle(document.documentElement), family = (f: FontKey) => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
  const display = family(kit.display), body = family(kit.body);
  await Promise.all([document.fonts.load(`800 100px ${display}`), document.fonts.load(`600 40px ${body}`)]).catch(() => {});
  const { ground, text, accent } = holoColors(kit.colors), ink = gradeInks(kit.colors), [hi, mid, lo] = [ink.light, accent, ink.dark].map((c) => (typeof c === "string" ? c : rgbToHex(c.map(Math.round) as [number, number, number])));
  const scenes = new Map<string, CanvasImageSource>();
  const scene = (w: number, h: number) => {
    const key = `${w}x${h}`;
    if (!scenes.has(key)) {
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = ground; ctx.fillRect(0, 0, w, h);
      try {
        const s = openShader(shaderScene(kit.colors, 0, kit.scene).src, kit.colors, [w, h]);
        try { s.draw(1); ctx.drawImage(s.canvas, 0, 0, w, h); } finally { s.close(); }
      } catch { /* no WebGL 2: the flat ground stays */ }
      scenes.set(key, c);
    }
    return scenes.get(key)!;
  };
  return { lut: gradeLut(kit.colors), ground, text, accent, chrome: [hi, mid, lo], display, body, scene };
}

/** The photo as it sits in the circle, `side` pixels square, graded in the kit's inks. `mirror`: as a front camera shows it. */
export function framed(src: CanvasImageSource & { width: number; height: number }, place: Place, side: number, lut: Uint8Array, mirror = false, w = src.width, h = src.height): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = side;
  const ctx = c.getContext("2d", { willReadFrequently: true })!, p = placed(w, h, side, place);
  ctx.imageSmoothingQuality = "high";
  if (mirror) { ctx.translate(side, 0); ctx.scale(-1, 1); }
  ctx.drawImage(src, p.x, p.y, p.w, p.h);
  const px = ctx.getImageData(0, 0, side, side);
  gradePixels(px.data, side, side, lut);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.putImageData(px, 0, 0);
  return c;
}

/** A chrome band: hard bright lines between the kit's dark and accent, as a polished metal ring catches a studio light. */
function chrome(ctx: CanvasRenderingContext2D, art: Art, cx: number, cy: number, turn = -0.6) {
  const [hi, mid, lo] = art.chrome, g = ctx.createConicGradient(turn, cx, cy);
  for (const [at, c] of [[0, hi], [0.05, mid], [0.17, lo], [0.235, mid], [0.25, hi], [0.27, hi], [0.33, mid], [0.48, lo], [0.6, mid], [0.615, hi], [0.63, mid], [0.78, lo], [0.9, mid], [0.97, hi], [1, hi]] as const) g.addColorStop(at, c);
  return g;
}

function ring(ctx: CanvasRenderingContext2D, art: Art, cx: number, cy: number, r0: number, r1: number) {
  ctx.beginPath(); ctx.arc(cx, cy, r1, 0, Math.PI * 2); ctx.arc(cx, cy, r0, 0, Math.PI * 2, true);
  ctx.fillStyle = chrome(ctx, art, cx, cy); ctx.fill();
  ctx.lineWidth = Math.max(1, (r1 - r0) * 0.08); ctx.strokeStyle = art.ground;
  for (const r of [r0, r1]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
}

function logoIn(ctx: CanvasRenderingContext2D, { pic, w, h }: CrewKit["logo"], cx: number, cy: number, side: number) {
  const k = side / Math.max(w, h);
  ctx.drawImage(pic, cx - (w * k) / 2, cy - (h * k) / 2, w * k, h * k);
}

/** The profile picture, `S` square: the photo in a circle, the chrome ring round it, the logo on a badge at the lower right. All inside the circle X crops to. Without a photo the kit's scene waits in the circle. */
export function drawPfp(ctx: CanvasRenderingContext2D, S: number, photo: CanvasImageSource | null, kit: CrewKit, art: Art) {
  const c = S / 2, r0 = (S * PHOTO) / 2, r1 = S * 0.497;
  ctx.fillStyle = art.ground; ctx.fillRect(0, 0, S, S);
  ctx.save();
  ctx.beginPath(); ctx.arc(c, c, r0, 0, Math.PI * 2); ctx.clip();
  ctx.drawImage(photo ?? art.scene(512, 512), c - r0, c - r0, r0 * 2, r0 * 2);
  ctx.restore();
  ring(ctx, art, c, c, r0, r1);
  const a = Math.PI / 4, d = S * 0.37, br = S * 0.085, bx = c + Math.cos(a) * d, by = c + Math.sin(a) * d;
  ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2);
  ctx.fillStyle = chrome(ctx, art, bx, by, 1.2); ctx.fill();
  ctx.beginPath(); ctx.arc(bx, by, br * 0.82, 0, Math.PI * 2); ctx.fillStyle = art.ground; ctx.fill();
  logoIn(ctx, kit.logo, bx, by, br * 1.05);
}

/** Text at `size` or smaller, so it is never wider than `most`. */
function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, family: string, most: number) {
  ctx.font = `${weight} ${size}px ${family}`;
  const w = ctx.measureText(text).width;
  if (w > most) ctx.font = `${weight} ${Math.max(8, Math.floor((size * most) / w))}px ${family}`;
}

/** The scene the wall and header stand on, flattened under the ground color so words read on it. */
function ground(ctx: CanvasRenderingContext2D, W: number, H: number, art: Art, keep: number) {
  ctx.drawImage(art.scene(W, H), 0, 0, W, H);
  ctx.globalAlpha = 1 - keep; ctx.fillStyle = art.ground; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
}

/** The team wall: the crew's name, then everyone's profile picture with their name and role under it. */
export function drawWall(ctx: CanvasRenderingContext2D, W: number, H: number, crew: string, kit: CrewKit, art: Art, members: Member[]) {
  const plan = wallPlan(members.length, W, H), cellW = members.length ? Math.min(W - plan.pad * 2, plan.r * 2.35) : 0;
  ground(ctx, W, H, art, 0.4);
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; ctx.fillStyle = art.text;
  const logo = plan.title.size * 0.9;
  fitText(ctx, crew || kit.name, 800, plan.title.size, art.display, W - plan.pad * 2 - logo * 1.6);
  ctx.fillText(crew || kit.name, plan.title.x, plan.title.y);
  logoIn(ctx, kit.logo, W - plan.pad - logo / 2, plan.title.y - plan.title.size * 0.35, logo);
  ctx.textAlign = "center";
  members.slice(0, plan.cells.length).forEach((m, i) => {
    const { cx, cy } = plan.cells[i], r = plan.r;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(m.pic, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
    ctx.fillStyle = art.text;
    fitText(ctx, m.name, 700, plan.name, art.display, cellW);
    ctx.fillText(m.name, cx, cy + r + plan.name * 1.35);
    ctx.globalAlpha = 0.72;
    fitText(ctx, m.role, 500, plan.role, art.body, cellW);
    ctx.fillText(m.role, cx, cy + r + plan.name * 1.35 + plan.role * 1.5);
    ctx.globalAlpha = 1;
  });
}

/** An X header, 1500 × 500: the crew's name and a line on the right, and the crew's faces in a row when there are some. The bottom left stays clear for the profile picture. */
export function drawHeader(ctx: CanvasRenderingContext2D, crew: string, line: string, kit: CrewKit, art: Art, faces: CanvasImageSource[]) {
  const W = 1500, H = 500, right = W - 70;
  ground(ctx, W, H, art, 0.55);
  ctx.textAlign = "right"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = art.text;
  fitText(ctx, crew || kit.name, 800, faces.length ? 104 : 132, art.display, W * 0.6);
  ctx.fillText(crew || kit.name, right, faces.length ? 160 : 250);
  ctx.globalAlpha = 0.78;
  fitText(ctx, line, 600, 34, art.body, W * 0.6);
  ctx.fillText(line, right, faces.length ? 214 : 310);
  ctx.globalAlpha = 1;
  if (!faces.length) { logoIn(ctx, kit.logo, right - 60, 400, 120); return; }
  headerFaces(faces.length, W, H).forEach(({ cx, cy, r }, i) => {
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(faces[i], cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
  });
}

export const pngOf = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
