"use client";

import { ASPECT, handAt, newPlay, type Card, type Look, type Play, type Point } from "@/lib/scratch";
import { encode } from "../video";
import { openSound } from "./sound";
import { camera, openStage } from "./stage";

/** The card as files, 1920 × 1080, on a stage of their own. */
type Sheets = { card: Card; look: Look; foil: HTMLCanvasElement; news: HTMLCanvasElement };
const W = 1920, H = 1080, FPS = 60, STILL = 0.7, HAND = 4.4, CAM = { ...camera(0.82), light: [0.12, 0.05] as Point };
const open = ({ card, look, foil, news }: Sheets) => { const c = document.createElement("canvas"); c.width = W; c.height = H; const s = openStage(c); s.show(card, look, foil, news); return { c, s }; };

export async function picture(sheets: Sheets): Promise<Blob> {
  const { c, s } = open(sheets), sum = document.createElement("canvas"), x = sum.getContext("2d")!, N = 9, play = newPlay(sheets.card.shape);
  sum.width = W; sum.height = H;
  try {
    // The mean of nine pictures, each a third of a pixel aside, so the fine lines come out smooth.
    for (let i = 0; i < N; i++) { s.draw(play, CAM, { shift: [(i % 3) / 3 - 1 / 3, Math.floor(i / 3) / 3 - 1 / 3] }); x.globalAlpha = 1 / (i + 1); x.drawImage(c, 0, 0); }
    return await new Promise((ok, no) => sum.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
  } finally { s.close(); }
}

/** One frame of the hand at work. Gives how fast it went, in card heights a second, or 0 when it is lifted or done. */
function work(play: Play, i: number, aspect: number): number {
  const at = (k: number) => handAt((k / FPS - STILL) / HAND, aspect), now = at(i), was = at(i - 1), t = i / FPS - STILL;
  let speed = 0;
  if (t > 0 && t < HAND && !play.done && now.down && was.down) {
    const go: Point = [(now.at[0] - was.at[0]) * FPS, (now.at[1] - was.at[1]) * FPS];
    play.rub(was.at, now.at, [now.at[0] * CAM.zoom, now.at[1] * CAM.zoom], CAM.zoom, [go[0] * CAM.zoom, go[1] * CAM.zoom]);
    speed = Math.hypot(...go);
  }
  play.step(1 / FPS);
  return speed;
}

export async function video(sheets: Sheets, onProgress: (p: number) => void) {
  const { shape } = sheets.card, a = ASPECT[shape], edge = { x: W / H / 2, y: 0.5 }, test = newPlay(shape, edge), speeds: number[] = [];
  // A first run without pictures finds when the foil lets go, for the length and the sound.
  while (!test.done && speeds.length < 600) speeds.push(work(test, speeds.length, a));
  const free = speeds.length / FPS, seconds = free + 1.15 + 0.9 + 1.9, sound = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000), voice = openSound(sound);
  speeds.forEach((v, i) => voice.move(v, i / FPS));
  voice.reveal(free);
  const audio = await sound.startRendering(), { c, s } = open(sheets), play = newPlay(shape, edge);
  let next = 0;
  try {
    return await encode(c, seconds, (t) => {
      for (const i = Math.round(t * FPS); next <= i; next++) work(play, next, a);
      s.draw(play, { ...CAM, zoom: CAM.zoom + t * 0.004, light: [CAM.light[0] + Math.sin(t * 0.9) * 0.22, CAM.light[1]] });
    }, onProgress, audio, FPS, 14_000_000);
  } finally { s.close(); }
}
