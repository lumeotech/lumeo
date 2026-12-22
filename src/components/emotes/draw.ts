"use client";

import { contrast, hexToRgb, luminance, rgbToHex, type RGB } from "@/lib/color";
import { WORD_BAND, crowdLift, emoteOf, emotePose, outlineAt, wordAt, wordSize, type EmoteId } from "@/lib/emotes";
import { holoColors } from "@/lib/holo";
import type { FontKey } from "@/lib/kit";
import { logoInk } from "@/lib/palette-extract";
import { FONT_VAR } from "../render";
import { logoPixels, openLogo } from "../play/piece";

/** Emotes are drawn on canvases in this browser, at the size of each file, so a 28 px one is set for 28 px. */
export type EmoteKit = { name: string; logo: string; colors: string[]; display: FontKey };
export type EmoteArt = {
  name: string; aspect: number; font: string;
  /** The logo with its empty margins cut, its outline-colored silhouette, and its glossy back for the spin. */
  logo: HTMLCanvasElement; halo: HTMLCanvasElement; rim: HTMLCanvasElement; back: HTMLCanvasElement;
  /** A logo mostly in dark ink: it gets a light rim inside its outline at every size, or it is lost on a dark chat. */
  dark: boolean;
  ink: { outline: string; light: string; accent: string; deep: string; hand: string };
};

const mix = (a: string, b: string, k: number) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex(x.map((v, i) => Math.round(v + (y[i] - v) * k)) as RGB); };
const sheet = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; };

/** A hard-banded vertical gradient: a bright upper half, a sharp edge, the color below. Reads as polished, not soft. */
function chrome(ctx: CanvasRenderingContext2D, y0: number, y1: number, base: string, art: EmoteArt) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, mix(base, art.ink.light, 0.75)); g.addColorStop(0.44, mix(base, art.ink.light, 0.35));
  g.addColorStop(0.46, base); g.addColorStop(1, mix(base, art.ink.outline, 0.35));
  return g;
}

export async function openEmoteArt(kit: EmoteKit): Promise<EmoteArt> {
  const css = getComputedStyle(document.documentElement), font = css.getPropertyValue(FONT_VAR[kit.display]).trim() || "sans-serif";
  await document.fonts.load(`900 100px ${font}`).catch(() => {});
  const px = logoPixels(await openLogo(kit.logo), 512), [logo, lctx] = sheet(px.w, px.h);
  lctx.putImageData(new ImageData(px.rgba, px.w, px.h), 0, 0);

  const byLight = [...kit.colors].sort((a, b) => luminance(hexToRgb(a)) - luminance(hexToRgb(b)));
  const outline = luminance(hexToRgb(byLight[0])) < 0.05 ? byLight[0] : "#0B0B10";
  const light = luminance(hexToRgb(byLight.at(-1)!)) > 0.7 ? byLight.at(-1)! : "#FFFFFF";
  let { accent } = holoColors(kit.colors);
  if (contrast(accent, outline) < 3) accent = kit.colors.find((c) => contrast(c, outline) >= 3) ?? light;
  const inks = logoInk(px.rgba, px.w, px.h), hand = inks.find((i) => contrast(i.hex, outline) >= 2)?.hex ?? accent;
  const dark = inks.filter((i) => contrast(i.hex, outline) < 2).reduce((s, i) => s + i.share, 0) >= 0.3;
  const ink = { outline, light, accent, deep: mix(accent, outline, 0.45), hand };

  const silhouette = (fill: (ctx: CanvasRenderingContext2D) => string | CanvasGradient) => {
    const [c, ctx] = sheet(px.w, px.h);
    ctx.drawImage(logo, 0, 0); ctx.globalCompositeOperation = "source-in"; ctx.fillStyle = fill(ctx); ctx.fillRect(0, 0, px.w, px.h);
    return c;
  };
  const art: EmoteArt = { name: kit.name, aspect: px.w / px.h, font, logo, halo: logo, rim: logo, back: logo, ink, dark };
  art.halo = silhouette(() => outline);
  art.rim = silhouette(() => light);
  art.back = silhouette((ctx) => chrome(ctx, 0, px.h, accent, art));
  return art;
}

