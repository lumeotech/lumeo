"use client";

import { hexToRgb, luminance, rgbToHex, type RGB } from "@/lib/color";
import { COURSE, courseBars, SCALE, SHAPES, type Drop, type Look } from "@/lib/marbles";

/**
 * The marble drop on a 2D canvas: a clear cabinet with thick acrylic edges on a polished pale stone wall, in hard
 * sunlight. Each color of marble is painted once, as a crisp glossy disc with a hard shadow of its own, and stamped
 * where the drop says. While the last marbles fall, the view moves in from the whole cabinet to its window.
 */
export type Scene = { drop: Drop; look: Look; color: Int8Array; colors: string[]; neutral: string };

/** How long the finished logo is held at the end of the video. */
export const HOLD = 2.4;
export const secondsOf = (drop: Drop) => drop.frames / 60 + HOLD;

const mix = (a: string, b: string, k: number) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex([0, 1, 2].map((i) => Math.round(x[i] + (y[i] - x[i]) * k)) as RGB); };
const STONE = "#DAD4C8", SUN = "#F7F2E7", SHADE = "#B9B2A6";

/** Marbles painted for one scale, kept until the scale or the colors change. */
export type Sprites = { key: string; pics: HTMLCanvasElement[]; shadow: HTMLCanvasElement; size: number };

function paintSprites(colors: string[], r: number): Sprites {
  const size = Math.ceil(r * 2 + 2), sheet = (w = size, h = w) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; };
  const pics = colors.map((c) => {
    const [pic, x] = sheet(), m = size / 2, disc = (dx: number, dy: number, R: number, fill: string | CanvasGradient) => { x.fillStyle = fill; x.beginPath(); x.arc(m + dx * r, m + dy * r, R * r, 0, Math.PI * 2); x.fill(); };
    // Glass: dark where the sun enters, bright on the far side where it is gathered, and a crisp dark rim.
    const g = x.createRadialGradient(m + r * 0.28, m + r * 0.34, r * 0.05, m, m, r);
    const deep = luminance(hexToRgb(c)) > 0.6 ? 0.5 : 1; // a pale marble with full shading reads as grey
    g.addColorStop(0, mix(c, "#FFFFFF", 0.42)); g.addColorStop(0.45, c); g.addColorStop(0.86, mix(c, "#000000", 0.24 * deep)); g.addColorStop(1, mix(c, "#000000", 0.5 * deep));
    disc(0, 0, 1, g);
    x.strokeStyle = "rgba(255,255,255,0.6)"; x.lineWidth = Math.max(0.8, r * 0.09); x.lineCap = "round";
    x.beginPath(); x.arc(m, m, r * 0.78, Math.PI * 0.12, Math.PI * 0.42); x.stroke();
    // The sun itself, a hard window-shaped glint.
    x.translate(m - r * 0.34, m - r * 0.4); x.rotate(-0.72); x.fillStyle = "#FFFFFF";
    x.beginPath(); x.roundRect(-r * 0.27, -r * 0.16, r * 0.54, r * 0.32, r * 0.13); x.fill();
    return pic;
  });
  const [shadow, x] = sheet();
  x.fillStyle = "rgba(48,38,24,0.4)"; x.beginPath(); x.arc(size / 2, size / 2, r * 0.98, 0, Math.PI * 2); x.fill();
  return { key: "", pics, shadow, size };
}

const ease = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };

/** Pixels per height of the window, and where the floor and the left wall are, `t` seconds in, on a W × H canvas. */
export function camera(W: number, H: number, scene: Pick<Scene, "drop" | "look">, t: number) {
  const a = SHAPES[scene.look.shape].a, u = Math.min(W, H) / 1080, side = 54 * u, foot = 84 * u, wide = (W - side * 2) / a, end = scene.drop.frames / 60;
  const far = Math.min(wide, (H - foot) / (1 + COURSE + 0.03)), close = Math.min(wide, (H - foot) / 1.05), k = ease((t - end * 0.52) / (end * 0.48)), s = far * (close / far) ** k;
  // Room left over is shared above and below.
  const floor = H - foot - Math.max(0, H - foot - close * (1 + COURSE)) / 2;
  return { s, close, x: (W - a * s) / 2, floor, a, u };
}

