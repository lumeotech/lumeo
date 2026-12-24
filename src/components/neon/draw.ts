"use client";

import { logoShape } from "@/lib/cast";
import { hexToRgb, rgbToHex } from "@/lib/color";
import type { FontKey } from "@/lib/kit";
import { arrange, boundsOf, bracketsOn, fitSign, loopLength, strokePaths, TUBE, tubePaths, type Loop, type Parts, type Tube, type Wall } from "@/lib/neon";
import { FONT_VAR } from "../render";

/**
 * The sign drawn with the 2D canvas. Three pictures are made once per size: the wall in a dark room with the unlit
 * tubes, clips, posts and cable on it (`base`), and for the logo and the words each their light: the lit glass and the
 * light it throws on the wall right behind it (`glow`). A frame is the base plus each glow, added at its brightness.
 */

export type NeonKit = { name: string; logo: string; colors: string[]; display: FontKey };
/** The traced parts, each in its own pixels; null when there is nothing to bend. */
export type Traced = { logo: Tube[] | null; words: Tube[] | null };
export type Plan = { tubes: { loop: Loop; closed: boolean; part: 0 | 1 }[]; w: number; h: number };
export type Layers = { base: HTMLCanvasElement; glow: [HTMLCanvasElement, HTMLCanvasElement] };

const sheet = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!] as const;
};

/** The logo's outline as tube paths, or null when it has no shape (an empty file, a photo with no edge to follow). */
export function traceLogo(pic: CanvasImageSource, w: number, h: number): Tube[] | null {
  const n = 384, [c, ctx] = sheet(n, n), k = (n * 0.8) / Math.max(w, h, 1);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(pic, (n - w * k) / 2, (n - h * k) / 2, w * k, h * k);
  const shape = logoShape(ctx.getImageData(0, 0, n, n).data, n);
  c.width = 0;
  if (!shape) return null;
  const paths = tubePaths(shape, n, n, 0.9, 30);
  return paths.length ? paths : null;
}

/** The words set in the kit's display face, bent as single strokes along the middle of each letter. */
export async function traceWords(text: string, font: FontKey): Promise<Tube[] | null> {
  if (!text.trim()) return null;
  const family = getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[font]).trim() || "sans-serif", size = 140;
  await document.fonts.load(`700 ${size}px ${family}`).catch(() => {});
  const [, m] = sheet(1, 1);
  m.font = `700 ${size}px ${family}`;
  const w = Math.ceil(m.measureText(text).width + size * 0.4), h = Math.ceil(size * 1.5), [c, ctx] = sheet(w, h);
  ctx.font = `700 ${size}px ${family}`;
  ctx.textBaseline = "middle";
  ctx.fillText(text, size * 0.2, h / 2);
  const px = ctx.getImageData(0, 0, w, h).data, mask = Uint8Array.from({ length: w * h }, (_, i) => (px[i * 4 + 3] > 127 ? 1 : 0));
  c.width = 0;
  const paths = strokePaths(mask, w, h, 0.8, 14);
  return paths.length ? paths : null;
}

/** The parts asked for, placed in the sign. A part that is missing gives way to the other. */
export function planSign(t: Traced, parts: Parts, wide: boolean): Plan | null {
  let logo = parts === "words" ? null : t.logo, words = parts === "logo" ? null : t.words;
  if (!logo && !words) { logo = t.logo; words = t.words; }
  if (!logo && !words) return null;
  const lb = logo && boundsOf(logo.map((t) => t.pts)), wb = words && boundsOf(words.map((t) => t.pts)), a = arrange(lb, wb, wide), tubes: Plan["tubes"] = [];
  const put = (from: Tube[], b: { x: number; y: number }, p: { k: number; dx: number; dy: number }, part: 0 | 1) => {
    for (const t of from) tubes.push({ part, closed: t.closed, loop: t.pts.map((q) => ({ x: (q.x - b.x) * p.k + p.dx, y: (q.y - b.y) * p.k + p.dy })) });
  };
  if (logo && lb && a.logo) put(logo, lb, a.logo, 0);
  if (words && wb && a.words) put(words, wb, a.words, 1);
  return { tubes, w: a.w, h: a.h };
}

