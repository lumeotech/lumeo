import { CAPTION_WEIGHT, type CaptionLook } from "@/lib/design/caption-look";
import type { Word } from "@/lib/design/captions";
import { easeInOut } from "@/lib/design/timeline";
import { easeOut } from "@/lib/motion";
import type { FontKey } from "@/lib/kit";
import { drawnText, isRtl, withScriptFallback } from "@/lib/scripts";
import { loadScriptFonts } from "../script-fonts";

const fontOf = (x: CaptionLook, size: number, family: (f: FontKey) => string) => `${CAPTION_WEIGHT} ${size}px ${withScriptFallback(family(x.font), x.chunks.flatMap((c) => c.words).map((w) => w.text).join(" "))}`;

/** Loads the face the captions are set in, with the letters they use. */
export async function loadCaptionFont(x: CaptionLook, family: (f: FontKey) => string) {
  const text = x.chunks.flatMap((c) => c.words).map((w) => w.text).join(" ");
  await loadScriptFonts([text]);
  await document.fonts.load(fontOf(x, x.size, family), text).catch(() => null);
}

type Placed = { word: Word; x: number; y: number; w: number };

/** Draws the caption showing `t` seconds into its scene, in the frame's pixels. `still`: without the pop and the glide. */
export function drawCaption(ctx: CanvasRenderingContext2D, x: CaptionLook, t: number, family: (f: FontKey) => string, still = false) {
  const chunk = x.chunks.find((c) => t >= c.from && t < c.to);
  if (!chunk) return;
  const { ink, box } = x, rows = chunk.rows;
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0px";

  // The browser's own widths place the words; the plan's estimate runs wide, so this only shrinks in a rare case.
  let size = x.size;
  const widths = () => { ctx.font = fontOf(x, size, family); return rows.map((r) => r.map((w) => ctx.measureText(drawnText(w.text)).width)); };
  const gap = () => size * 0.27;
  const rowW = (r: Word[], ws: number[]) => r.reduce((s, w, i) => s + ws[i] + (i && !w.glue ? gap() : 0), 0);
  let ws = widths();
  const room = box.w - size * 0.5, widest = Math.max(...rows.map((r, i) => rowW(r, ws[i])));
  if (widest > room) { size *= room / widest; ws = widths(); }

  const lh = size * 1.16, cx = box.x + box.w / 2, top = box.y + (box.h - lh * rows.length) / 2, placed: Placed[] = [];
  rows.forEach((r, i) => {
    const w = rowW(r, ws[i]);
    let at = x.rtl ? cx + w / 2 : cx - w / 2;
    r.forEach((word, k) => {
      const step = k && !word.glue ? gap() : 0, ww = ws[i][k];
      const left = x.rtl ? at - step - ww : at + step;
      placed.push({ word, x: left, y: top + i * lh, w: ww });
      at = x.rtl ? left : left + ww;
    });
  });

  // Pop: the group springs in from a little smaller.
  if (x.style === "pop" && !still) {
    const p = easeOut((t - chunk.from) / 0.14), k = 0.82 + 0.18 * p, cy = box.y + box.h / 2;
    ctx.globalAlpha = Math.min(1, p * 1.6);
    ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy);
  }
  if (ink.panel) {
    const pad = size * 0.34, l = Math.min(...placed.map((p) => p.x)), r = Math.max(...placed.map((p) => p.x + p.w)), a = ctx.globalAlpha;
    ctx.fillStyle = ink.panel;
    ctx.globalAlpha = a * 0.92;
    ctx.beginPath(); ctx.roundRect(l - pad, top - pad * 0.7, r - l + 2 * pad, lh * rows.length + pad * 1.4, size * 0.22); ctx.fill();
    ctx.globalAlpha = a;
  }

  const base = (p: Placed) => p.y + lh / 2 + size * 0.35;
  const words = (color: string) => { ctx.fillStyle = color; for (const p of placed) { ctx.direction = isRtl(p.word.text) ? "rtl" : "ltr"; ctx.textAlign = "left"; ctx.fillText(drawnText(p.word.text), p.x, base(p)); } };
  /** The words again in the active color, inside the given boxes only. */
  const lit = (boxes: { x: number; y: number; w: number }[], whole: boolean) => {
    if (!boxes.length) return;
    const px = ink.pill || whole ? size * 0.13 : 0;
    ctx.save();
    ctx.beginPath();
    for (const b of boxes) if (ink.pill) ctx.roundRect(b.x - px, b.y + size * 0.03, b.w + 2 * px, lh - size * 0.06, size * 0.16); else ctx.rect(b.x - px, b.y - size * 0.2, b.w + 2 * px, lh + size * 0.4);
    if (ink.pill) { ctx.fillStyle = ink.pill; ctx.fill(); }
    ctx.clip();
    words(ink.active);
    ctx.restore();
  };
  words(ink.rest);

  let now = placed.findIndex((p, i) => t >= p.word.start && (i === placed.length - 1 || t < placed[i + 1].word.start));
  if (now < 0) now = 0;
  const p = placed[now];
  if (x.style === "karaoke") {
    // Every word said, and the share of this one that has been.
    const share = Math.max(0, Math.min(1, (t - p.word.start) / Math.max(0.05, p.word.end - p.word.start))), part = p.w * share;
    lit([...placed.slice(0, now).map((q) => ({ x: q.x, y: q.y, w: q.w })), ...(part > 0.5 ? [{ x: isRtl(p.word.text) ? p.x + p.w - part : p.x, y: p.y, w: part }] : [])], false);
  } else {
    // Line: the highlight glides from the word before on the same row.
    const q = placed[now - 1], g = x.style === "line" && !still && q && q.y === p.y ? easeInOut((t - p.word.start) / 0.12) : 1;
    lit([g < 1 ? { x: q.x + (p.x - q.x) * g, y: p.y, w: q.w + (p.w - q.w) * g } : p], true);
  }
  ctx.restore();
}
