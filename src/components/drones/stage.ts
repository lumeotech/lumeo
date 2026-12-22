"use client";

import { hexToRgb } from "@/lib/color";
import { inkOf, lightsOf, pairUp, sampleShape, SHOW, type Spot } from "@/lib/drones";
import type { Pixels } from "@/lib/game/link";

/**
 * The drone show drawn on a 2D canvas: a night sky over a city across the water, and every drone a crisp point of
 * light with its streak in the water. World units are meters: x across, y up from the water, z toward the camera.
 */

type V3 = { x: number; y: number; z: number };
type Drone = { home: V3; a: V3 | null; b: V3 | null; ca: string; cb: string; up: number; morph: number; down: number; seed: number };
export type Show = { drones: Drone[]; pad: { x: number; z0: number; z1: number } };

const CAM = { y: 18, z: 260 }, HORIZON = 0.72, LENS = 1.1, MIDDLE = 100;
const LOGO_M = 104, WORDS_M = 220, GAP = 2.3, REFLECT = 0.42;
// The show's clock, in seconds (SHOW is 25).
const T = { on: 1.2, up: 1.2, fly: 3.6, hold: 11.5, morph: 2.9, down: 19.5, land: 3.2, off: 24 };

/** Every drone's home on the launch pad, its spot in the logo and in the words, and when it moves. */
export function buildShow(logo: Pixels, words: Pixels | null, colors: string[], count: number): Show {
  const lights = lightsOf(colors), cols = Math.ceil(Math.sqrt(count * 3.2)), rows = Math.ceil(count / cols);
  const home = Array.from({ length: count }, (_, i): V3 => ({ x: ((i % cols) - (cols - 1) / 2) * GAP, y: 1.6, z: 34 + (Math.floor(i / cols) - (rows - 1) / 2) * GAP }));
  const place = (s: Spot, size: number): V3 => ({ x: s.x * size, y: MIDDLE + s.y * size, z: 0 });
  const A = sampleShape(logo, count), toA = pairUp(home.map((h) => ({ x: h.x, y: -h.z })), A);
  const at = home.map((h, i) => (toA[i] >= 0 ? place(A[toA[i]], LOGO_M) : h));
  // Wide words get the width, short ones stay under 100 m tall.
  const B = words ? sampleShape(words, count) : [], wordsM = words ? Math.min(WORDS_M, (100 * Math.max(words.w, words.h)) / words.h) : WORDS_M, toB = pairUp(at.map((p) => ({ x: p.x, y: p.y })), B);
  const drones = home.map((h, i): Drone => {
    const sa = toA[i] >= 0 ? A[toA[i]] : null, sb = toB[i] >= 0 ? B[toB[i]] : null;
    return {
      home: h, a: sa && place(sa, LOGO_M), b: sb && place(sb, wordsM), ca: sa ? inkOf(sa.rgb, lights) : "#FFFFFF", cb: sb ? inkOf(sb.rgb, lights) : "#FFFFFF",
      // Outline drones leave first, left to right, then the drones that fill it in.
      up: sa ? (sa.edge ? 0 : 1.4) + (sa.x + 0.5) * 1.2 : 0, morph: clamp01(at[i].x / WORDS_M + 0.5) * 0.8, down: (h.x / (cols * GAP) + 0.5) * 1.2, seed: (i * 2654435761) % 1000 / 1000,
    };
  });
  return { drones, pad: { x: (cols * GAP) / 2 + 3, z0: home[0].z - 3, z1: home[count - 1].z + 3 } };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const inOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const outC = (p: number) => 1 - (1 - p) ** 3, inC = (p: number) => p * p * p;
const mixHex = (a: string, b: string, k: number) => { const x = hexToRgb(a), y = hexToRgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(",")})`; };

/** One drone at time t: where it is, its color and how bright. */
function droneAt(d: Drone, t: number): { p: V3; color: string; glow: number } {
  const a = d.a ?? d.home, b = d.b ?? d.home, bob = (p: V3, k: number) => ({ ...p, y: p.y + Math.sin(t * 1.3 + d.seed * 40) * 0.35 * k });
  if (t < T.up + d.up + T.fly) {
    const on = clamp01((t - d.seed * T.on) / 0.2) * 0.4;
    if (!d.a) return { p: d.home, color: "#FFFFFF", glow: on * 0.6 };
    const k = clamp01((t - T.up - d.up) / T.fly), e = inOut(k);
    // Up first, then across: y leads.
    const p = { x: d.home.x + (a.x - d.home.x) * e, y: d.home.y + (a.y - d.home.y) * outC(k), z: d.home.z + (a.z - d.home.z) * e };
    return { p, color: mixHex("#FFFFFF", d.ca, clamp01((k - 0.8) / 0.2)), glow: k > 0 ? 0.55 + 0.45 * clamp01((k - 0.8) / 0.2) : on };
  }
  if (t < T.hold + d.morph) return { p: bob(a, 1), color: d.a ? d.ca : "#FFFFFF", glow: d.a ? 0.92 + 0.08 * Math.sin(t * 3 + d.seed * 30) : 0.22 };
  if (t < T.down + d.down) {
    const k = clamp01((t - T.hold - d.morph) / T.morph), e = inOut(k), lit = (d.a ? 1 : 0.22) + ((d.b ? 1 : 0.22) - (d.a ? 1 : 0.22)) * e;
    // A little out of the plane and back, so crossing drones pass at different depths.
    const p = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e + Math.sin(Math.PI * e) * (d.b && d.a ? 0 : 8), z: a.z + (b.z - a.z) * e + Math.sin(Math.PI * e) * (d.seed - 0.5) * 30 };
    return { p: bob(p, k >= 1 ? 1 : 0), color: mixHex(d.a ? d.ca : "#FFFFFF", d.b ? d.cb : "#FFFFFF", e), glow: k >= 1 && d.b ? 0.92 + 0.08 * Math.sin(t * 3 + d.seed * 30) : lit };
  }
  const k = clamp01((t - T.down - d.down) / T.land), off = 1 - clamp01((t - T.off - d.seed * 0.5) / 0.4);
  const p = { x: b.x + (d.home.x - b.x) * inOut(k), y: b.y + (d.home.y - b.y) * inC(k), z: b.z + (d.home.z - b.z) * inOut(k) };
  return { p, color: mixHex(d.b ? d.cb : "#FFFFFF", "#FFFFFF", clamp01(k * 2)), glow: (d.b ? 1 - 0.6 * k : 0.22) * off };
}

type View = { w: number; h: number; f: number; cy: number };
const viewOf = (w: number, h: number): View => ({ w, h, f: LENS * Math.min(h, (w * 9) / 16), cy: h * HORIZON });
/** A world point on the screen, for a camera turned `yaw` about the show's middle. */
function project(v: View, p: V3, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), x = p.x * c + p.z * s, z = -p.x * s + p.z * c, d = CAM.z - z;
  return { x: v.w / 2 + (v.f * x) / d, y: v.cy - (v.f * (p.y - CAM.y)) / d, d };
}

/** A small fast random from a string, so the same kit always gets the same city. */
function randomOf(seed: string) {
  let a = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761), 1779033703) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Sky, stars, the city across the water and the water itself: drawn once per size. */
export function backdrop(w: number, h: number, seed: string, colors: string[]): HTMLCanvasElement {
  const v = viewOf(w, h), out = document.createElement("canvas"), ctx = out.getContext("2d")!, rnd = randomOf(seed), u = h / 1080;
  out.width = w; out.height = h;
  const sky = ctx.createLinearGradient(0, 0, 0, v.cy);
  sky.addColorStop(0, "#03050A"); sky.addColorStop(0.75, "#070B16"); sky.addColorStop(1, "#111A2E");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, v.cy);
  for (let i = 0; i < 260 * (w / 1920); i++) { ctx.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`; const s = rnd() < 0.08 ? 2 : 1; ctx.fillRect(Math.round(rnd() * w), Math.round(rnd() * v.cy * 0.8), s * Math.max(1, u), s * Math.max(1, u)); }

  // The city: a flat silhouette with lit windows, lower in the middle where the show is.
  const city = document.createElement("canvas"), cc = city.getContext("2d")!, tint = lightsOf(colors)[0];
  city.width = w; city.height = Math.ceil(v.cy);
  for (let x = -10 * u; x < w;) {
    const bw = (22 + rnd() * 60) * u, side = Math.abs(x / w - 0.5) * 2, bh = (18 + rnd() * 60 + side * 110 + (rnd() < 0.12 ? side * 70 : 0)) * u, top = v.cy - bh;
    cc.fillStyle = rnd() < 0.5 ? "#060912" : "#080C17"; cc.fillRect(x, top, bw, bh + 1);
    if (rnd() < 0.25) { cc.fillRect(x + bw / 2 - u, top - 14 * u, 2 * u, 14 * u); cc.fillStyle = "#FF3B30"; cc.fillRect(x + bw / 2 - 1.5 * u, top - 16 * u, 3 * u, 3 * u); }
    const lit = rnd() < 0.3 ? tint : "#FFD9A0";
    for (let wy = top + 6 * u; wy < v.cy - 4 * u; wy += 7 * u) for (let wx = x + 4 * u; wx < x + bw - 5 * u; wx += 6 * u) if (rnd() < 0.09) { cc.fillStyle = lit; cc.globalAlpha = 0.35 + rnd() * 0.5; cc.fillRect(Math.round(wx), Math.round(wy), Math.max(1, 2 * u), Math.max(1, 3 * u)); }
    cc.globalAlpha = 1;
    x += bw + (rnd() < 0.2 ? rnd() * 30 * u : 0);
  }
  ctx.drawImage(city, 0, 0);

  // The water: dark and glassy, the city upside down in it, cut by fine ripples.
  const sea = ctx.createLinearGradient(0, v.cy, 0, h);
  sea.addColorStop(0, "#0A1120"); sea.addColorStop(0.35, "#04070E"); sea.addColorStop(1, "#020308");
  ctx.fillStyle = sea; ctx.fillRect(0, v.cy, w, h - v.cy);
  ctx.save(); ctx.globalAlpha = 0.32; ctx.translate(0, v.cy * 2); ctx.scale(1, -1); ctx.drawImage(city, 0, v.cy * 0.55, w, v.cy * 0.45, 0, v.cy * 0.55, w, v.cy * 0.45); ctx.restore();
  for (let y = v.cy + 1; y < h; y += Math.max(2, 3 * u) * (1 + (y - v.cy) / (h - v.cy))) { ctx.fillStyle = `rgba(2,3,8,${0.35 + rnd() * 0.3})`; ctx.fillRect(0, Math.round(y), w, Math.max(1, u)); }
  ctx.fillStyle = "rgba(160,190,255,0.10)"; ctx.fillRect(0, Math.round(v.cy), w, Math.max(1, u));
  return out;
}