const mix = (a: string, b: string, k: number) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * k) as [number, number, number]); };
/** A small steady number for a cell, so a wall comes out the same every time. */
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** The wall in full light, sized to the tube (`u` pixels wide): bricks, cast concrete, glazed tile or dark glass. */
export function paintWall(ctx: CanvasRenderingContext2D, wall: Wall, W: number, H: number, u: number) {
  if (wall === "brick") {
    const bh = u * 5.2, bw = bh * 3.2, gap = Math.max(1, u * 0.42), tones = ["#8E4A36", "#9A5440", "#83432F", "#A0573F", "#7C402E", "#94503B"];
    ctx.fillStyle = "#ABA197"; ctx.fillRect(0, 0, W, H);
    for (let r = 0; r * bh < H + bh; r++) for (let c = -1; c * bw < W + bw; c++) {
      const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh;
      ctx.fillStyle = tones[Math.floor(hash(r, c) * tones.length)];
      ctx.fillRect(x + gap / 2, y + gap / 2, bw - gap, bh - gap);
      ctx.fillStyle = "rgba(255,255,255,0.10)"; ctx.fillRect(x + gap / 2, y + gap / 2, bw - gap, Math.max(1, u * 0.22));
      ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(x + gap / 2, y + bh - gap / 2 - Math.max(1, u * 0.3), bw - gap, Math.max(1, u * 0.3));
    }
  } else if (wall === "concrete") {
    const pw = u * 62, ph = u * 31;
    for (let r = 0; r * ph < H; r++) for (let c = 0; c * pw < W; c++) {
      const x = c * pw, y = r * ph, tone = 150 + Math.round((hash(r, c) - 0.5) * 12);
      ctx.fillStyle = `rgb(${tone},${tone - 2},${tone - 5})`; ctx.fillRect(x, y, pw, ph);
      ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(x, y, pw, Math.max(1, u * 0.18)); ctx.fillRect(x, y, Math.max(1, u * 0.18), ph);
      ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.fillRect(x, y + Math.max(1, u * 0.18), pw, Math.max(1, u * 0.12));
      for (const [fx, fy] of [[0.2, 0.25], [0.8, 0.25], [0.2, 0.75], [0.8, 0.75]]) {
        ctx.beginPath(); ctx.arc(x + pw * fx, y + ph * fy, u * 0.8, 0, Math.PI * 2); ctx.fillStyle = "rgba(0,0,0,0.38)"; ctx.fill();
        ctx.beginPath(); ctx.arc(x + pw * fx, y + ph * fy, u * 0.8, Math.PI * 0.1, Math.PI * 0.9); ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = Math.max(1, u * 0.15); ctx.stroke();
      }
    }
  } else if (wall === "tile") {
    const s = u * 15, gap = Math.max(1, u * 0.5);
    ctx.fillStyle = "#B8B3AB"; ctx.fillRect(0, 0, W, H);
    for (let r = 0; r * s < H; r++) for (let c = 0; c * s < W; c++) {
      const x = c * s + gap / 2, y = r * s + gap / 2, t = s - gap;
      ctx.fillStyle = "#ECEAE5"; ctx.fillRect(x, y, t, t);
      // The glaze: one hard-edged band of sky across each tile.
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath(); ctx.moveTo(x + t * 0.12, y); ctx.lineTo(x + t * 0.34, y); ctx.lineTo(x, y + t * 0.34); ctx.lineTo(x, y + t * 0.12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.08)"; ctx.fillRect(x, y + t - Math.max(1, u * 0.25), t, Math.max(1, u * 0.25));
    }
  } else {
    const pw = u * 70;
    ctx.fillStyle = "#3A3F47"; ctx.fillRect(0, 0, W, H);
    for (let c = 0; c * pw < W; c++) {
      ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(c * pw, 0, Math.max(1, u * 0.3), H);
      ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(c * pw + Math.max(1, u * 0.3), 0, Math.max(1, u * 0.1), H);
    }
    // Two straight reflections across the glass: hard edges, no haze.
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    for (const [a, b] of [[0.18, 0.3], [0.36, 0.4]]) { ctx.beginPath(); ctx.moveTo(W * a, 0); ctx.lineTo(W * b, 0); ctx.lineTo(W * b - H * 0.7, H); ctx.lineTo(W * a - H * 0.7, H); ctx.closePath(); ctx.fill(); }
  }
}

/** How much of the room's own light the wall gets with the sign off. */
const AMBIENT: Record<Wall, number> = { brick: 0.24, concrete: 0.26, tile: 0.28, glass: 0.45 };

