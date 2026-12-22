"use client";

import { inkOn, lockupName, mergePalette, type StyleId } from "@/lib/collab";

/** One side as the canvas needs it: its colors and its logo, already loaded. */
export type Brand = { name: string; colors: string[]; pic: CanvasImageSource; w: number; h: number };
export type Art = { a: Brand; b: Brand; style: StyleId; line: string; display: string; body: string };

/** The clip's length. The still is the clip's last frame. */
export const CLIP = 6;
const ease = (t: number, start: number, len: number) => { const x = Math.min(1, Math.max(0, (t - start) / len)); return 1 - (1 - x) ** 3; };
/** A light stripe crosses the chrome twice in the clip; never on the still. */
const glintAt = (t: number) => (t >= 2 && t < 3.2 ? (t - 2) / 1.2 : t >= 4.2 && t < 5.4 ? (t - 4.2) / 1.2 : -1);

type Ctx = CanvasRenderingContext2D;

function chrome(ctx: Ctx, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  [["#FDFDFD", 0], ["#A9ADB4", 0.22], ["#F4F5F7", 0.45], ["#6E737B", 0.62], ["#D9DCE0", 0.8], ["#8C9097", 1]].forEach(([c, s]) => g.addColorStop(s as number, c as string));
  return g;
}
const circle = (ctx: Ctx, x: number, y: number, r: number) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); };

function logo(ctx: Ctx, b: Brand, cx: number, cy: number, box: number) {
  const k = box / Math.max(b.w, b.h, 1);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(b.pic, cx - (b.w * k) / 2, cy - (b.h * k) / 2, b.w * k, b.h * k);
}

/** A light stripe across whatever path is clipped, at `at` (0 to 1) of the way. */
function glint(ctx: Ctx, cx: number, cy: number, r: number, at: number) {
  if (at < 0) return;
  const x = cx - 1.6 * r + at * 3.2 * r, g = ctx.createLinearGradient(x - r * 0.2, 0, x + r * 0.2, 0);
  g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.5)"); g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.save(); ctx.translate(x, cy); ctx.rotate(0.45); ctx.translate(-x, -cy);
  ctx.fillStyle = g; ctx.fillRect(x - r * 0.2, cy - 2 * r, r * 0.4, 4 * r);
  ctx.restore();
}

/** A logo on its own ground, set in a polished chrome rim with a hard-edged gloss. */
function coin(ctx: Ctx, b: Brand, cx: number, cy: number, r: number, shine: number) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = r * 0.22; ctx.shadowOffsetY = r * 0.08;
  circle(ctx, cx, cy, r); ctx.fillStyle = chrome(ctx, cx - r, cy - r, cx + r, cy + r); ctx.fill();
  ctx.restore();
  circle(ctx, cx, cy, r * 0.9); ctx.fillStyle = chrome(ctx, cx + r, cy + r, cx - r, cy - r); ctx.fill();
  ctx.save();
  circle(ctx, cx, cy, r * 0.84); ctx.clip();
  ctx.fillStyle = b.colors[0]; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  logo(ctx, b, cx, cy, r * (b.w > b.h * 1.6 ? 1.45 : 1.05));
  // Gloss: the upper part of a larger circle, so its edge is crisp like a lacquered surface.
  circle(ctx, cx - r * 0.3, cy - r * 1.25, r * 1.3); ctx.fillStyle = "rgba(255,255,255,0.13)"; ctx.fill();
  ctx.restore();
  ctx.save(); circle(ctx, cx, cy, r); ctx.clip(); glint(ctx, cx, cy, r, shine); ctx.restore();
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

/** A logo on a rounded tile of its own ground with a thin chrome rim. */
function tile(ctx: Ctx, b: Brand, cx: number, cy: number, s: number, shine: number) {
  const x = cx - s / 2, y = cy - s / 2, r = s * 0.22;
  ctx.save();
  ctx.shadowColor = "rgba(20,18,17,0.28)"; ctx.shadowBlur = s * 0.12; ctx.shadowOffsetY = s * 0.05;
  rounded(ctx, x, y, s, s, r); ctx.fillStyle = b.colors[0]; ctx.fill();
  ctx.restore();
  ctx.save();
  rounded(ctx, x, y, s, s, r); ctx.clip();
  logo(ctx, b, cx, cy, s * (b.w > b.h * 1.6 ? 0.8 : 0.58));
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s, y); ctx.lineTo(x + s, y + s * 0.18); ctx.lineTo(x, y + s * 0.42); ctx.closePath();
  ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fill();
  glint(ctx, cx, cy, s / 2, shine);
  ctx.restore();
  rounded(ctx, x, y, s, s, r); ctx.lineWidth = s * 0.025; ctx.strokeStyle = chrome(ctx, x, y, x + s, y + s); ctx.stroke();
}

