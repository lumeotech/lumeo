"use client";

import { logoShape } from "@/lib/cast";
import { hexToRgb, rgbToHex } from "@/lib/color";
import type { Pixels } from "@/lib/game/link";
import { outlines, route, type Sound } from "@/lib/scope";
import { openLogo } from "../play/piece";

/**
 * The screen, drawn with the 2D canvas: a dark steel bezel, curved glass with an engraved graticule, and the beam. The
 * beam only ever sees samples of the sound: it goes from one to the next, fainter the faster it moves, and what it lit
 * fades like phosphor.
 */

const sheet = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d", { willReadFrequently: true })!] as const; };
const mix = (a: string, b: string, k: number) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * k) as [number, number, number]); };
const tint = (c: string, a: number) => `rgba(${hexToRgb(c).join()},${a})`;

/** The logo's outlines in drawing order, or null when it has no shape. */
export async function logoTrip(logo: string | Pixels) {
  const src = await openLogo(logo), n = 768, [c, ctx] = sheet(n, n), k = (n * 0.92) / Math.max(src.w, src.h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src.pic, (n - src.w * k) / 2, (n - src.h * k) / 2, src.w * k, src.h * k);
  const mask = logoShape(ctx.getImageData(0, 0, n, n).data, n);
  c.width = 0;
  if (!mask) return null;
  const { loops, dropped } = outlines(mask, n, n);
  return loops.length ? { ...route(loops), dropped } : null;
}
export type Trip = NonNullable<Awaited<ReturnType<typeof logoTrip>>>;

type Box = { x: number; y: number; w: number; h: number };
/** The bezel, the square the logo is drawn in, and the strip for the two channels: beside it on a wide screen, under it on a tall one. */
function layout(W: number, H: number) {
  const pad = Math.max(8, Math.min(W, H) * 0.022), glass: Box = { x: pad, y: pad, w: W - pad * 2, h: H - pad * 2 }, in_ = Math.min(W, H) * 0.055, wide = W > H * 1.3;
  const side = wide ? glass.h - in_ * 2 : Math.min(glass.w - in_ * 2, (glass.h - in_ * 2.6) * 0.8);
  // Whole divisions more on both sides, as many as the glass has room for.
  const d = side / 8, waveW = Math.min(side * 0.62, glass.w - side - in_ * 3), more = Math.max(0, Math.floor((wide ? glass.w - side - waveW - in_ * 3 : glass.w - side - in_ * 1.4) / 2 / d)), gridW = side + more * d * 2;
  const left = glass.x + (glass.w - gridW - (wide ? waveW + in_ : 0)) / 2, xy: Box = { x: left + more * d, y: glass.y + in_, w: side, h: side };
  const waves: Box = wide ? { x: left + gridW + in_, y: xy.y, w: waveW, h: side } : { x: left, y: xy.y + side + in_ * 0.6, w: gridW, h: Math.max(0, glass.h - in_ * 2.6 - side) };
  return { glass, xy, waves, more, pad };
}

function rounded(ctx: CanvasRenderingContext2D, b: Box, r: number) { ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, r); }