/** Every picture a frame W × H needs. `colors`: the logo's and the words' tube colors. `below`: pixels at the bottom kept clear of the sign (for buttons). */
export function paintNeon(plan: Plan, wall: Wall, colors: [string, string], W: number, H: number, below = 0): Layers {
  const f = fitSign(plan, W, H - below), u = Math.max(2, TUBE * f.k);
  const to = (l: Loop) => l.map((p) => ({ x: p.x * f.k + f.x, y: p.y * f.k + f.y }));
  const tubes = plan.tubes.map((t) => ({ part: t.part, closed: t.closed, loop: to(t.loop), color: colors[t.part] }));
  const open = new Set(tubes.filter((t) => !t.closed).map((t) => t.loop));
  const trace = (ctx: CanvasRenderingContext2D, l: Loop, dx = 0, dy = 0) => {
    ctx.beginPath();
    l.forEach((p, i) => (i ? ctx.lineTo(p.x + dx, p.y + dy) : ctx.moveTo(p.x + dx, p.y + dy)));
    if (l.length === 1) ctx.lineTo(l[0].x + dx + 0.01, l[0].y + dy); // a dot still gets its round end
    if (!open.has(l)) ctx.closePath();
  };
  const stroke = (ctx: CanvasRenderingContext2D, l: Loop, width: number, style: string, dx = 0, dy = 0) => { trace(ctx, l, dx, dy); ctx.lineWidth = width; ctx.strokeStyle = style; ctx.stroke(); };
  const shadowOff = (ctx: CanvasRenderingContext2D) => { ctx.shadowBlur = 0; ctx.shadowColor = "transparent"; };

  const [lit, l] = sheet(W, H);
  paintWall(l, wall, W, H, u);

  // The room: the wall in the dark, then the sign's own shadow from the room light, posts, cable and the tubes unlit.
  const [base, b] = sheet(W, H);
  b.lineJoin = b.lineCap = "round";
  b.drawImage(lit, 0, 0);
  b.fillStyle = `rgba(4,4,6,${1 - AMBIENT[wall]})`; b.fillRect(0, 0, W, H);

  const clips = tubes.flatMap((t) => (loopLength(t.loop, t.closed) < u * 34 ? bracketsOn(t.loop, Infinity, t.closed).slice(0, 1) : bracketsOn(t.loop, u * 30, t.closed)));
  const low = clips.reduce((a, c) => (c.y > a.y ? c : a), clips[0] ?? { x: W / 2, y: H / 2, angle: 0 });

  b.shadowColor = "rgba(0,0,0,0.7)"; b.shadowBlur = u * 0.8;
  for (const t of tubes) stroke(b, t.loop, u * 0.9, "rgba(0,0,0,0.45)", u * 0.7, u * 1.1);
  shadowOff(b);

  // The cable runs from the lowest clip out of the bottom of the frame, sagging a little to the side it is nearer.
  const side = low.x < W / 2 ? -1 : 1, cable = (dx: number, dy: number, width: number, style: string) => {
    b.beginPath(); b.moveTo(low.x + dx, low.y + dy);
    b.bezierCurveTo(low.x + dx, low.y + (H - low.y) * 0.55 + dy, low.x + side * W * 0.06 + dx, H - u * 6 + dy, low.x + side * W * 0.09 + dx, H + u * 4 + dy);
    b.lineWidth = width; b.strokeStyle = style; b.stroke();
  };
  cable(u * 0.7, u * 1.1, u * 0.6, "rgba(0,0,0,0.5)");
  cable(0, 0, u * 0.62, "#0D0E11");
  cable(-u * 0.14, 0, Math.max(1, u * 0.12), "rgba(255,255,255,0.28)");

  // Chrome posts that stand the tube off the wall: hard bands of light, a dark rim.
  for (const c of clips) {
    const r = u * 0.78;
    b.beginPath(); b.arc(c.x + u * 0.5, c.y + u * 0.8, r, 0, Math.PI * 2); b.fillStyle = "rgba(0,0,0,0.5)"; b.fill();
    const g = b.createLinearGradient(c.x - r, c.y - r, c.x + r, c.y + r);
    g.addColorStop(0, "#1E2126"); g.addColorStop(0.3, "#F3F5F8"); g.addColorStop(0.42, "#8C929B"); g.addColorStop(0.7, "#2A2D33"); g.addColorStop(0.86, "#C9CED6"); g.addColorStop(1, "#16181C");
    b.beginPath(); b.arc(c.x, c.y, r, 0, Math.PI * 2); b.fillStyle = g; b.fill();
  }
  // The boot where the cable meets the glass.
  b.save(); b.translate(low.x, low.y);
  const boot = b.createLinearGradient(-u * 0.7, 0, u * 0.7, 0);
  boot.addColorStop(0, "#050506"); boot.addColorStop(0.3, "#3A3D44"); boot.addColorStop(0.45, "#0B0C0E"); boot.addColorStop(1, "#050506");
  b.fillStyle = boot; b.beginPath(); b.roundRect(-u * 0.7, -u * 0.4, u * 1.4, u * 2.4, u * 0.35); b.fill();
  b.restore();

  // Unlit glass: tinted, a dark edge, a lighter middle and the window's reflection along the top left.
  for (const t of tubes) {
    stroke(b, t.loop, u * 1.04, "rgba(8,8,10,0.6)");
    stroke(b, t.loop, u * 0.82, mix(t.color, "#6E6E6E", 0.5) + "80");
    stroke(b, t.loop, u * 0.3, mix(t.color, "#FFFFFF", 0.4) + "40");
    stroke(b, t.loop, Math.max(1, u * 0.14), "rgba(255,255,255,0.7)", -u * 0.2, -u * 0.22);
  }
  // Clear clips over the tube at each post.
  for (const c of clips) {
    b.save(); b.translate(c.x, c.y); b.rotate(c.angle + Math.PI / 2);
    b.beginPath(); b.roundRect(-u * 0.24, -u * 0.86, u * 0.48, u * 1.72, u * 0.12);
    b.fillStyle = "rgba(225,232,240,0.2)"; b.fill();
    b.lineWidth = Math.max(1, u * 0.08); b.strokeStyle = "rgba(255,255,255,0.4)"; b.stroke();
    b.restore();
  }

  // Each part's light, on black, so it can be added: the wall lit right behind the tube, then the glass itself.
  const glow = ([0, 1] as const).map((part) => {
    const [c, g] = sheet(W, H), [spill, s] = sheet(W, H), own = tubes.filter((t) => t.part === part);
    s.fillStyle = "#000"; s.fillRect(0, 0, W, H);
    s.lineJoin = s.lineCap = "round";
    s.globalCompositeOperation = "lighter";
    for (const t of own) {
      s.shadowColor = t.color; s.shadowBlur = u * 2;
      stroke(s, t.loop, u * 1.3, t.color);
      s.shadowBlur = u * 0.8;
      stroke(s, t.loop, u * 2.8, t.color + "48");
    }
    shadowOff(s);
    // What the light falls on decides its look: red brick warms it, white tile throws it back.
    s.globalCompositeOperation = "multiply";
    s.drawImage(lit, 0, 0);
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    g.drawImage(spill, 0, 0);
    spill.width = 0;
    g.lineJoin = g.lineCap = "round";
    g.globalCompositeOperation = "lighter";
    if (wall === "glass") for (const t of own) stroke(g, t.loop, u * 0.8, t.color + "50", u * 0.9, u * 1.6); // the glass mirrors the tube
    for (const t of own) {
      g.shadowColor = t.color; g.shadowBlur = u * 0.9;
      stroke(g, t.loop, u * 0.95, t.color + "CC");
    }
    shadowOff(g);
    // The glass over its halo, not added to it, or every color burns to white.
    g.globalCompositeOperation = "source-over";
    for (const t of own) {
      stroke(g, t.loop, u * 0.82, t.color);
      stroke(g, t.loop, u * 0.36, mix(t.color, "#FFFFFF", 0.35));
      stroke(g, t.loop, u * 0.14, mix(t.color, "#FFFFFF", 0.75));
    }
    return c;
  }) as [HTMLCanvasElement, HTMLCanvasElement];
  lit.width = 0;
  return { base, glow };
}

/** One frame: the room, plus each part's light at its brightness (0 to 1). */
export function drawNeon(ctx: CanvasRenderingContext2D, { base, glow }: Layers, power: [number, number]) {
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  ctx.drawImage(base, 0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.globalCompositeOperation = "lighter";
  glow.forEach((g, i) => { if (power[i] > 0.001) { ctx.globalAlpha = Math.min(1, power[i]); ctx.drawImage(g, 0, 0, ctx.canvas.width, ctx.canvas.height); } });
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
}

/** Frees the pictures' memory now, not when the browser gets round to it (phones run out). */
export const closeLayers = (l: Layers | null) => { if (!l) return; l.base.width = 0; for (const g of l.glow) g.width = 0; };
