"use client";

import { beamAt, CLIP, fireAt, type Scan, type Wall } from "@/lib/laser";
import { encode } from "../video";
import { openStage } from "./stage";
import { frameFor } from "./views";

/** The picture and the clip, 1920 × 1080, on a stage of their own. */
const W = 1920, H = 1080, LOOK = { passes: 8, thick: 1.3, beams: 0.8 };
const open = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return { c, s: openStage(c) }; };

export async function picture(scan: Scan, wall: Wall): Promise<Blob> {
  const { c, s } = open();
  try { await s.prepare(wall); s.draw({ wall, scan, ...frameFor(wall, W / H), ...LOOK }); return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png")); } finally { s.close(true); }
}
/** The laser is fired, draws its first slow round and speeds up until the logo stands. */
export async function video(scan: Scan, wall: Wall, onProgress: (p: number) => void) {
  const { c, s } = open();
  try { await s.prepare(wall); return await encode(c, CLIP, (t) => { const { round, rate } = fireAt(t); s.draw({ wall, scan, time: t, ...frameFor(wall, W / H), ...LOOK, ...beamAt(scan, round, rate) }); }, onProgress, null, 30, 14_000_000); } finally { s.close(true); }
}