/** The show at time t on a canvas of w x h (its pixels), over the backdrop drawn for that size. */
export function drawShow(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, show: Show, back: CanvasImageSource) {
  const v = viewOf(w, h), yaw = Math.sin((t / SHOW) * Math.PI * 2) * 0.05, u = h / 1080;
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  ctx.drawImage(back, 0, 0, w, h);
  // The launch pad, a dark barge on the water.
  const { x, z0, z1 } = show.pad, c = [{ x: -x, y: 1.2, z: z1 }, { x, y: 1.2, z: z1 }, { x, y: 1.2, z: z0 }, { x: -x, y: 1.2, z: z0 }].map((p) => project(v, p, yaw));
  ctx.fillStyle = "#0B1220"; ctx.beginPath(); c.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(150,180,255,0.18)"; ctx.lineWidth = Math.max(1, u); ctx.stroke();
  ctx.fillStyle = "#05080F"; ctx.fillRect(c[0].x, c[0].y, c[1].x - c[0].x, 5 * u);

  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < show.drones.length; i++) {
    const { p, color, glow } = droneAt(show.drones[i], t);
    if (glow < 0.02) continue;
    const q = project(v, p, yaw), r = Math.max(1.2, Math.min(4.6 * u, (v.f * 0.6) / q.d));
    ctx.globalAlpha = glow; ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = glow * 0.85; ctx.fillStyle = "#FFFFFF";
    ctx.beginPath(); ctx.arc(q.x, q.y, r * 0.45, 0, Math.PI * 2); ctx.fill();
    // Its light in the water: a short broken streak, the mirror point pulled up toward the horizon so the whole show
    // shows in the water below it, the way a long lens squeezes a reflection.
    if (p.y > 3) {
      const m = project(v, { ...p, y: -p.y }, yaw), len = (8 + p.y * 0.08) * u, wob = Math.sin(t * 2.2 + q.x * 0.04 + i) * 2 * u;
      m.y = v.cy + (m.y - v.cy) * REFLECT;
      if (m.y > v.cy + 2 && m.y < h) {
        ctx.globalAlpha = glow * 0.3; ctx.fillStyle = color;
        ctx.fillRect(m.x - r * 0.5 + wob, m.y - len * 0.5, r, len * 0.55);
        ctx.fillRect(m.x - r * 0.5 - wob, m.y + len * 0.15, r, len * 0.35);
      }
    }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}

