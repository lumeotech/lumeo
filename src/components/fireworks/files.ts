"use client";

import { SHOW, STILL_AT, type Shell } from "@/lib/fireworks";
import { encode } from "../video";
import { lookFor } from "./show";
import { playSound } from "./sound";
import { openStage } from "./stage";

/** The show as files, 1920 × 1080, on a stage of their own. */
const W = 1920, H = 1080, FPS = 30;
const open = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return { c, s: openStage(c) }; };

export async function picture(shells: Shell[]): Promise<Blob> {
  const { c, s } = open();
  try { s.draw(shells, STILL_AT, lookFor(W / H, 0, true)); return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png")); } finally { s.close(); }
}
export async function video(shells: Shell[], onProgress: (p: number) => void) {
  const sound = new OfflineAudioContext(2, SHOW * 48000, 48000);
  playSound(sound, shells, 0, 0);
  const audio = await sound.startRendering(), { c, s } = open();
  try { return await encode(c, SHOW, (t) => { s.draw(shells, t, lookFor(W / H, t)); }, onProgress, audio, FPS, 16_000_000); } finally { s.close(); }
}