/** The ×: two round strokes, in chrome on a chip or in ink on its own. */
function cross(ctx: Ctx, cx: number, cy: number, s: number, p: number, ink: string | null) {
  if (p <= 0) return;
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate((1 - p) * Math.PI * 0.75); ctx.scale(p, p);
  if (!ink) {
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.4)"; ctx.shadowBlur = s * 0.3; ctx.shadowOffsetY = s * 0.1;
    circle(ctx, 0, 0, s); ctx.fillStyle = chrome(ctx, -s, -s, s, s); ctx.fill(); ctx.restore();
  }
  const a = s * (ink ? 0.7 : 0.38);
  ctx.beginPath(); ctx.moveTo(-a, -a); ctx.lineTo(a, a); ctx.moveTo(a, -a); ctx.lineTo(-a, a);
  ctx.lineCap = "round"; ctx.lineWidth = s * (ink ? 0.24 : 0.16); ctx.strokeStyle = ink ?? "#16171A"; ctx.stroke();
  ctx.restore();
}

/** Sets `text` at `size` or smaller, so it fits in `max`. */
function words(ctx: Ctx, text: string, x: number, y: number, size: number, max: number, font: (px: number) => string, color: string, p: number) {
  if (!text || p <= 0) return;
  let px = size;
  ctx.font = font(px);
  while (px > 8 && ctx.measureText(text).width > max) { px *= 0.94; ctx.font = font(px); }
  ctx.save();
  ctx.globalAlpha = p; ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.fillText(text, x, y + (1 - p) * size * 0.6);
  ctx.restore();
}

/** The merged palette as a strip along the bottom edge, wiped in from the left. */
function band(ctx: Ctx, art: Art, W: number, H: number, p: number) {
  const pal = mergePalette(art.a.colors, art.b.colors), h = Math.max(10, Math.round(Math.min(W, H) * 0.018)), w = (W * p) / pal.length;
  pal.forEach((s, i) => { ctx.fillStyle = s.hex; ctx.fillRect(i * w, H - h, w + 1, h); });
  return h;
}

