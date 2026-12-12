"use client";

import type { BoardPlan, Glyph, Item, MaterialColors, Tile, TileId } from "@/lib/brand-board";
import { contrast, type RGB } from "@/lib/color";
import type { FontKey, Kit } from "@/lib/kit";
import type { Rect } from "@/lib/layout";
import { FONT_VAR } from "../render";
import type { Stage } from "./stage";

/** Draws the board on a 2D canvas: the live board, the PNGs and the loop all come from here, so they are the same. */
export type Pose = { alpha: number; dy: number };
export type Poses = { tiles: Record<TileId, Pose>; words: Record<TileId, Pose> };
export type Scene = { plan: BoardPlan; logo: HTMLImageElement; family: (f: FontKey) => string; /** null: no WebGL, so a still drawn in 2D. */ stage: Stage | null };
/** The lowest contrast found under any word of a tile, measured on the drawn pixels. */
export type Measured = { tile: TileId; ratio: number }[];

export async function loadScene(kit: Kit, plan: BoardPlan): Promise<Pick<Scene, "logo" | "family">> {
  const css = getComputedStyle(document.documentElement);
  const family = (f: FontKey) => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
  const logo = new Image();
  logo.src = kit.logo.src;
  const texts = plan.tiles.flatMap((t) => t.items).filter((x) => x.k === "text");
  await Promise.all([logo.decode(), ...texts.map((x) => document.fonts.load(`${x.weight} 40px ${family(x.font)}`, x.text).catch(() => null))]);
  return { logo, family };
}

