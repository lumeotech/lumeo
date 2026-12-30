"use client";

import { clothOf, FPS, LOOP, loopOf, settleOf, type Cloth, type FlagDesign } from "@/lib/flag";
import type { Art } from "@/lib/flag-print";
import { encode } from "../video";
import { drawFlag } from "./sheet";
import { openStage, viewFor, WALL } from "./stage";

/** The picture and the clip, 1920 × 1080, on a stage of their own. */
const W = 1920, H = 1080;
function open(design: FlagDesign, art: Art, wall: string, cloth: Cloth, force: number) {
  const canvas = document.createElement("canvas"), stage = openStage(canvas), { view, at } = viewFor(design, { w: W, h: H, free: { x: 0, y: 40, w: W, h: H - 80 } }, force);
  stage.size(W, H); stage.paint({ sky: wall, wall: { z: WALL, color: wall } }); stage.flags([{ cloth, sheet: drawFlag(design, art, 3000), at }]);
  return { canvas, stage, draw: () => stage.draw(view) };
}
export async function picture(design: FlagDesign, art: Art, wall: string, cloth: Cloth, force: number): Promise<Blob> {
  const { canvas, stage, draw } = open(design, art, wall, cloth, force);
  try { draw(); return await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png")); } finally { stage.close(); }
}
/** Lets the page answer. A timer would wait a second each time once the tab is hidden. */
const breathe = () => new Promise<void>((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });

/** The flag in a steady wind; the last frame leads into the first. */
export async function video(design: FlagDesign, art: Art, wall: string, force: number, cells: number, onProgress: (p: number) => void) {
  const cloth = clothOf(design.w, design.h, { cells }), loop = loopOf(cloth, { force });
  let beat = performance.now();
  if (force < 0.6) for (const _ of settleOf(cloth, force)) if (performance.now() - beat > 40) { await breathe(); beat = performance.now(); }
  let r = loop.next();
  while (!r.done) {
    if (performance.now() - beat > 40) { onProgress(r.value * 0.6); await breathe(); beat = performance.now(); }
    r = loop.next();
  }
  const frames = r.value, { canvas, stage, draw } = open(design, art, wall, cloth, force);
  try { return await encode(canvas, LOOP, (t) => { cloth.pos.set(frames[Math.round(t * FPS) % frames.length]); stage.update(); draw(); }, (p) => onProgress(0.6 + p * 0.4), null, FPS, 16_000_000); } finally { stage.close(); }
}
