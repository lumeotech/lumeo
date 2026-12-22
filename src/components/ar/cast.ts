"use client";

import { clampTurn, type Finish } from "@/lib/ar";
import { surfaceSrc } from "@/lib/background";
import { openCast } from "@/lib/cast";
import { shaderScene } from "@/lib/shader-scene";

/** Steps from one side to the other. A step is about two degrees; the two nearest are blended. */
export const TURNS = 20;

/** The logo cast in the house finish (the Logo intro's: chrome, liquid or holo in the kit's colors), on a see-through ground, once for every step of its turn. */
export type Cast = { frames: ImageBitmap[]; side: number; close: () => void };

/**
 * Casting is a ray-marched picture, too slow to redraw every frame on a phone, so it is drawn once per turn step and the
 * camera view only blends two pictures. `side`: pixels of each square frame, with the logo in its middle half.
 */
export async function castLogo(logo: string, look: Finish, palette: string[], scene: string | null, side: number, progress?: (done: number) => void): Promise<Cast> {
  const cast = await openCast(logo, { src: surfaceSrc(look), look, back: shaderScene(palette, 0, scene).src }, palette, side, 1, true);
  const frames: ImageBitmap[] = [];
  try {
    for (let i = 0; i <= TURNS; i++) {
      cast.draw(-1 + (2 * i) / TURNS);
      frames.push(await createImageBitmap(cast.canvas));
      progress?.((i + 1) / (TURNS + 1));
    }
  } catch (e) {
    for (const f of frames) f.close();
    throw e;
  } finally {
    cast.close();
  }
  return { frames, side, close: () => { for (const f of frames) f.close(); } };
}

/** The logo turned `turn` (-1 to 1), centred at (cx, cy); `logo`: the length of its longer side in pixels. */
export function drawCast(ctx: CanvasRenderingContext2D, { frames }: Cast, turn: number, cx: number, cy: number, logo: number) {
  const f = ((clampTurn(turn) + 1) / 2) * TURNS, i = Math.min(TURNS - 1, Math.floor(f)), k = f - i, box = logo * 2;
  ctx.drawImage(frames[i], cx - box / 2, cy - box / 2, box, box);
  if (k < 0.02) return;
  ctx.globalAlpha = k;
  ctx.drawImage(frames[i + 1], cx - box / 2, cy - box / 2, box, box);
  ctx.globalAlpha = 1;
}
