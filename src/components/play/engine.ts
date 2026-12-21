"use client";

import { bestStretch, newRun, replay, step, TICK, wouldTap, type Hit, type Run } from "@/lib/game/rules";
import { encode, type VideoResult } from "../video";
import { drawCard, drawHud, type Words } from "./hud";
import { play, type Cue } from "./sound";
import { createStage, type StageKit } from "./stage";

/** Runs the game on two canvases: the 3D world and the words over it. While nobody plays, it plays itself. */

export type Result = { score: number; passed: number; perfect: number; taps: number[] };
export type Engine = {
  start: () => void;
  /** Sends the logo forward, or does nothing when no run is on. */
  tap: () => void;
  words: (w: Words) => void;
  sound: (on: boolean) => void;
  card: (r: Result) => Promise<Blob>;
  clip: (r: Result, size: [number, number], onProgress: (p: number) => void) => Promise<VideoResult>;
  dispose: () => void;
};

export const CLIP_SECONDS = 12, END_SECONDS = 3;

const canvasOf = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

export async function openEngine(gl: HTMLCanvasElement, top: HTMLCanvasElement, kit: StageKit, first: Words, onOver: (r: Result) => void): Promise<Engine> {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, stage = await createStage(gl, kit, { calm }), ctx = top.getContext("2d")!, seed = kit.look.seed, wrong = kit.wrong.length;
  let words = first, run = newRun(seed, wrong), on: "demo" | "play" | "over" = "demo", taps: number[] = [], due = false, last = 0, carry = 0, raf = 0, gone = false;
  let ratio = Math.min(devicePixelRatio || 1, 2), slow = 0, audio: AudioContext | null = null, out: GainNode | null = null;
  const cue = (c: Cue) => { if (audio && out) play(audio, out, seed, c); };

  const fit = () => {
    const w = Math.max(1, gl.clientWidth), h = Math.max(1, gl.clientHeight), fine = Math.min(devicePixelRatio || 1, 2);
    stage.resize(w, h, ratio);
    top.width = Math.round(w * fine); top.height = Math.round(h * fine);
    ctx.setTransform(fine, 0, 0, fine, 0, 0);
  };
  const seen = new ResizeObserver(fit);
  seen.observe(gl);
  fit();
  let inView = true;
  const view = new IntersectionObserver(([e]) => { inView = e.isIntersecting; last = 0; });
  view.observe(gl);

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!inView) return;
    const gap = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    // A screen that cannot keep up gets fewer pixels, not fewer frames.
    slow = gap > 0.021 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 45 && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.8); slow = 0; fit(); }
    // Whole ticks a frame where the screen's rhythm allows it, so nothing trembles.
    const want = gap * TICK, whole = Math.round(want);
    if (Math.abs(want - whole) < 0.35) carry = whole; else carry += want;
    for (; carry >= 1; carry--) {
      if (on === "demo" && calm) continue; // asked for less motion: the title stands before a still picture
      if (on === "over") { run = { ...run, tick: run.tick + 1 }; continue; }
      const before = run, hit = due || (on === "demo" && wouldTap(run));
      if (on === "play" && due && run.mode === "aim") taps.push(run.tick);
      due = false;
      run = step(run, hit);
      stage.advance(run);
      if (on === "play" && run.hit && run.hit !== before.hit) { cue({ kind: "hit", hit: run.hit, streak: run.streak }); navigator.vibrate?.(run.hit.points ? (run.hit.fit === "perfect" ? 18 : 10) : 60); }
      if (run.mode === "over") {
        if (on === "demo") { run = newRun(seed, wrong); stage.reset(run); }
        else { on = "over"; cue({ kind: "over" }); onOver({ score: run.score, passed: run.passed, perfect: run.perfect, taps }); }
      }
    }
    stage.draw(run);
    if (on === "play") drawHud(ctx, top.clientWidth, top.clientHeight, run, words, { hint: true }); else ctx.clearRect(0, 0, top.clientWidth, top.clientHeight);
  };
  const wake = () => { last = 0; };
  document.addEventListener("visibilitychange", wake);
  raf = requestAnimationFrame(frame);

  /** A second world of a set size, for a picture or a clip, so the one on the page is left alone. */
  async function studio<T>(w: number, h: number, use: (s: Awaited<ReturnType<typeof createStage>>, c: HTMLCanvasElement) => Promise<T>): Promise<T> {
    cancelAnimationFrame(raf);
    const c = canvasOf(w, h), s = await createStage(c, kit, { keep: true, calm });
    try { s.resize(w, h, 1); return await use(s, c); } finally { s.dispose(); last = 0; if (!gone) raf = requestAnimationFrame(frame); }
  }

  return {
    start() { run = newRun(seed, wrong); taps = []; due = false; on = "play"; stage.reset(run); cue({ kind: "start" }); },
    tap() { if (on === "play") due = true; },
    words(w) { words = w; },
    sound(yes) {
      if (yes && !audio) { audio = new AudioContext(); out = audio.createGain(); out.gain.value = 0.7; out.connect(audio.destination); }
      void (yes ? audio?.resume() : audio?.suspend());
    },
    card: (r) => studio(1600, 900, async (s, c) => {
      const flat = canvasOf(1600, 900);
      s.hero();
      drawCard(flat.getContext("2d")!, 1600, 900, c, r, words);
      return new Promise<Blob>((ok, no) => flat.toBlob((b) => (b ? ok(b) : no(new Error("The picture could not be saved"))), "image/png"));
    }),
    clip: (r, [w, h], onProgress) => studio(w, h, async (s, c) => {
      const flat = canvasOf(w, h), over = canvasOf(w, h), a = flat.getContext("2d", { alpha: false })!, b = over.getContext("2d")!, still = canvasOf(w, h);
      s.hero();
      still.getContext("2d")!.drawImage(c, 0, 0);
      // The run once more without pictures, to find its best stretch and when each sound falls.
      const at = new Set(r.taps), cues: { tick: number; hit: Hit; streak: number }[] = [];
      let n = newRun(seed, wrong);
      while (n.mode !== "over") { const had = n.hit; n = step(n, at.has(n.tick)); if (n.hit && n.hit !== had) cues.push({ tick: n.hit.tick, hit: n.hit, streak: n.streak }); }
      const length = CLIP_SECONDS * TICK, from = bestStretch(cues.map((x) => ({ tick: x.tick, points: x.hit.points })), n.tick, length), seconds = CLIP_SECONDS + END_SECONDS;
      const track = new OfflineAudioContext(2, seconds * 48000, 48000), mix = track.createGain();
      mix.gain.value = 0.7; mix.connect(track.destination);
      for (const x of cues) if (x.tick >= from && x.tick < from + length) play(track, mix, seed, { kind: "hit", hit: x.hit, streak: x.streak }, (x.tick - from) / TICK);
      play(track, mix, seed, { kind: "over" }, CLIP_SECONDS);
      const sound = await track.startRendering();

      // A little before the stretch, so the camera is already moving with it.
      const early = Math.max(0, from - TICK);
      let m = replay(seed, wrong, r.taps, early);
      s.reset(m);
      const to = (tick: number) => { while (m.tick < tick) { if (m.mode === "over") m = { ...m, tick: m.tick + 1 }; else { m = step(m, at.has(m.tick)); s.advance(m); } } };
      return encode(flat, seconds, (t) => {
        a.setTransform(1, 0, 0, 1, 0, 0);
        if (t < CLIP_SECONDS) {
          to(from + Math.round(t * TICK));
          s.draw(m);
          drawHud(b, w, h, m, words, { title: true });
          a.drawImage(c, 0, 0); a.drawImage(over, 0, 0);
        } else drawCard(a, w, h, still, r, words, Math.min(1, (t - CLIP_SECONDS) / 0.6));
      }, onProgress, sound);
    }),
    dispose() { gone = true; cancelAnimationFrame(raf); seen.disconnect(); view.disconnect(); document.removeEventListener("visibilitychange", wake); void audio?.close(); stage.dispose(); },
  };
}