/** Everything that does not move: bezel, glass, graticule and names. */
function paintFace(ctx: CanvasRenderingContext2D, W: number, H: number, color: string, mono: string) {
  const { glass, xy, waves, more, pad } = layout(W, H), r = Math.min(W, H) * 0.06, hair = Math.max(1, Math.min(W, H) / 900);
  ctx.fillStyle = "#15171B"; ctx.fillRect(0, 0, W, H);
  // Brushed steel: fine level lines, then a bright and a dark bevel round the glass.
  for (let y = 0; y < H; y += 2) { ctx.fillStyle = `rgba(255,255,255,${0.012 + 0.012 * Math.abs(Math.sin(y * 12.9898) * 43758.5453 % 1)})`; ctx.fillRect(0, y, W, 1); }
  ctx.lineWidth = pad * 0.55; ctx.strokeStyle = "#050607"; rounded(ctx, glass, r); ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.rect(0, H * 0.5, W, H); ctx.clip(); ctx.lineWidth = hair * 1.5; const rim = ctx.createLinearGradient(0, H * 0.5, 0, H); rim.addColorStop(0, "rgba(255,255,255,0)"); rim.addColorStop(1, "rgba(255,255,255,0.34)"); ctx.strokeStyle = rim; rounded(ctx, { x: glass.x - pad * 0.3, y: glass.y - pad * 0.3, w: glass.w + pad * 0.6, h: glass.h + pad * 0.6 }, r + pad * 0.3); ctx.stroke(); ctx.restore();
  ctx.save();
  rounded(ctx, glass, r); ctx.clip();
  const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) * 0.56);
  g.addColorStop(0, mix(color, "#04070A", 0.88)); g.addColorStop(1, mix(color, "#020304", 0.97));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const line = (x0: number, y0: number, x1: number, y1: number, a: number) => { ctx.strokeStyle = tint(color, a); ctx.lineWidth = hair; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  const d = xy.w / 8;
  for (let i = -more; i <= 8 + more; i++) line(xy.x + i * d, xy.y, xy.x + i * d, xy.y + xy.h, i === 4 ? 0.42 : 0.17);
  for (let i = 0; i <= 8; i++) line(xy.x - more * d, xy.y + i * d, xy.x + xy.w + more * d, xy.y + i * d, i === 4 ? 0.42 : 0.17);
  const t = d * 0.07, mx = xy.x + xy.w / 2, my = xy.y + xy.h / 2;
  for (let i = -more * 5; i <= 40 + more * 5; i++) line(xy.x + (i * d) / 5, my - t, xy.x + (i * d) / 5, my + t, 0.42);
  for (let i = 0; i <= 40; i++) line(mx - t, xy.y + (i * d) / 5, mx + t, xy.y + (i * d) / 5, 0.42);
  if (waves.h > SHORT) {
    const size = nameSize(W, H);
    ctx.font = `600 ${size}px ${mono}`; ctx.textBaseline = "bottom";
    ["LEFT = X", "RIGHT = Y"].forEach((name, k) => {
      const b = lane(waves, k, W, H);
      line(b.x, b.y + b.h / 2, b.x + b.w, b.y + b.h / 2, 0.3); line(b.x, b.y, b.x + b.w, b.y, 0.17); line(b.x, b.y + b.h, b.x + b.w, b.y + b.h, 0.17);
      ctx.fillStyle = tint(mix(color, "#FFFFFF", 0.35), 0.85); ctx.fillText(name, b.x, b.y - size * 0.35);
    });
  }
  ctx.restore();
}

/** Under this many pixels high, the strip for the channels is left out. */
const SHORT = 56;
const nameSize = (W: number, H: number) => Math.max(10, Math.min(W, H) * 0.018);
/** Where one channel's curve goes, under its name: the two halves of the strip, one over the other. */
function lane(w: Box, k: number, W: number, H: number): Box { const top = nameSize(W, H) * 1.7, h = w.h / 2 - top; return { x: w.x, y: w.y + k * (h + top) + top, w: w.w, h }; }

/** The light on the front of the glass: two hard-edged reflections of a window and a thin bright rim. */
function paintGloss(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const { glass } = layout(W, H), r = Math.min(W, H) * 0.06;
  ctx.save();
  rounded(ctx, glass, r); ctx.clip();
  const band = (a: number, b: number, alpha: number) => {
    ctx.fillStyle = `rgba(255,255,255,${alpha})`; ctx.beginPath();
    ctx.moveTo(glass.x + glass.w * a, glass.y); ctx.lineTo(glass.x + glass.w * b, glass.y);
    ctx.quadraticCurveTo(glass.x + glass.w * (b - 0.2), glass.y + glass.h * 0.36, glass.x + glass.w * (b - 0.52), glass.y + glass.h);
    ctx.lineTo(glass.x + glass.w * (a - 0.52), glass.y + glass.h); ctx.quadraticCurveTo(glass.x + glass.w * (a - 0.2), glass.y + glass.h * 0.36, glass.x + glass.w * a, glass.y);
    ctx.fill();
  };
  band(0.5, 0.78, 0.035); band(0.82, 0.87, 0.045);
  ctx.lineWidth = Math.max(1.5, Math.min(W, H) * 0.003); ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.beginPath(); ctx.moveTo(glass.x + r, glass.y + ctx.lineWidth); ctx.lineTo(glass.x + glass.w - r, glass.y + ctx.lineWidth); ctx.stroke();
  ctx.restore();
}

export type Shot = {
  sound: Sound | null;
  /** The samples the beam passes in this frame, and whether what it drew before is still glowing (seconds since) or gone (null). */
  from: number; count: number; since: number | null;
  /** Samples to show for the two channels, from this one. */
  wave: number; waveCount: number;
  /** What a sample is multiplied by to fill the screen. */
  gain: number;
  color: string;
};