/** The words as a picture to sample, in the kit's display face and its most colorful light. `font` is a CSS font family, loaded first. */
export async function wordPixels(text: string, font: string, colors: string[]): Promise<Pixels | null> {
  const words = text.trim();
  if (!words) return null;
  await document.fonts.load(`800 200px ${font}`, words).catch(() => null);
  const spread = (h: string) => { const c = hexToRgb(h); return Math.max(...c) - Math.min(...c); }, vivid = [...lightsOf(colors)].sort((a, b) => spread(b) - spread(a))[0];
  const c = document.createElement("canvas"), ctx = c.getContext("2d", { willReadFrequently: true })!, size = 200;
  ctx.font = `800 ${size}px ${font}`;
  const m = ctx.measureText(words), W = Math.ceil(m.width + size * 0.3), H = Math.ceil(size * 1.3);
  c.width = W; c.height = H;
  ctx.font = `800 ${size}px ${font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = vivid; ctx.fillText(words, W / 2, H / 2);
  // Sampled near the logo's size, so both shapes get the same drones per meter.
  const k = 320 / Math.max(W, H), out = document.createElement("canvas"), o = out.getContext("2d", { willReadFrequently: true })!;
  out.width = Math.max(1, Math.round(W * k)); out.height = Math.max(1, Math.round(H * k));
  o.imageSmoothingQuality = "high"; o.drawImage(c, 0, 0, out.width, out.height);
  return { w: out.width, h: out.height, rgba: o.getImageData(0, 0, out.width, out.height).data };
}
