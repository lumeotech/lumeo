"use client";

import { boardAt, clicksOf, drumSize, runOf, showAt, showOf, type Board } from "@/lib/departures";
import { encode } from "../video";
import { openStage } from "./stage";

export type Print = { board: Board; colors: string[]; news: Uint8Array; logo: Uint8Array; face: string };
const W = 1920, H = 1080, START = 0.8, HOLD = 2.6, TAIL = 2.8, RATE = 48000, PASSES = 6;

/** The board as it stands, full HD. */
export async function picture(p: Print, up: Uint8Array): Promise<Blob> {
  const c = document.createElement("canvas"), s = openStage(c);
  try {
    s.show(p.board, p.colors, W, H, p.face);
    s.draw(boardAt(runOf(p.board, up, up, drumSize(p.colors.length)), 0), 0.35);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
  } finally { s.close(); }
}
/** The logo, the news, and the logo again, so its first frame is a picture and it loops. With the sound of its own leaves. */
export async function video(p: Print, onProgress: (k: number) => void) {
  const show = showOf(p.board, p.logo, [{ to: p.news, sweep: 0.4 }, { to: p.logo, sweep: 0.8 }], drumSize(p.colors.length), HOLD, START), seconds = show.end + TAIL;
  const audio = new AudioBuffer({ numberOfChannels: 2, length: Math.ceil(seconds * RATE), sampleRate: RATE });
  clicksOf(show, p.board.cols, seconds, RATE).forEach((d, i) => audio.copyToChannel(d, i));
  const from = document.createElement("canvas"), sum = document.createElement("canvas"), s = openStage(from), x = sum.getContext("2d", { alpha: false })!, state = new Float32Array(p.news.length * 4);
  sum.width = W; sum.height = H;
  try {
    s.show(p.board, p.colors, W, H, p.face);
    return await encode(sum, seconds, (t) => {
      for (let i = 0; i < PASSES; i++) { const at = t + (i / PASSES) * (0.55 / 30); s.draw(showAt(show, at, state), 0.1 + at * 0.09, [((i * 0.754878) % 1) - 0.5, ((i * 0.56984) % 1) - 0.5]); x.globalAlpha = 1 / (i + 1); x.drawImage(from, 0, 0); }
    }, onProgress, audio, 30, 16_000_000);
  } finally { s.close(); }
}