/** Seconds the phosphor takes to fade to a third. */
const FADE = 0.045;
const STEPS = 7;

export function createScreen() {
  const [face, fc] = sheet(1, 1), [glow, gc] = sheet(1, 1), [gloss, sc] = sheet(1, 1);
  let key = "";
  return {
    close() { face.width = glow.width = gloss.width = 0; },
    draw(ctx: CanvasRenderingContext2D, W: number, H: number, s: Shot) {
      const k = `${W}x${H}${s.color}`;
      if (k !== key) {
        key = k;
        for (const c of [face, glow, gloss]) { c.width = W; c.height = H; }
        paintFace(fc, W, H, s.color, `${getComputedStyle(document.documentElement).getPropertyValue("--font-jetbrains").trim() || "ui-monospace"}, monospace`);
        paintGloss(sc, W, H);
        s = { ...s, since: null };
      }
      const { xy, waves } = layout(W, H), unit = Math.min(W, H) / 900;
      gc.globalCompositeOperation = "destination-out";
      gc.fillStyle = `rgba(0,0,0,${s.since === null ? 1 : 1 - Math.exp(-s.since / FADE)})`;
      gc.fillRect(0, 0, W, H);
      if (s.sound && s.sound.left.length) {
        const { left, right } = s.sound, L = left.length, at = (i: number) => ((i % L) + L) % L, R = (xy.w / 2) * s.gain, cx = xy.x + xy.w / 2, cy = xy.y + xy.h / 2;
        gc.globalCompositeOperation = "lighter"; gc.lineCap = gc.lineJoin = "round";
        // Every stretch between two samples takes the same time, so its light is spread over its length.
        const n = s.count, xs = new Float32Array(n + 1), ys = new Float32Array(n + 1);
        let sum = 0;
        for (let i = 0; i <= n; i++) { xs[i] = cx + left[at(s.from + i)] * R; ys[i] = cy - right[at(s.from + i)] * R; if (i) sum += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]); }
        const mean = sum / Math.max(1, n), step = Uint8Array.from({ length: n }, (_, i) => { const d = Math.hypot(xs[i + 1] - xs[i], ys[i + 1] - ys[i]); return Math.min(STEPS - 1, Math.round(STEPS * Math.max(0, Math.log2(Math.max(1, d / Math.max(mean * 1.25, 1e-6)))) / 6)); });
        // What each frame adds, so that a still picture ends up as bright as a single full one.
        const share = s.since === null ? 1 : 1.15 * (1 - Math.exp(-s.since / FADE));
        for (let b = 0; b < STEPS; b++) {
          gc.beginPath();
          let any = false;
          for (let i = 0; i < n; i++) if (step[i] === b) { if (!i || step[i - 1] !== b) gc.moveTo(xs[i], ys[i]); gc.lineTo(xs[i + 1], ys[i + 1]); any = true; }
          if (!any) continue;
          const lit = share * 2 ** ((-b * 6) / STEPS);
          for (const [w, c, a] of [[15, s.color, 0.07], [8, s.color, 0.16], [4, s.color, 0.6], [1.9, mix(s.color, "#FFFFFF", 0.75), 0.95]] as const) { gc.lineWidth = Math.max(w === 1.9 ? 1 : 0, w * unit); gc.strokeStyle = tint(c, a * lit); gc.stroke(); }
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(face, 0, 0);
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(glow, 0, 0);
      if (s.sound && s.sound.left.length && waves.h > SHORT) {
        const L = s.sound.left.length;
        [s.sound.left, s.sound.right].forEach((ch, c) => {
          const b = lane(waves, c, W, H), m = Math.min(s.waveCount, 6000);
          ctx.beginPath();
          for (let i = 0; i < m; i++) { const y = b.y + b.h / 2 - ch[(((s.wave + i) % L) + L) % L] * s.gain * b.h * 0.42, x = b.x + (b.w * i) / (m - 1); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
          for (const [w, col, a] of [[5, s.color, 0.16], [1.7, mix(s.color, "#FFFFFF", 0.4), 0.9]] as const) { ctx.lineWidth = Math.max(1, w * unit); ctx.strokeStyle = tint(col, a); ctx.stroke(); }
        });
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(gloss, 0, 0);
    },
  };
}
export type Screen = ReturnType<typeof createScreen>;