function glyph(ctx: CanvasRenderingContext2D, r: Rect, g: Glyph, color: string) {
  const { x, y, w } = r, c = w / 2, lw = w * 0.13;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  if (g === "ring") { ctx.arc(c, c, c - lw / 2, 0, 7); ctx.stroke(); }
  else if (g === "dot") { ctx.arc(c, c, c * 0.5, 0, 7); ctx.fill(); }
  else if (g === "bars") { [0.5, 0.85, 0.3].forEach((h, i) => { ctx.moveTo(w * (0.18 + i * 0.32), w * 0.93); ctx.lineTo(w * (0.18 + i * 0.32), w * (0.93 - h * 0.86)); }); ctx.stroke(); }
  else if (g === "list") { [0.2, 0.5, 0.8].forEach((v, i) => { ctx.moveTo(lw / 2, w * v); ctx.lineTo(w * (i === 2 ? 0.6 : 0.93), w * v); }); ctx.stroke(); }
  else if (g === "play") { ctx.moveTo(w * 0.28, w * 0.16); ctx.lineTo(w * 0.86, c); ctx.lineTo(w * 0.28, w * 0.84); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (g === "grid") { for (const a of [0.06, 0.56]) for (const b of [0.06, 0.56]) ctx.roundRect(w * a, w * b, w * 0.38, w * 0.38, w * 0.1); ctx.fill(); }
  else if (g === "moon") { ctx.arc(c, c, c * 0.92, 0.55, 4.2); ctx.quadraticCurveTo(w * 0.5, w * 0.62, w * 0.89, w * 0.74); ctx.closePath(); ctx.fill(); }
  else { for (const v of [0.35, 0.68]) { ctx.moveTo(lw / 2, w * v); ctx.bezierCurveTo(w * 0.35, w * (v - 0.36), w * 0.6, w * (v + 0.36), w - lw / 2, w * v); } ctx.stroke(); }
  ctx.restore();
}

/** Without WebGL: plain pleats in the kit's colors, fading out where words sit. */
function still(ctx: CanvasRenderingContext2D, x: Extract<Item, { k: "mat" }>, c: MaterialColors) {
  const { x: X, y: Y, w, h } = x.rect, lean = h * 0.35, step = 46 * x.look.zoom;
  const tones = [c.deep, c.base, c.base, c.light, c.base, c.deep, c.extra];
  ctx.save();
  // Slants the pleats and their shading together.
  ctx.transform(1, 0, -lean / h, 1, (lean * (Y + h)) / h, 0);
  for (let i = -Math.ceil(lean / step) - 1, n = Math.ceil(w / step); i <= n; i++) {
    const at = X + i * step, g = ctx.createLinearGradient(at, 0, at + step, 0);
    g.addColorStop(0, c.floor); g.addColorStop(1, tones[(((i + Math.round(x.look.at * 10)) % 7) + 7) % 7]);
    ctx.fillStyle = g;
    ctx.fillRect(at, Y, step + 1, h);
  }
  ctx.restore();
  if (!x.calm) return;
  const side = x.calm.rect.h >= h, from = side ? X + x.calm.rect.w : Y + x.calm.rect.h;
  const g = side ? ctx.createLinearGradient(from, 0, from + x.calm.feather, 0) : ctx.createLinearGradient(0, from, 0, from + x.calm.feather);
  g.addColorStop(0, c.ground); g.addColorStop(1, `${c.ground}00`);
  ctx.fillStyle = g;
  ctx.fillRect(X, Y, w, h);
}

const REST: Pose = { alpha: 1, dy: 0 };

/**
 * Draws `tiles` at `scale` pixels per board unit, with the board's point `origin` at the canvas's top left. With
 * `measured`, reads the pixels under every line of text before drawing it.
 */
export function drawTiles(ctx: CanvasRenderingContext2D, s: Scene, tiles: Tile[], o: { scale: number; origin: { x: number; y: number }; phase: number; radius: number; poses?: Poses; measured?: Measured }) {
  const mats = tiles.flatMap((t) => t.items.filter((x) => x.k === "mat"));
  const spots = s.stage?.draw(mats.map((m) => ({ w: m.rect.w, h: m.rect.h, look: m.look, calm: m.calm })), o.phase, o.scale);
  for (const t of tiles) {
    const pose = o.poses?.tiles[t.id] ?? REST, words = o.poses?.words[t.id] ?? REST;
    if (pose.alpha <= 0) continue;
    let worst = Infinity;
    ctx.save();
    ctx.setTransform(o.scale, 0, 0, o.scale, -o.origin.x * o.scale, (pose.dy - o.origin.y) * o.scale);
    ctx.globalAlpha = pose.alpha;
    ctx.beginPath();
    ctx.roundRect(t.rect.x, t.rect.y, t.rect.w, t.rect.h, o.radius);
    ctx.clip();
    ctx.fillStyle = t.ground;
    ctx.fillRect(t.rect.x, t.rect.y, t.rect.w, t.rect.h);
    for (const x of t.items) {
      ctx.save();
      if (x.k === "mat") {
        ctx.beginPath();
        ctx.roundRect(x.rect.x, x.rect.y, x.rect.w, x.rect.h, x.radius);
        ctx.clip();
        const at = spots?.[mats.indexOf(x)];
        if (at && s.stage) ctx.drawImage(s.stage.canvas, at.x, at.y, x.rect.w * o.scale, x.rect.h * o.scale, x.rect.x, x.rect.y, x.rect.w, x.rect.h);
        else still(ctx, x, s.plan.colors);
      } else if (x.k === "box") {
        ctx.globalAlpha *= x.alpha ?? 1;
        // Shadow sizes are in device pixels, outside the transform.
        if (x.shadow) { ctx.shadowColor = `rgba(0,0,0,${x.shadow})`; ctx.shadowBlur = 60 * o.scale; ctx.shadowOffsetY = 22 * o.scale; }
        ctx.fillStyle = x.color;
        ctx.beginPath();
        ctx.roundRect(x.rect.x, x.rect.y, x.rect.w, x.rect.h, x.radius);
        ctx.fill();
        if (x.stroke) { ctx.shadowColor = "transparent"; ctx.strokeStyle = x.stroke; ctx.lineWidth = 3; ctx.stroke(); }
      } else if (x.k === "logo") {
        ctx.drawImage(s.logo, x.rect.x, x.rect.y, x.rect.w, x.rect.h);
      } else if (x.k === "glyph") {
        glyph(ctx, x.rect, x.glyph, x.color);
      } else {
        ctx.font = `${x.weight} ${x.size}px ${s.family(x.font)}`;
        ctx.letterSpacing = `${x.ls * x.size}px`;
        ctx.textAlign = x.anchor === "middle" ? "center" : "left";
        if (o.measured) {
          const w = Math.min(x.w, ctx.measureText(x.text).width), left = x.anchor === "middle" ? x.x - w / 2 : x.x;
          const d = ctx.getImageData((left - o.origin.x) * o.scale, (x.y - x.size * 0.8 - o.origin.y) * o.scale, Math.max(1, w * o.scale), Math.max(1, x.size * o.scale)).data;
          for (let i = 0; i < d.length; i += 4 * 7) worst = Math.min(worst, contrast(x.color, [d[i], d[i + 1], d[i + 2]] as RGB));
        }
        ctx.globalAlpha *= words.alpha;
        ctx.fillStyle = x.color;
        ctx.fillText(x.text, x.x, x.y + words.dy);
      }
      ctx.restore();
    }
    ctx.restore();
    if (worst < Infinity) o.measured?.push({ tile: t.id, ratio: worst });
  }
}

export function drawBoard(canvas: HTMLCanvasElement, s: Scene, o: { scale: number; phase: number; poses?: Poses; measured?: Measured }) {
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = s.plan.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawTiles(ctx, s, s.plan.tiles, { ...o, origin: { x: 0, y: 0 }, radius: s.plan.radius });
}

const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("canvas export failed"))), "image/png"));
const canvasOf = (w: number, h: number) => Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) });

/** The board at 3840 × 2160. */
export async function boardPng(s: Scene, phase = 0): Promise<Blob> {
  const scale = 1.6, c = canvasOf(s.plan.width * scale, s.plan.height * scale);
  drawBoard(c, s, { scale, phase });
  return png(c);
}

/** One tile on its own, square corners, at twice its size on the board. */
export async function tilePng(s: Scene, id: TileId, phase = 0): Promise<Blob> {
  const t = s.plan.tiles.find((x) => x.id === id)!, scale = 2, c = canvasOf(t.rect.w * scale, t.rect.h * scale);
  drawTiles(c.getContext("2d")!, s, [t], { scale, origin: t.rect, phase, radius: 0 });
  return png(c);
}
