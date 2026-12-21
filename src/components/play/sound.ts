"use client";

import { dice, STEP, type Hit } from "@/lib/game/rules";

/** The game's sounds, made from plain waves here, so there is nothing to load or license. The same code plays live and writes a clip's sound track. Each kit has its own key. */
export type Cue = { kind: "start" } | { kind: "over" } | { kind: "hit"; hit: Hit; streak: number };

const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export function play(ctx: BaseAudioContext, out: AudioNode, seed: number, cue: Cue, at = ctx.currentTime) {
  const root = 48 + (seed % 7), hz = (step: number) => 440 * 2 ** ((root + step - 69) / 12);
  const tone = (from: number, f: number, length: number, level: number, type: OscillatorType = "sine", to = f) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, from); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), from + length * 0.6);
    g.gain.setValueAtTime(0.0001, from); g.gain.exponentialRampToValueAtTime(level, from + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, from + length);
    o.connect(g).connect(out); o.start(from); o.stop(from + length + 0.02);
  };
  const hiss = (from: number, length: number, level: number, low: number, high: number) => {
    const b = ctx.createBuffer(1, Math.ceil(length * ctx.sampleRate), ctx.sampleRate), d = b.getChannelData(0), roll = dice(7), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    for (let i = 0; i < d.length; i++) d[i] = roll() * 2 - 1;
    f.type = "bandpass"; f.Q.value = 0.9; f.frequency.setValueAtTime(low, from); f.frequency.exponentialRampToValueAtTime(high, from + length);
    g.gain.setValueAtTime(level, from); g.gain.exponentialRampToValueAtTime(0.0001, from + length);
    s.buffer = b; s.connect(f).connect(g).connect(out); s.start(from);
  };
  if (cue.kind === "start") [0, 4, 7].forEach((s, i) => tone(at + i * 0.07, hz(s + 12), 0.5, 0.16, "triangle"));
  else if (cue.kind === "over") [0, 7, 12, 16, 24].forEach((s, i) => tone(at + 0.05 + i * 0.09, hz(s + 12), 1.4, 0.13, "triangle"));
  else if (cue.hit.points) {
    // Each clean wall in a row is one note higher, so a streak climbs.
    const note = STEPS[Math.min(STEPS.length - 1, (cue.streak - 1) % (STEP * 2))] + 12;
    hiss(at, 0.28, 0.16, 500, 5200);
    tone(at + 0.03, hz(0), 0.22, 0.35, "sine", hz(-12));
    tone(at + 0.03, hz(note), 0.7, 0.2, "triangle");
    if (cue.hit.fit === "perfect") { tone(at + 0.03, hz(note + 12), 1.1, 0.13); tone(at + 0.09, hz(note + 19), 1.0, 0.08); }
  } else {
    tone(at + 0.03, 150, 0.35, 0.5, "sine", 45);
    hiss(at + 0.03, 0.16, 0.3, 1400, 200);
  }
}
