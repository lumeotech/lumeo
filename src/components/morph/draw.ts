"use client";

import { blur, logoShape } from "@/lib/cast";
import { inkOn } from "@/lib/collab";
import { area, between, inkFor, mix, normalise, perimeter, smooth, trace, type Loop, type Pair, type StyleId } from "@/lib/morph";

/** A logo picture as the canvas has it. */
export type Source = { pic: CanvasImageSource; w: number; h: number };
/** One side as the canvas needs it. */
export type Brand = { name: string; colors: string[]; font: string };
export type Art = { pairs: Pair[]; a: Brand; b: Brand; style: StyleId; names: boolean };
type Ctx = CanvasRenderingContext2D;

const N = 512;

/**
 * The logo's outlines in a box of side 1 centred on 0. The logo is drawn into N × N, its shape is read the way the cast
 * reads it (a mark on a plate is the mark), softened a little so the outline falls between pixels, then traced.
 */
export function outlinesOf({ pic, w, h }: Source): Loop[] {
  const c = document.createElement("canvas"), k = (N * 0.9) / Math.max(w, h, 1);
  c.width = c.height = N;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(pic, (N - w * k) / 2, (N - h * k) / 2, w * k, h * k);
  const mask = logoShape(ctx.getImageData(0, 0, N, N).data, N);
  if (!mask) throw new Error("No shape was found in this logo. Use a logo file with a see-through or plain background.");
  return normalise(trace(blur(Float32Array.from(mask), N, N, 2), N, N).map((l) => smooth(l, 2))).loops;
}

/** The loops as one path, `size` pixels across, centred at (x, y), squeezed `sx` wide. Drawn with the even-odd rule, holes stay holes. */
function path(ctx: Ctx, loops: Loop[], x: number, y: number, size: number, sx = 1) {
  ctx.beginPath();
  for (const l of loops) {
    l.forEach(([u, v], i) => (i ? ctx.lineTo(x + u * size * sx, y + v * size) : ctx.moveTo(x + u * size * sx, y + v * size)));
    ctx.closePath();
  }
}

/** Each point pushed out along its outline's normal by a wave that runs round the shape: the liquid surface. */
function ripple(loops: Loop[], amount: number, t: number): Loop[] {
  if (amount <= 0) return loops;
  return loops.map((l, k) => {
    // A small shape gets smaller and fewer waves, so a thin stroke ripples instead of turning into a zigzag.
    const s = Math.min(1, Math.sqrt(Math.abs(area(l))) / 0.35), len = perimeter(l), waves = Math.max(1, Math.round(len * 3)), amp = amount * s;
    return l.map((q, i) => {
    const a = l[(i - 1 + l.length) % l.length], b = l[(i + 1) % l.length], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    const w = amp * Math.sin((i / l.length) * Math.PI * 2 * waves + t * 5 + k * 1.7) * (0.6 + 0.4 * Math.sin((i / l.length) * Math.PI * 2 - t * 3));
    return [q[0] + (dy / d) * w, q[1] - (dx / d) * w] as [number, number];
    });
  });
}

/**
 * The logo in A's color on one side of a slanted seam and in B's on the other; the seam sweeps across as the morph
 * runs, so the color changes with a crisp edge instead of passing through a muddy middle.
 */
function seamed(ctx: Ctx, W: number, H: number, x: number, y: number, size: number, p: number, inks: [string, string], draw: (ink: string) => void, shape: (() => void) | null) {
  if (p <= 0.001 || p >= 0.999) { draw(inks[p < 0.5 ? 0 : 1]); return; }
  const slant = 0.4, at = x - size * 0.75 + size * 1.5 * p, top = at + y * slant, bottom = at - (H - y) * slant;
  const half = (pts: number[][]) => { ctx.beginPath(); pts.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v))); ctx.closePath(); ctx.clip(); };
  ctx.save(); half([[top, 0], [2 * W, 0], [2 * W, H], [bottom, H]]); draw(inks[0]); ctx.restore();
  ctx.save(); half([[-W, 0], [top, 0], [bottom, H], [-W, H]]); draw(inks[1]); ctx.restore();
  if (!shape) return;
  ctx.save();
  shape(); ctx.clip("evenodd");
  ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = Math.max(1.5, size * 0.006);
  ctx.beginPath(); ctx.moveTo(top, 0); ctx.lineTo(bottom, H); ctx.stroke();
  ctx.restore();
}

