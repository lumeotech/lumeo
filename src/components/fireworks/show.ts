"use client";

import { sampleShape } from "@/lib/drones";
import { logoColors } from "@/lib/embroider";
import { newShow, SHOW, type Shell } from "@/lib/fireworks";
import type { Pixels } from "@/lib/game/link";
import type { FontKey } from "@/lib/kit";
import { wordPixels } from "../drones/stage";
import { logoImage } from "../logo-image";
import { logoPixels, openLogo } from "../play/piece";
import { FONT_VAR } from "../render";
import type { Look } from "./stage";

const LOGO = 1500, LINE = 1300;

/** The logo without the plate it may have come on, and the colors it is made of; null when it has no clear shape. */
export async function cutOut(logo: string | Pixels): Promise<{ cut: Pixels; colors: string[] } | null> {
  const img = await logoImage(logo).catch(() => null);
  return img && { cut: logoPixels(await openLogo({ w: img.w, h: img.h, rgba: new Uint8ClampedArray(img.rgba) }), 280), colors: logoColors(img, 4) };
}
/** `share`: the part of the stars to use; on a phone the logo is small enough to be full with fewer. */
export async function makeShow(logo: Pixels, colors: string[], lines: string[], display: FontKey, share = 1): Promise<Shell[]> {
  const font = getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[display]).trim() || "sans-serif", words = await Promise.all(lines.map((l) => wordPixels(l, font, colors)));
  return newShow({ spots: sampleShape(logo, Math.round(LOGO * share)), colors }, words.flatMap((w) => (w ? [{ spots: sampleShape(w, Math.round(LINE * share)), colors }] : [])));
}

/** The whole show in a picture of any shape: the shore stays in the lower part, and a tall picture steps back until the logo and the words fit. */
export function lookFor(aspect: number, t: number, still = false): Look {
  const zoom = Math.min(1, aspect / 1.32), drift = still ? 0 : Math.min(1, Math.max(0, t / SHOW));
  return { x: 0, y: (aspect < 1 ? 0.11 : 0.21) / zoom, zoom: zoom * (1 + drift * 0.03), far: 2.4, aspect };
}