/** One frame, `t` seconds after the first marble is let go. `keep` holds the painted marbles between frames. */
export function drawMarbles(ctx: CanvasRenderingContext2D, scene: Scene, W: number, H: number, t: number, keep: { sprites?: Sprites }) {
  const { drop, look } = scene, c = camera(W, H, scene, t), { s, x: left, floor, a, u } = c, X = (v: number) => left + v * s, Y = (v: number) => floor + (v - 1) * s;
  const r = drop.d / 2, R = r * c.close, all = [...scene.colors, scene.neutral], key = `${all.join()}|${R.toFixed(2)}`;
  if (keep.sprites?.key !== key) keep.sprites = { ...paintSprites(all, R), key };
  const { pics, shadow, size } = keep.sprites, frame = Math.min(drop.frames - 1, Math.max(0, Math.round(t * 60))), n = drop.n, at = frame * n * 2, T = 26 * u, top = -T * 2, right = X(a);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  wall(ctx, W, H, u);

  // The cabinet's own shadow on the wall, with the bright line thick acrylic throws beside it.
  const sx = 46 * u, sy = 34 * u;
  ctx.fillStyle = "rgba(70,58,40,0.30)"; ctx.fillRect(left - T + sx, top, right - left + T * 2, floor + T + sy - top);
  ctx.fillStyle = "rgba(255,251,240,0.9)"; ctx.fillRect(right + T + sx - 9 * u, top, 4 * u, floor + sy - top);
  // Its back panel, sunlit.
  ctx.fillStyle = "#F1ECE2"; ctx.fillRect(left, top, right - left, floor - top);
  ctx.save(); ctx.beginPath(); ctx.rect(left, top, right - left, floor - top); ctx.clip();
  sunShapes(ctx, W, H, "#FFFDF7");

  const px = SCALE, stamp = (pic: HTMLCanvasElement, i: number, dx: number, dy: number, k: number) => ctx.drawImage(pic, X(drop.track[at + i * 2] / px - 1) - k / 2 + dx, Y(drop.track[at + i * 2 + 1] / px - 1) - k / 2 + dy, k, k);
  const k = (size * s) / c.close, rs = r * s, bars = courseBars(look.course, a);
  for (const b of bars) bar(ctx, X(b.x1) + rs * 1.5, Y(b.y1) + rs * 1.9, X(b.x2) + rs * 1.5, Y(b.y2) + rs * 1.9, b.r * s, true);
  ctx.imageSmoothingQuality = "high";
  for (let i = 0; i < n; i++) if (drop.track[at + i * 2]) stamp(shadow, i, rs * 0.55, rs * 0.7, k);
  for (let i = 0; i < n; i++) if (drop.track[at + i * 2]) stamp(pics[scene.color[i] < 0 ? pics.length - 1 : scene.color[i]], i, 0, 0, k);
  for (const b of bars) bar(ctx, X(b.x1), Y(b.y1), X(b.x2), Y(b.y2), b.r * s, false);
  ctx.restore();
  acrylic(ctx, left, right, floor, T, u, H);
}

/** Hard patches of window light, leaning the way the sun comes in. */
function sunShapes(ctx: CanvasRenderingContext2D, W: number, H: number, fill: string) {
  const u = Math.min(W, H) / 1080, lean = H * 0.42;
  ctx.fillStyle = fill;
  for (let x = -W * 0.12 - lean; x < W; x += 560 * u) {
    ctx.beginPath(); ctx.moveTo(x + lean, 0); ctx.lineTo(x + lean + 400 * u, 0); ctx.lineTo(x + 400 * u, H); ctx.lineTo(x, H); ctx.fill();
  }
}

/** Polished pale stone: big slabs, a few crisp veins, and the window's light across them. */
function wall(ctx: CanvasRenderingContext2D, W: number, H: number, u: number) {
  ctx.fillStyle = STONE; ctx.fillRect(0, 0, W, H);
  sunShapes(ctx, W, H, SUN);
  ctx.strokeStyle = "rgba(120,108,88,0.28)"; ctx.lineWidth = 1.6 * u;
  for (const [x, y, dx, dy] of [[-0.05, 0.3, 0.34, -0.42], [0.62, 1.05, 0.5, -0.5], [0.7, 0.12, 0.4, 0.26], [-0.1, 0.92, 0.3, -0.2]]) {
    ctx.beginPath(); ctx.moveTo(x * W, y * H);
    ctx.bezierCurveTo((x + dx * 0.3) * W, (y + dy * 0.1) * H, (x + dx * 0.5) * W, (y + dy * 0.8) * H, (x + dx) * W, (y + dy) * H); ctx.stroke();
  }
  // The joints between the slabs: a dark line with a lit edge.
  for (const x of [0.055, 0.945]) { ctx.fillStyle = SHADE; ctx.fillRect(x * W, 0, 2 * u, H); ctx.fillStyle = "#FFFFFF"; ctx.fillRect(x * W + 2 * u, 0, 1.5 * u, H); }
}