const DIRS = Array.from({ length: 12 }, (_, i) => [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)]);

/** The logo, its longer side `size`, centered on (cx, cy), with an outline `o` pixels wide. `pivot`: where it turns and squashes, as a share of its height below its middle. */
function logo(ctx: CanvasRenderingContext2D, art: EmoteArt, cx: number, cy: number, size: number, o: number, p: { rot?: number; sx?: number; sy?: number; pivot?: number } = {}) {
  const w = size * Math.min(1, art.aspect), h = size * Math.min(1, 1 / art.aspect), sx = p.sx ?? 1, sy = p.sy ?? 1, py = (p.pivot ?? 0) * h;
  ctx.save();
  ctx.translate(cx, cy + py); ctx.rotate(p.rot ?? 0); ctx.scale(Math.sign(sx || 1) * Math.max(0.04, Math.abs(sx)), sy); ctx.translate(0, -py);
  const ox = o / Math.max(0.04, Math.abs(sx)), oy = o / sy;
  // A light rim inside the dark outline, a sticker edge: always for a dark logo, at half strength for any logo when
  // small, so dim colors still show on a dark chat.
  const rim = art.dark ? 1 : o * 2 < 3 ? 0.5 : 0, k = rim ? 2 : 1;
  for (const [dx, dy] of DIRS) ctx.drawImage(art.halo, -w / 2 + dx * ox * k, -h / 2 + dy * oy * k, w, h);
  if (rim) { ctx.globalAlpha = rim; for (const [dx, dy] of DIRS) ctx.drawImage(art.rim, -w / 2 + dx * ox, -h / 2 + dy * oy, w, h); ctx.globalAlpha = 1; }
  ctx.drawImage(sx < 0 ? art.back : art.logo, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/** Strokes the outline under a shape, then fills it. */
function outlined(ctx: CanvasRenderingContext2D, art: EmoteArt, path: () => void, fill: string | CanvasGradient, o: number) {
  ctx.beginPath(); path();
  ctx.lineJoin = "round"; ctx.lineWidth = 2 * o; ctx.strokeStyle = art.ink.outline; ctx.stroke();
  ctx.fillStyle = fill; ctx.fill();
}

function heartPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.moveTo(cx, cy + 0.38 * s);
  ctx.bezierCurveTo(cx - 0.62 * s, cy - 0.02 * s, cx - 0.36 * s, cy - 0.56 * s, cx, cy - 0.24 * s);
  ctx.bezierCurveTo(cx + 0.36 * s, cy - 0.56 * s, cx + 0.62 * s, cy - 0.02 * s, cx, cy + 0.38 * s);
  ctx.closePath();
}

/** A round chrome badge with a mark in it: a check, an arrow or a heart. */
function badge(ctx: CanvasRenderingContext2D, art: EmoteArt, cx: number, cy: number, r: number, o: number, mark: "check" | "arrow" | "heart") {
  outlined(ctx, art, () => ctx.arc(cx, cy, r, 0, 2 * Math.PI), chrome(ctx, cy - r, cy + r, art.ink.accent, art), o);
  if (mark === "heart") { ctx.beginPath(); heartPath(ctx, cx, cy + 0.06 * r, 1.25 * r); ctx.fillStyle = art.ink.light; ctx.fill(); return; }
  ctx.beginPath();
  if (mark === "check") { ctx.moveTo(cx - 0.45 * r, cy + 0.02 * r); ctx.lineTo(cx - 0.12 * r, cy + 0.36 * r); ctx.lineTo(cx + 0.5 * r, cy - 0.34 * r); }
  else { ctx.moveTo(cx - 0.38 * r, cy + 0.38 * r); ctx.lineTo(cx + 0.38 * r, cy - 0.38 * r); ctx.moveTo(cx - 0.12 * r, cy - 0.4 * r); ctx.lineTo(cx + 0.4 * r, cy - 0.4 * r); ctx.lineTo(cx + 0.4 * r, cy + 0.12 * r); }
  ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = Math.max(1.4, 0.3 * r); ctx.strokeStyle = art.ink.light; ctx.stroke();
}

/** Short strokes in the accent, outlined: [x0, y0, x1, y1] each. */
function strokes(ctx: CanvasRenderingContext2D, art: EmoteArt, segs: number[][], o: number, S: number) {
  const line = () => { ctx.beginPath(); for (const [x0, y0, x1, y1] of segs) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); } };
  ctx.lineCap = "round";
  line(); ctx.lineWidth = Math.max(1.5, S * 0.05) + 2 * o; ctx.strokeStyle = art.ink.outline; ctx.stroke();
  line(); ctx.lineWidth = Math.max(1.5, S * 0.05); ctx.strokeStyle = art.ink.accent; ctx.stroke();
}