/** The collab at time t seconds (Infinity: the settled still), drawn on a W × H canvas. */
export function drawCollab(ctx: Ctx, W: number, H: number, art: Art, t = Infinity) {
  const u = Math.min(W, H), wide = W / H > 1.2, tall = H / W > 1.2, shine = glintAt(t);
  const pa = ease(t, 0.1, 0.9), pb = ease(t, 0.25, 0.9), px = ease(t, 0.7, 0.7), pt = ease(t, 1, 0.7), pl = ease(t, 1.2, 0.7), pband = ease(t, 1.4, 1);
  const title = lockupName(art), display = (s: number) => `800 ${s}px ${art.display}`, body = (s: number) => `500 ${s}px ${art.body}`;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  let foot = "#FFFFFF";

  if (art.style === "coins") {
    // A graphite showroom: both brands keep their own grounds inside the coins, so neither one colors the other.
    const g = ctx.createLinearGradient(0, 0, W * 0.3, H);
    g.addColorStop(0, "#1D1F24"); g.addColorStop(0.55, "#0E0F12"); g.addColorStop(1, "#16171B");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.moveTo(W * 0.62, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H * 0.35); ctx.closePath(); ctx.fillStyle = "rgba(255,255,255,0.035)"; ctx.fill();
    const r = tall ? H * 0.12 : wide ? H * 0.22 : W * 0.17, cy = tall ? H * 0.25 : H * 0.4;
    const [ax, ay, bx, by] = tall ? [W / 2, cy, W / 2, cy + r * 2.7] : [W / 2 - r * 1.45, cy, W / 2 + r * 1.45, cy];
    ctx.save(); ctx.globalAlpha = pa; coin(ctx, art.a, ax - (1 - pa) * W * 0.5, ay, r, shine); ctx.restore();
    ctx.save(); ctx.globalAlpha = pb; coin(ctx, art.b, bx + (1 - pb) * W * 0.5, by, r, shine); ctx.restore();
    cross(ctx, (ax + bx) / 2, (ay + by) / 2, r * 0.26, px, null);
    const ty = tall ? by + r * 1.9 : cy + r * 1.75;
    words(ctx, title, W / 2, ty, u * (tall ? 0.11 : 0.1), W * 0.86, display, "#FFFFFF", pt);
    words(ctx, art.line, W / 2, ty + u * 0.085, u * 0.045, W * 0.8, body, "rgba(255,255,255,0.72)", pl);
  } else if (art.style === "split") {
    // Each brand on its own ground, cut on a diagonal; the two accents run along the cut.
    const seam = tall ? [[0, H * 0.56], [W, H * 0.44]] : [[W * 0.56, 0], [W * 0.44, H]];
    const [s0, s1] = seam, slideA = (1 - pa) * (tall ? -H : -W) * 0.6, slideB = (1 - pb) * (tall ? H : W) * 0.6;
    const half = (who: "a" | "b", slide: number) => {
      ctx.save(); ctx.translate(tall ? 0 : slide, tall ? slide : 0);
      ctx.beginPath();
      if (tall) { const y = who === "a" ? 0 : H; ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.lineTo(W, s1[1]); ctx.lineTo(0, s0[1]); }
      else { const x = who === "a" ? 0 : W; ctx.moveTo(x, 0); ctx.lineTo(s0[0], 0); ctx.lineTo(s1[0], H); ctx.lineTo(x, H); }
      ctx.closePath(); ctx.fillStyle = art[who].colors[0]; ctx.fill();
      ctx.restore();
    };
    ctx.fillStyle = "#0B0B0F"; ctx.fillRect(0, 0, W, H);
    half("a", slideA); half("b", slideB);
    const dx = s1[0] - s0[0], dy = s1[1] - s0[1], len = Math.hypot(dx, dy), stripe = u * 0.014, n = [dy / len, -dx / len];
    [[art.a.colors[1], -1], [art.b.colors[1], 1]].forEach(([c, side]) => {
      const o = (side as number) * stripe * 0.5 * px;
      ctx.beginPath(); ctx.moveTo(s0[0] + n[0] * o, s0[1] + n[1] * o); ctx.lineTo(s1[0] + n[0] * o, s1[1] + n[1] * o);
      ctx.lineWidth = stripe * px; ctx.strokeStyle = c as string; ctx.stroke();
    });
    const box = tall ? H * 0.17 : wide ? H * 0.34 : W * 0.28;
    const [ax, ay, bx, by] = tall ? [W / 2, H * 0.24, W / 2, H * 0.68] : wide ? [W * 0.27, H * 0.4, W * 0.73, H * 0.4] : [W * 0.27, H * 0.36, W * 0.73, H * 0.44];
    ctx.save(); ctx.globalAlpha = pa; ctx.shadowColor = "rgba(0,0,0,0.3)"; ctx.shadowBlur = u * 0.03; ctx.shadowOffsetY = u * 0.01; logo(ctx, art.a, ax, ay, box); ctx.restore();
    ctx.save(); ctx.globalAlpha = pb; ctx.shadowColor = "rgba(0,0,0,0.3)"; ctx.shadowBlur = u * 0.03; ctx.shadowOffsetY = u * 0.01; logo(ctx, art.b, bx, by, box); ctx.restore();
    const f = tall ? 0.5 : ay / H;
    cross(ctx, s0[0] + dx * f, s0[1] + dy * f, u * 0.05, px, null);
    // The words sit on their own dark glass, so they read whatever the two grounds are.
    const pw = Math.min(W * 0.86, u * 1.3), ph = u * 0.2, py = H - ph - u * 0.07;
    ctx.save(); ctx.globalAlpha = pt;
    rounded(ctx, (W - pw) / 2, py + (1 - pt) * u * 0.04, pw, ph, ph * 0.3); ctx.fillStyle = "rgba(11,11,15,0.86)"; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.16)"; ctx.stroke();
    ctx.restore();
    words(ctx, title, W / 2, py + ph * 0.5, u * 0.07, pw * 0.88, display, "#FFFFFF", pt);
    words(ctx, art.line, W / 2, py + ph * 0.8, u * 0.034, pw * 0.88, body, "rgba(255,255,255,0.75)", pl);
    foot = inkOn([art.b.colors[0]]);
  } else {
    // Tiles: the classic co-brand lockup on paper.
    ctx.fillStyle = "#F4F3EF"; ctx.fillRect(0, 0, W, H);
    const s = wide ? H * 0.36 : W * 0.3, cy = tall ? H * 0.36 : H * 0.4, gap = s * 0.95;
    const [ax, ay, bx, by] = [W / 2 - gap, cy, W / 2 + gap, cy];
    const lift = (p: number) => (1 - p) * s * 0.35;
    ctx.save(); ctx.globalAlpha = pa; tile(ctx, art.a, ax, ay + lift(pa), s, shine); ctx.restore();
    ctx.save(); ctx.globalAlpha = pb; tile(ctx, art.b, bx, by + lift(pb), s, shine); ctx.restore();
    cross(ctx, W / 2, cy, s * 0.13, px, "#16171A");
    const ty = cy + s * 0.5 + u * (tall ? 0.22 : 0.15);
    words(ctx, title, W / 2, ty, u * (tall ? 0.11 : 0.09), W * 0.86, display, "#16171A", pt);
    words(ctx, art.line, W / 2, ty + u * 0.075, u * 0.042, W * 0.8, body, "#55524C", pl);
    foot = "#16171A";
  }

  const h = band(ctx, art, W, H, pband);
  ctx.globalAlpha = 0.55 * pband; ctx.fillStyle = foot; ctx.font = `500 ${Math.round(u * 0.022)}px ${art.body}`; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
  ctx.fillText("Made on lumeo.technology", W - u * 0.04, H - h - u * 0.025);
  ctx.restore();
}