/** A brass peg or roof (or, `flat`, its shadow). */
function bar(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, r: number, flat: boolean) {
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  const line = (dx: number, dy: number, w: number, style: string) => { ctx.strokeStyle = style; ctx.lineWidth = w * 2; ctx.beginPath(); ctx.moveTo(x1 + dx, y1 + dy); ctx.lineTo(x2 + dx + 0.01, y2 + dy); ctx.stroke(); };
  if (flat) return line(0, 0, r, "rgba(70,55,30,0.32)");
  line(0, 0, r, "#7A5518"); line(0, -r * 0.06, r * 0.86, "#C9952F"); line(-r * 0.1, -r * 0.22, r * 0.56, "#EFC665"); line(-r * 0.24, -r * 0.4, r * 0.2, "#FFFBEA");
}

/** The front of the cabinet: thick polished edges that bend what is behind them, and a pane that catches the sun. */
function acrylic(ctx: CanvasRenderingContext2D, left: number, right: number, floor: number, T: number, u: number, H: number) {
  const src = ctx.canvas, W = src.width, slab = T * 1.5;
  // Each edge shows the marbles next to it, flipped and squeezed.
  const flip = (sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number, fx: number, fy: number) => {
    if (sx < 0 || sy < 0 || sx + sw > W || sy + sh > H || sw < 1 || sh < 1) return;
    ctx.save(); ctx.translate(fx < 0 ? dx + dw : dx, fy < 0 ? dy + dh : dy); ctx.scale(fx, fy); ctx.drawImage(src, sx, sy, sw, sh, 0, 0, dw, dh); ctx.restore();
  };
  const h = Math.floor(floor), deep = T * 2.4;
  flip(left, 0, deep, h, left - T, 0, T, h, -1, 1); flip(right - deep, 0, deep, h, right, 0, T, h, -1, 1);
  flip(left, floor - deep, right - left, deep, left - T, floor, right - left + T * 2, slab, 1, -1);
  const edge = (x: number, y: number, w: number, hh: number, along: boolean) => {
    const strip = (a: number, b: number, fill: string) => { ctx.fillStyle = fill; if (along) ctx.fillRect(x, y + a * hh, w, (b - a) * hh); else ctx.fillRect(x + a * w, y, (b - a) * w, hh); };
    strip(0, 1, "rgba(214,232,226,0.42)"); strip(0, 0.07, "rgba(255,255,255,0.95)"); strip(0.07, 0.13, "rgba(60,92,84,0.45)"); strip(0.36, 0.5, "rgba(255,255,255,0.5)"); strip(0.5, 0.54, "rgba(60,92,84,0.35)"); strip(0.86, 0.92, "rgba(255,255,255,0.8)"); strip(0.92, 1, "rgba(42,70,64,0.6)");
  };
  edge(left - T, 0, T, floor + slab, false); edge(right, 0, T, floor + slab, false); edge(left - T, floor, right - left + T * 2, slab, true);
  // The polished stone the cabinet stands on, under its own hard shadow.
  const y = floor + slab;
  ctx.fillStyle = "#EFE9DD"; ctx.fillRect(0, y, W, H - y);
  // Polished, so it mirrors what stands on it.
  ctx.globalAlpha = 0.34; flip(0, y - (H - y), W, H - y, 0, y, W, H - y, 1, -1); ctx.globalAlpha = 1;
  ctx.fillStyle = "rgba(70,58,40,0.34)"; ctx.beginPath(); ctx.moveTo(left - T, y); ctx.lineTo(right + T, y); ctx.lineTo(right + T + 80 * u, y + 40 * u); ctx.lineTo(left - T + 80 * u, y + 40 * u); ctx.fill();
  ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, y, left - T, 2.5 * u); ctx.fillRect(right + T, y, W - right - T, 2.5 * u);
  // Two bands of sun on the pane, thin enough to leave the logo alone.
  ctx.save(); ctx.beginPath(); ctx.rect(left, 0, right - left, floor); ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  for (const [x, w] of [[0.7, 0.055], [0.775, 0.016]]) { const p = left + (right - left) * x, q = (right - left) * w, lean = floor * 0.42; ctx.beginPath(); ctx.moveTo(p + lean * 0.5, 0); ctx.lineTo(p + q + lean * 0.5, 0); ctx.lineTo(p + q - lean * 0.5, floor); ctx.lineTo(p - lean * 0.5, floor); ctx.fill(); }
  ctx.restore();
}
