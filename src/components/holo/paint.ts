"use client";

import type { FontKey } from "@/lib/kit";
import { CARD, fitHeadline, holoColors, PLANS, type HoloLayout } from "@/lib/holo";
import { markPattern } from "@/lib/pattern";
import type { Cast } from "../ar/cast";
import { FONT_VAR } from "../render";
import type { HoloLayers } from "./stage";

export type HoloKit = { name: string; logo: string; colors: string[]; display: FontKey; body: FontKey; scene: string | null };
type Logo = { pic: CanvasImageSource; w: number; h: number };

const sheet = (w: number = CARD.w, h: number = CARD.h) => {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!] as const;
};

/** Draws `logo` contain-fit in a square cell, turned in quarter turns and mirrored: the pattern's only allowed moves. */
function tile(ctx: CanvasRenderingContext2D, { pic, w, h }: Logo, r: { x: number; y: number; w: number }, turn: number, flip: boolean) {
  const k = r.w / Math.max(w, h);
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.w / 2);
  ctx.rotate((turn * Math.PI) / 2);
  ctx.scale(flip ? -1 : 1, 1);
  ctx.drawImage(pic, (-w * k) / 2, (-h * k) / 2, w * k, h * k);
  ctx.restore();
}

/**
 * The card's pictures for a kit and layout: the logo pattern (and where its foil goes), the name and headline in the
 * kit's fonts, and the cast logo's turn steps in one grid. Without a cast (a logo with no outline) the flat logo stands in.
 */
export async function paintLayers(kit: HoloKit, logo: Logo, headline: string, layout: HoloLayout, cast: Cast | null): Promise<HoloLayers> {
  const plan = PLANS[layout], { text } = holoColors(kit.colors), css = getComputedStyle(document.documentElement);
  const family = (f: FontKey) => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
  const display = family(kit.display), body = family(kit.body);
  await Promise.all([document.fonts.load(`800 100px ${display}`), document.fonts.load(`600 40px ${body}`)]).catch(() => {});

  const [back, b] = sheet(), [mask, m] = sheet();
  for (const x of markPattern(kit.colors, CARD.w, CARD.h, 7, plan.pattern)) {
    if (x.type === "fill") { b.globalAlpha = x.opacity; b.fillStyle = x.color; b.fillRect(x.rect.x, x.rect.y, x.rect.w, x.rect.h); }
    else if (x.type === "logo" && x.mark) {
      b.globalAlpha = x.mark.opacity;
      tile(b, logo, x.rect, x.mark.turn, x.mark.flip);
      // The foil goes where the marks are, at full strength: they are printed in foil, faint ink underneath.
      tile(m, logo, x.rect, x.mark.turn, x.mark.flip);
    }
  }

  const [words, w] = sheet(), box = plan.words, title = headline || kit.name;
  w.fillStyle = text;
  w.textAlign = box.align;
  w.font = `600 34px ${body}`;
  if ("letterSpacing" in w) w.letterSpacing = "6px";
  if (title !== kit.name) w.fillText(kit.name.toUpperCase(), plan.name.x, plan.name.y);
  if ("letterSpacing" in w) w.letterSpacing = "0px";
  const fit = fitHeadline((t, size) => { w.font = `800 ${size}px ${display}`; return w.measureText(t).width; }, title, box);
  w.font = `800 ${fit.size}px ${display}`;
  const lead = fit.size * 0.95, tall = fit.lines.length * lead, top = layout === "word" ? box.y : box.y + (box.h - tall) / 2, x = box.align === "center" ? box.x + box.w / 2 : box.x;
  fit.lines.forEach((l, i) => w.fillText(l, x, top + i * lead + fit.size * 0.8));

  const frames = cast?.frames.length ?? 1, grid = Math.ceil(Math.sqrt(frames)), side = cast?.side ?? 512, [atlas, a] = sheet(grid * side, grid * side);
  if (cast) cast.frames.forEach((f, i) => a.drawImage(f, (i % grid) * side, Math.floor(i / grid) * side, side, side));
  else tile(a, logo, { x: side / 4, y: side / 4, w: side / 2 }, 0, false);
  return { back, mask, words, atlas, frames, grid, plan };
}
