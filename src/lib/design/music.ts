import type { Music } from "./timeline.ts";

/**
 * Original music beds for a design's video, synthesized here (the way video/scripts/*-music.mjs make the films'
 * tracks), so every note is ours to use: no samples, no licensed music. Each bed is as long as the video and puts a
 * hit on every scene start. Pulse: kick, bass and a plucked figure at 110 BPM. Air: slow pads and a bell per scene.
 * Pure: returns the left and right channels, peak 0.8.
 */
export function musicBed(kind: Exclude<Music, "none" | "brand">, seconds: number, hits: number[], sr = 44100): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.max(1, Math.round(seconds * sr)), L = new Float32Array(n), R = new Float32Array(n);
  const TAU = Math.PI * 2, hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
  /** Adds a sound starting at `at` seconds, `dur` long; f(t) is its sample, `pan` -1 to 1. */
  const play = (at: number, dur: number, f: (t: number) => number, pan = 0) => {
    const i0 = Math.round(at * sr), len = Math.round(dur * sr);
    for (let i = Math.max(0, -i0); i < len && i0 + i < n; i++) {
      const v = f(i / sr) * Math.min(1, (len - i) / 200);
      L[i0 + i] += v * (1 - pan * 0.6);
      R[i0 + i] += v * (1 + pan * 0.6);
    }
  };
  const sine = (f: number, t: number) => Math.sin(TAU * f * t);
  const pad = (at: number, notes: number[], dur: number, v: number) => notes.forEach((m, k) => {
    const f = hz(m);
    play(at, dur, (t) => (sine(f * 1.003, t) + sine(f * 0.997, t) + 0.3 * sine(f * 2, t)) * Math.min(1, t / 0.6) * Math.min(1, (dur - t) / 0.8) * 0.035 * v, (k / Math.max(1, notes.length - 1)) * 1.2 - 0.6);
  });
  const bell = (at: number, m: number, v = 1) => { const f = hz(m); play(at, 2.5, (t) => (sine(f, t) + 0.4 * sine(f * 2.76, t) * Math.exp(-t * 3)) * Math.exp(-t * 1.8) * Math.min(1, t * 800) * 0.09 * v); };

  // A minor: Am9, Fmaj7, C, G. Root, then the chord.
  const CHORDS: [number, number[]][] = [[45, [60, 64, 67, 71]], [41, [60, 64, 65, 69]], [48, [60, 64, 67, 72]], [43, [59, 62, 67, 71]]];
  if (kind === "air") {
    for (let at = 0, k = 0; at < seconds; at += 4, k++) { const [root, notes] = CHORDS[k % 4]; pad(at, [root + 12, ...notes], 4.6, 1); }
    hits.forEach((h, i) => bell(h, [76, 79, 81, 84][i % 4], 1));
  } else {
    const beat = 60 / 110;
    const kick = (at: number, v = 1) => { let ph = 0; play(at, 0.35, (t) => { ph += (48 + 110 * Math.exp(-t * 38)) / sr; return Math.tanh(Math.sin(TAU * ph) * 1.8) * Math.exp(-t * 9) * 0.32 * v; }); };
    const bass = (at: number, m: number, dur: number) => { const f = hz(m); play(at, dur, (t) => Math.tanh(sine(f, t) * 1.6 + 0.3 * sine(2 * f, t)) * Math.min(1, t * 300) * Math.exp(-t * 2.5) * 0.15); };
    const pluck = (at: number, m: number, v: number, pan: number) => { const f = hz(m); play(at, 0.6, (t) => (sine(f, t) * Math.exp(-t * 8) + 0.3 * sine(f * 3.93, t) * Math.exp(-t * 28)) * Math.min(1, t * 900) * 0.07 * v, pan); };
    const FIGURE = [0, 2, 1, 3, 2, 1]; // notes of the chord on the sixteenths 0, 3, 6, 8, 11, 14
    const STEPS = [0, 3, 6, 8, 11, 14];
    for (let bar = 0; bar * 4 * beat < seconds; bar++) {
      const at = bar * 4 * beat, [root, notes] = CHORDS[Math.floor(bar / 2) % 4];
      pad(at, notes, 4 * beat + 0.2, 0.55);
      for (let b = 0; b < 4; b++) { kick(at + b * beat, b % 2 ? 0.7 : 1); bass(at + b * beat, root, beat * 0.9); bass(at + (b + 0.5) * beat, root + 12, beat * 0.4); }
      STEPS.forEach((s, i) => pluck(at + (s / 4) * beat, notes[FIGURE[i]] + 12, i ? 0.7 : 1, i % 2 ? 0.5 : -0.5));
    }
    hits.forEach((h) => { kick(h, 1.1); bell(h, 81, 0.8); });
  }

  // Fade in, fade out over the last 1.2 s, and bring the peak to 0.8.
  let peak = 1e-6;
  for (let i = 0; i < n; i++) {
    const g = Math.min(1, i / (0.3 * sr), (n - i) / (1.2 * sr));
    L[i] = Math.tanh(L[i] * 1.4) * g; R[i] = Math.tanh(R[i] * 1.4) * g;
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const k = 0.8 / peak;
  for (let i = 0; i < n; i++) { L[i] *= k; R[i] *= k; }
  return [L, R];
}
