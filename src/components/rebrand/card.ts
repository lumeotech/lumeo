"use client";

import type { Kit } from "@/lib/kit";
import { paintHex } from "@/lib/design/model";
import { FONT_VAR } from "../render";

const W = 1920, H = 1080;
const load = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

/** Draws `img` whole inside a rounded box (a square post sits in the middle of a wide tile), with a drop shadow under the box. */
function tile(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const k = Math.min(w / img.naturalWidth, h / img.naturalHeight), dw = img.naturalWidth * k, dh = img.naturalHeight * k;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 28; ctx.shadowOffsetY = 12;
  x += (w - dw) / 2; y += (h - dh) / 2;
  ctx.beginPath(); ctx.roundRect(x, y, dw, dh, 14); ctx.fillStyle = "#000"; ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.clip();
  ctx.drawImage(img, x, y, dw, dh);
  ctx.restore();
}

/**
 * The "old vs new" card, 1920x1080: the old kit's ground on the left and the new one's on the right, split by a slanted
 * chrome seam; each side carries its logo, name, colors and up to four of the set, the old next to the new.
 */
export async function oldVsNewCard(from: Kit, to: Kit, pairs: { before: string; after: string }[], count: { designs: number; posts: number }): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  const css = getComputedStyle(document.documentElement), face = (f: "display" | "text" | "mono") => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
  await Promise.all([document.fonts.load(`800 120px ${face("display")}`), document.fonts.load(`500 28px ${face("mono")}`), document.fonts.load(`600 34px ${face("text")}`)]).catch(() => null);

  // Grounds and the seam: top at x 1010, bottom at 910.
  const seam = (dx: number) => { ctx.beginPath(); ctx.moveTo(1010 + dx, 0); ctx.lineTo(910 + dx, H); };
  ctx.fillStyle = paintHex(to, "ground"); ctx.fillRect(0, 0, W, H);
  ctx.save(); seam(0); ctx.lineTo(0, H); ctx.lineTo(0, 0); ctx.closePath(); ctx.fillStyle = paintHex(from, "ground"); ctx.fill(); ctx.restore();
  // Chrome: hard-edged light and dark bands down the seam, as a polished bar reflects.
  const chrome = ctx.createLinearGradient(0, 0, 0, H);
  for (const [o, col] of [[0, "#DADCE0"], [0.22, "#FFFFFF"], [0.23, "#80868B"], [0.48, "#F1F3F4"], [0.5, "#5F6368"], [0.71, "#E8EAED"], [0.72, "#9AA0A6"], [1, "#FFFFFF"]] as const) chrome.addColorStop(o, col);
  ctx.beginPath(); ctx.moveTo(1004, 0); ctx.lineTo(1022, 0); ctx.lineTo(922, H); ctx.lineTo(904, H); ctx.closePath(); ctx.fillStyle = chrome; ctx.fill();

  // Heads: logo, name and "Before" / "After" on each side.
  const [oldLogo, newLogo] = await Promise.all([load(from.logo.src), load(to.logo.src)]);
  const head = (kit: Kit, logo: HTMLImageElement | null, x: number, word: string) => {
    let at = x;
    if (logo) { const h = 72, w = h * kit.logo.aspect; ctx.drawImage(logo, x, 64, Math.min(w, 260), Math.min(w, 260) / kit.logo.aspect); at += Math.min(w, 260) + 22; }
    ctx.fillStyle = paintHex(kit, "text"); ctx.font = `800 44px ${face(kit.type.display)}`; ctx.textBaseline = "middle";
    ctx.fillText(kit.name.slice(0, 22), at, 100);
    ctx.font = `500 24px ${face("mono")}`; ctx.fillStyle = paintHex(kit, "accent");
    ctx.fillText(word.toUpperCase(), x, 176);
  };
  head(from, oldLogo, 80, "Before");
  head(to, newLogo, 1080, "After");

  // Up to four of the set, before on the left and after on the right, in the same spots.
  const shown = (await Promise.all(pairs.slice(0, 4).map(async (p) => [await load(p.before), await load(p.after)] as const))).filter((p): p is readonly [HTMLImageElement, HTMLImageElement] => !!p[0] && !!p[1]);
  const tw = 372, th = 209, gap = 22;
  shown.forEach(([b, a], i) => {
    const col = i % 2, row = Math.floor(i / 2), y = 220 + row * (th + gap), shift = row * 10; // the rows follow the seam's slant
    tile(ctx, b, 80 + col * (tw + gap) - shift, y, tw, th);
    tile(ctx, a, 1080 + col * (tw + gap) - shift, y, tw, th);
  });

  // Foot: each kit's colors, the big words, and the link in a dark pill across the seam.
  const swatches = (kit: Kit, x: number) => kit.colors.forEach((col, i) => { ctx.beginPath(); ctx.roundRect(x + i * 62, 920, 48, 48, 10); ctx.fillStyle = col.value; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = `${paintHex(kit, "text")}55`; ctx.stroke(); });
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 132px ${face(from.type.display)}`; ctx.fillStyle = paintHex(from, "text"); ctx.fillText("Old kit.", 72, 860);
  ctx.font = `800 132px ${face(to.type.display)}`; ctx.fillStyle = paintHex(to, "text"); ctx.fillText("New kit.", 1060, 860);
  swatches(from, 80); swatches(to, 1080);
  ctx.font = `600 30px ${face("text")}`; ctx.fillStyle = paintHex(to, "text");
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`;
  ctx.fillText(`${[count.designs && n(count.designs, "design"), count.posts && n(count.posts, "post")].filter(Boolean).join(", ")}, one go.`, 1080 + to.colors.length * 62 + 16, 955);
  const label = "Rebranded on lumeo.technology";
  ctx.font = `500 26px ${face("mono")}`;
  const lw = ctx.measureText(label).width + 56;
  ctx.beginPath(); ctx.roundRect((W - lw) / 2, H - 92, lw, 56, 28); ctx.fillStyle = "#0E0E10"; ctx.fill();
  ctx.fillStyle = "#F4F1EA"; ctx.textBaseline = "middle"; ctx.fillText(label, (W - lw) / 2 + 28, H - 64);

  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("card export failed"))), "image/png"));
}