function word(ctx: CanvasRenderingContext2D, art: EmoteArt, text: string, S: number, o: number) {
  const fs = wordSize(text, S), lines = text.includes(" ") ? text.split(" ") : [text], top = S * (1 - WORD_BAND), lh = fs * 1.02;
  ctx.font = `900 ${fs}px ${art.font}`;
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  lines.forEach((l, i) => {
    const mid = top + (S * WORD_BAND - lines.length * lh) / 2 + lh * (i + 0.5), base = mid + fs * 0.36;
    ctx.lineWidth = 2 * o + (S >= 56 ? fs * 0.08 : 0); ctx.strokeStyle = art.ink.outline; ctx.strokeText(l, S / 2, base, S * 0.96);
    // Under 56 px the chrome band is a pixel or two and only darkens the letters: one bright flat color reads better.
    ctx.fillStyle = S >= 56 ? chrome(ctx, base - fs * 0.72, base, art.ink.accent, art) : mix(art.ink.accent, art.ink.light, 0.3); ctx.fillText(l, S / 2, base, S * 0.96);
  });
}

/** One emote at a moment of its loop on a see-through square of S pixels. */
export function drawEmote(ctx: CanvasRenderingContext2D, art: EmoteArt, id: EmoteId, t: number, S: number) {
  const e = emoteOf(id), p = emotePose(id, t), text = wordAt(e, S), o = outlineAt(S);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  // With a word the logo sits above it; without one it fills the square, leaving room for the outline and the props.
  const room = text ? S * (1 - WORD_BAND) : S, cx = S / 2 + p.x * S, cy = (text ? room * 0.52 : S / 2) + p.y * S, size = (text ? room * 0.9 : S * 0.8) * p.scale;

  switch (id) {
    case "gm":
{
      // A sun coming up: the rays grow as the logo rises. Set a little lower, so the longest ray stays in the square.
      const y = cy + (text ? room * 0.08 : S * 0.06), r0 = size * 0.4, r1 = size * (0.46 + 0.08 * p.k);
      strokes(ctx, art, [-150, -120, -90, -60, -30].map((d) => { const a = (d * Math.PI) / 180; return [cx + Math.cos(a) * r0, y + Math.sin(a) * r0, cx + Math.cos(a) * r1, y + Math.sin(a) * r1]; }), o, S);
      logo(ctx, art, cx, y, size * 0.68, o);
      break;
    }
    case "gn":
      logo(ctx, art, cx, cy, size * 0.9, o, { rot: p.rot, pivot: 0.5 });
      if (S >= 56) {
        ctx.font = `900 ${S * 0.14}px ${art.font}`; ctx.textAlign = "center"; ctx.lineJoin = "round";
        [0, 0.5].forEach((d, i) => {
          const k = (p.k + d) % 1, x = cx + size * (0.36 + 0.12 * i + 0.1 * k), y = cy - size * (0.18 + 0.4 * k);
          ctx.globalAlpha = Math.sin(Math.PI * k);
          ctx.lineWidth = 2 * o; ctx.strokeStyle = art.ink.outline; ctx.strokeText("z", x, y); ctx.fillStyle = art.ink.light; ctx.fillText("z", x, y);
        });
        ctx.globalAlpha = 1;
      }
      break;
    case "lfg":
      // Speed lines behind it, parallel, as long as the punch is strong.
      if (p.k > 0.05) strokes(ctx, art, [-0.22, 0, 0.22].map((d) => [cx - size * (0.56 + 0.3 * p.k), cy + d * size, cx - size * 0.56, cy + d * size]), o, S);
      logo(ctx, art, cx, cy, size * 0.9, o);
      break;
    case "ship":
      // A trail down to the left of where it is flying, three parallel lines.
      if (p.k > 0) strokes(ctx, art, [-0.2, 0, 0.2].map((d) => { const x = cx - size * (0.42 - d * 0.7), y = cy + size * (0.42 + d * 0.7), l = size * 0.45 * p.k; return [x - l * 0.7, y + l * 0.7, x, y]; }), o, S);
      logo(ctx, art, cx, cy, size * 0.86, o, { rot: p.rot });
      if (!text && p.x === 0) badge(ctx, art, S * 0.8, S * 0.2, S * 0.17, o, "arrow");
      break;
    case "wagmi": {
      // Without the word (28 px) the three stand bigger and overlap, or they turn into specks.
      const lift = crowdLift(p.k), side = size * (text ? 0.56 : 0.7), mid = text ? 0.72 : 0.92;
      logo(ctx, art, cx - side * (text ? 0.66 : 0.5), cy + size * 0.12 - lift[0] * S, side, o);
      logo(ctx, art, cx + side * (text ? 0.66 : 0.5), cy + size * 0.12 - lift[2] * S, side, o);
      logo(ctx, art, cx, cy - size * 0.02 - lift[1] * S, size * mid, o);
      break;
    }
    case "ty": {
      logo(ctx, art, cx - size * 0.06, cy + size * 0.04, size * 0.84, o, { rot: p.rot, pivot: 0.5 });
      const pop = 1 + 0.25 * Math.sin(Math.PI * p.k);
      badge(ctx, art, cx + size * 0.36, cy - size * 0.32, size * 0.17 * pop, o, "heart");
      break;
    }
    case "hi":
      logo(ctx, art, cx, cy, size * 0.9, o, { rot: p.rot, pivot: 0.5 });
      break;
    case "heart": {
      const s = S * 1.05 * p.scale;
      outlined(ctx, art, () => heartPath(ctx, S / 2, S * 0.53, s), chrome(ctx, S * 0.53 - 0.42 * s, S * 0.53 + 0.38 * s, art.ink.accent, art), o);
      logo(ctx, art, S / 2, S * 0.47, S * 0.36 * p.scale, o);
      break;
    }
    case "nod":
      logo(ctx, art, cx, cy - p.y * S, size, o, { sy: p.sy, pivot: 0.5 });
      break;
    case "spin":
      logo(ctx, art, cx, cy, size, o, { sx: p.sx });
      break;
    case "thumbs": {
      // The logo is the fist; a thumb in the logo's own color rises from its top, a cuff holds it on the left.
      const fx = S * 0.56, fy = S * 0.62, f = S * 0.6, w = f * Math.min(1, art.aspect), h = f * Math.min(1, 1 / art.aspect);
      const tw = Math.max(S * 0.16, w * 0.3), tx = fx - w / 2 + tw * 0.15, ty = S * 0.07, tb = fy - h * 0.2;
      outlined(ctx, art, () => ctx.roundRect(tx, ty, tw, tb - ty, tw / 2), chrome(ctx, ty, tb, art.ink.hand, art), o);
      const cw = S * 0.13, cxl = fx - w / 2 - cw * 0.7;
      outlined(ctx, art, () => ctx.roundRect(cxl, fy - h * 0.42, cw, h * 0.84, cw * 0.3), chrome(ctx, fy - h * 0.42, fy + h * 0.42, art.ink.accent, art), o);
      logo(ctx, art, fx, fy, f, o);
      break;
    }
    case "check":
      logo(ctx, art, S * 0.46, S * 0.46, S * 0.76, o);
      badge(ctx, art, S * 0.76, S * 0.76, S * 0.19, o, "check");
      break;
  }
  if (text) word(ctx, art, text, S, o);
  ctx.restore();
}

