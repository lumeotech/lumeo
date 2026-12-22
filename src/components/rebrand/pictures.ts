"use client";

import type { Kit } from "@/lib/kit";
import { colorPairs, findLogo, fitLogo, plainAround, recolor, type Pixels } from "@/lib/rebrand";

/** The longest side a post picture is worked at, so a phone keeps up; the logo is searched on a copy this small (a thin-line logo still has whole strokes there). */
const MAX_SIDE = 2048, SEARCH_SIDE = 800;

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => fail(new Error("not a picture"));
  img.src = src;
});

function canvasOf(src: CanvasImageSource, w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return { c, ctx };
}
const pixelsOf = (ctx: CanvasRenderingContext2D, w: number, h: number): Pixels => ({ data: ctx.getImageData(0, 0, w, h).data, w, h });

export type PictureResult = { name: string; before: string; after: Blob; afterUrl: string; notes: string[]; logo: "swapped" | "missing" | "kept" };

/**
 * An old post picture in the new kit: the old logo is searched for first (in its own colors), then every pixel in the
 * old kit's colors takes the new ones, then the old logo is covered with the ground round it and the new logo drawn in
 * its place. What could not be done is said in `notes`.
 */
export async function rebrandPicture(file: File, from: Kit, to: Kit): Promise<PictureResult> {
  const before = URL.createObjectURL(file);
  const img = await loadImage(before);
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k);
  const { c, ctx } = canvasOf(img, W, H);
  const notes: string[] = [];

  // The logo, searched on a small copy of the picture as it came.
  const s = Math.min(1, SEARCH_SIDE / Math.max(W, H));
  const small = canvasOf(c, W * s, H * s);
  const oldLogo = await loadImage(from.logo.src).catch(() => null);
  let found: ReturnType<typeof findLogo> = null;
  if (oldLogo) {
    // The logo drawn at each size the search tries, smoothed as it was when the post was made.
    const logoAt = (h: number) => { const w = Math.max(1, Math.round(h * from.logo.aspect)), l = canvasOf(oldLogo, w, h); return pixelsOf(l.ctx, w, h); };
    await new Promise((r) => setTimeout(r)); // let the page paint "working" first
    // shortcut: searched on the main thread (one to two seconds at 800 px); a worker if that is too slow on phones.
    found = findLogo(pixelsOf(small.ctx, small.c.width, small.c.height), logoAt, from.logo.aspect);
  }

  const all = ctx.getImageData(0, 0, W, H);
  const share = recolor(all.data, W, H, colorPairs(from, to));
  ctx.putImageData(all, 0, 0);
  if (share < 0.2) notes.push(`Only ${Math.round(share * 100)}% of it is in the old kit's colors; the rest (photos, other colors) is as it was.`);
  else if (share < 0.97) notes.push(`${Math.round(share * 100)}% recolored; photos and colors outside the old kit stay as they were.`);

  let logo: PictureResult["logo"] = "missing";
  if (!found) notes.push("No old logo found at its own shape and ratio. A turned, cropped or recolored logo is not looked for.");
  else {
    const box = { x: found.x / s, y: found.y / s, w: found.w / s, h: found.h / s };
    const ground = plainAround(pixelsOf(ctx, W, H), box, Math.max(3, box.h * 0.06));
    const newLogo = await loadImage(to.logo.src).catch(() => null);
    if (!ground) { logo = "kept"; notes.push("The old logo stands on a photo or a fade, so it was left: it cannot be lifted off cleanly."); }
    else if (!newLogo) { logo = "kept"; notes.push("The new kit's logo did not load, so the old one was left."); }
    else {
      const pad = Math.max(2, box.h * 0.04);
      ctx.fillStyle = `rgb(${ground.join(",")})`;
      ctx.fillRect(box.x - pad, box.y - pad, box.w + pad * 2, box.h + pad * 2);
      const r = fitLogo(box, { w: W, h: H }, to.logo.aspect);
      ctx.drawImage(newLogo, r.x, r.y, r.w, r.h);
      logo = "swapped";
      notes.push("Old logo found and swapped for the new one in its place.");
    }
  }
  notes.push("Words in the picture keep the old typeface: they are pixels here. Open the design in /design to set them again.");
  const after = await new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("export failed"))), "image/png"));
  return { name: file.name, before, after, afterUrl: URL.createObjectURL(after), notes, logo };
}