/** A hard-edged light stripe across what is clipped, `at` (0 to 1) of the way over. */
function glint(ctx: Ctx, x: number, y: number, r: number, at: number) {
  if (at <= 0 || at >= 1) return;
  const gx = x - 1.4 * r + at * 2.8 * r;
  ctx.save();
  ctx.translate(gx, y); ctx.rotate(0.42);
  ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.fillRect(-r * 0.05, -2 * r, r * 0.1, 4 * r);
  ctx.fillStyle = "rgba(255,255,255,0.28)"; ctx.fillRect(r * 0.09, -2 * r, r * 0.035, 4 * r);
  ctx.restore();
}

/**
 * One frame: `p` how far the morph is (0 logo A, 1 logo B), `t` the time in seconds, for the light and the liquid.
 * The ground and the logo's color blend from A's kit to B's; the names cross over under the logo.
 */
export function drawMorph(ctx: Ctx, W: number, H: number, art: Art, p: number, t: number) {
  const inks: [string, string] = [inkFor(art.a.colors), inkFor(art.b.colors)], ground = mix(art.a.colors[0], art.b.colors[0], p), ink = mix(inks[0], inks[1], p);
  const m = Math.min(W, H), size = m * (art.names ? 0.5 : 0.58), x = W / 2, y = art.names ? H * 0.45 : H / 2;
  const loops = between(art.pairs, p), mid = Math.sin(Math.PI * p);
  ctx.save();
  ctx.fillStyle = ground; ctx.fillRect(0, 0, W, H);

  if (art.style === "flat") {
    seamed(ctx, W, H, x, y, size, p, inks, (c) => { path(ctx, loops, x, y, size); ctx.fillStyle = c; ctx.fill("evenodd"); }, null);
  } else if (art.style === "chrome") {
    // A floor with a hard horizon, and the logo mirrored in it.
    const floor = y + size * 0.56, sx = 1 - 0.22 * mid;
    ctx.fillStyle = mix(ground, "#000000", 0.28); ctx.fillRect(0, floor, W, H - floor);
    ctx.fillStyle = mix(ground, "#FFFFFF", 0.35); ctx.fillRect(0, floor, W, Math.max(1, m * 0.002));
    ctx.save();
    ctx.beginPath(); ctx.rect(0, floor, W, H - floor); ctx.clip();
    ctx.translate(0, 2 * floor); ctx.scale(1, -1); ctx.globalAlpha = 0.2;
    path(ctx, loops, x, y + size * 0.06, size, sx); ctx.fillStyle = ink; ctx.fill("evenodd");
    ctx.restore();
    // The reflection fades out down the floor, so the names below stand on a clean ground.
    const fade = ctx.createLinearGradient(0, floor, 0, floor + size * 0.4), under = mix(ground, "#000000", 0.28);
    fade.addColorStop(0, under + "00"); fade.addColorStop(1, under);
    ctx.fillStyle = fade; ctx.fillRect(0, floor + 1, W, H - floor);
    seamed(ctx, W, H, x, y, size, p, inks, (c) => chromeLogo(ctx, loops, x, y, size, sx, c, p), () => path(ctx, loops, x, y, size, sx));
  } else {
    // Rings run out from the logo while it changes, crisp lines on the ground.
    ctx.lineWidth = Math.max(1, m * 0.003);
    for (let k = 0; k < 4; k++) {
      const r = (p * 1.6 - k * 0.22);
      if (r <= 0 || r >= 1.3) continue;
      ctx.strokeStyle = ink; ctx.globalAlpha = 0.28 * (1 - r / 1.3);
      ctx.beginPath(); ctx.ellipse(x, y + size * 0.05, size * (0.55 + r * 0.6), size * (0.55 + r * 0.6) * 0.92, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const wet = ripple(loops, 0.022 * mid, t);
    seamed(ctx, W, H, x, y, size, p, inks, (c) => liquidLogo(ctx, wet, x, y, size, c), () => path(ctx, wet, x, y, size));
  }

  if (art.names) names(ctx, W, H, art, p, ground);
  ctx.restore();
}

function chromeLogo(ctx: Ctx, loops: Loop[], x: number, y: number, size: number, sx: number, ink: string, p: number) {
  const depth = size * 0.05, steps = 14, dark = mix(ink, "#000000", 0.62);
  // The extrusion: copies of the shape stepped down and to the right, darkest at the back.
  for (let k = steps; k >= 1; k--) {
    const d = (k / steps) * depth;
    path(ctx, loops, x + d * 0.55, y + d, size, sx);
    ctx.fillStyle = mix(dark, ink, 0.35 * (1 - k / steps)); ctx.fill("evenodd");
  }
  const top = y - size / 2, g = ctx.createLinearGradient(x - size * 0.2, top, x + size * 0.2, top + size);
  // Chrome: a bright sky on top, a hard horizon, the kit color below it and a lighter floor at the bottom.
  [[mix(ink, "#FFFFFF", 0.92), 0], [mix(ink, "#FFFFFF", 0.45), 0.3], [mix(ink, "#000000", 0.25), 0.49], [mix(ink, "#FFFFFF", 0.85), 0.515], [ink, 0.62], [mix(ink, "#000000", 0.15), 0.82], [mix(ink, "#FFFFFF", 0.45), 1]].forEach(([c, s]) => g.addColorStop(s as number, c as string));
  path(ctx, loops, x, y, size, sx); ctx.fillStyle = g; ctx.fill("evenodd");
  ctx.save();
  ctx.clip("evenodd");
  // The top rim catches the light: the outline drawn a little lower, seen only inside the shape.
  path(ctx, loops, x, y + size * 0.012, size, sx); ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = size * 0.012; ctx.stroke();
  glint(ctx, x, y, size * 0.6, (p - 0.15) / 0.7);
  ctx.restore();
}

function liquidLogo(ctx: Ctx, loops: Loop[], x: number, y: number, size: number, ink: string) {
  const top = y - size / 2, g = ctx.createLinearGradient(0, top, 0, top + size);
  [[mix(ink, "#FFFFFF", 0.55), 0], [ink, 0.45], [mix(ink, "#000000", 0.5), 1]].forEach(([c, s]) => g.addColorStop(s as number, c as string));
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = size * 0.04; ctx.shadowOffsetY = size * 0.03;
  path(ctx, loops, x, y, size); ctx.fillStyle = g; ctx.fill("evenodd");
  ctx.restore();
  ctx.save();
  ctx.clip("evenodd");
  // Wet edges: a bright rim on top, a dark one underneath, both crisp.
  path(ctx, loops, x, y + size * 0.02, size); ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = size * 0.016; ctx.stroke();
  path(ctx, loops, x, y - size * 0.022, size); ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.lineWidth = size * 0.02; ctx.stroke();
  // A thin highlight line along the upper part of the shape.
  path(ctx, loops, x - size * 0.03, y + size * 0.045, size * 0.94); ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = size * 0.006; ctx.stroke();
  ctx.restore();
}

/** A's name gives way to B's: one fades and lifts out in the first half of the morph, the other comes in during the second. */
function names(ctx: Ctx, W: number, H: number, art: Art, p: number, ground: string) {
  const m = Math.min(W, H), px = Math.round(m * 0.06), y = H * 0.86, ink = inkOn([ground]);
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = ink;
  const one = (b: Brand, alpha: number, dy: number) => {
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.font = `800 ${px}px ${b.font}`;
    ctx.fillText(b.name, W / 2, y + dy * px, W * 0.9);
  };
  const out = Math.min(1, p / 0.5), inn = Math.max(0, (p - 0.5) / 0.5);
  one(art.a, 1 - out, -out * 0.4);
  one(art.b, inn, (1 - inn) * 0.4);
  ctx.globalAlpha = 1;
}
