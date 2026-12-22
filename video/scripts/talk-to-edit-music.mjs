// An original track for TalkToEditFilm.tsx, synthesized here so it is ours to use. 100 BPM in D major, a soft pulse
// under the film. It reads the film's timeline (src/talk-to-edit-plan.ts): a soft tick for every key typed in the voice
// box, a rising two-note chime on the frame each answer lands, a low falling pair for the change the checks refuse, a
// swell under every wave wipe, and a chord on the end card.
// Run: node scripts/talk-to-edit-music.mjs  ->  public/audio/lumeo-talk-to-edit.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";
import { CUTS, FPS, TOTAL, WIPES, END_AT, keys } from "../src/talk-to-edit-plan.ts";

const SR = 44100, LEN = Math.round((TOTAL / FPS) * SR), BEAT = 0.6;
const L = new Float32Array(LEN), R = new Float32Array(LEN), wetL = new Float32Array(LEN), wetR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), TAU = Math.PI * 2, sin = (f, t) => Math.sin(TAU * f * t);
let seed = 41;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
/** A sound at `sec`, `dur` seconds long; `f(seconds in)` gives its sample. */
const play = (sec, dur, f, pan = 0, send = 0.2) => {
  const n0 = Math.round(sec * SR), n = Math.round(dur * SR);
  for (let i = 0; i < n && n0 + i < LEN; i++) {
    if (n0 + i < 0) continue;
    const v = f(i / SR) * Math.min(1, (n - i) / 200), l = v * (1 - pan), r = v * (1 + pan);
    L[n0 + i] += l; R[n0 + i] += r; wetL[n0 + i] += l * send; wetR[n0 + i] += r * send;
  }
};
const fr = (frame) => frame / FPS;
const kick = (s, v = 1) => { let ph = 0; play(s, 0.3, (t) => { ph += (48 + 120 * Math.exp(-t * 40)) / SR; return Math.sin(TAU * ph) * Math.exp(-t * 11) * 0.36 * v; }, 0, 0.02); };
const hat = (s, v = 1) => { let p = 0; play(s, 0.04, (t) => { const w = rnd(), h = w - p; p = w; return h * Math.exp(-t * 110) * 0.04 * v; }, 0.3, 0.05); };
const tick = (s, v = 1) => { const f = 2400 + 500 * Math.abs(rnd()); play(s, 0.03, (t) => (sin(f, t) * 0.5 + rnd() * 0.5) * Math.exp(-t * 190) * 0.11 * v, rnd() * 0.3, 0.1); };
const bell = (s, m, v = 1, pan = 0) => { const f = hz(m); play(s, 1.2, (t) => (sin(f, t) * Math.exp(-t * 4) + 0.45 * sin(f * 2.01, t) * Math.exp(-t * 8) + 0.2 * sin(f * 4.2, t) * Math.exp(-t * 26)) * Math.min(1, t * 1500) * 0.15 * v, pan, 0.5); };
const pad = (s, dur, ms, v = 1) => ms.forEach((m, i) => play(s, dur, (t) => (sin(hz(m) * (1 + i * 0.0008), t) + 0.3 * sin(hz(m) * 2, t)) * Math.min(1, t * 3, (dur - t) * 2) * 0.03 * v, i * 0.25 - 0.4, 0.5));
const bass = (s, m, len, v = 1) => { const f = hz(m); play(s, len, (t) => Math.tanh(sin(f, t) * 1.6 + 0.3 * sin(f * 2, t)) * Math.min(1, t * 400) * Math.exp(-t * 2.2) * 0.13 * v, 0, 0.02); };
const swell = (s, len, v = 1) => { let lp = 0; play(s - len, len + 0.25, (t) => { const x = Math.min(1, t / len); lp += (0.02 + 0.4 * x * x) * (rnd() - lp); return lp * x * x * (t > len ? Math.exp(-(t - len) * 18) : 1) * 0.22 * v; }, 0, 0.4); };

// D, Bm, G, A: a bar of four beats each, under everything but the end chord
const CH = [[38, [62, 66, 69, 74]], [35, [62, 66, 71, 74]], [31, [62, 67, 71, 74]], [33, [61, 64, 69, 73]]];
const endAt = fr(END_AT);
for (let b = 0; b * BEAT < endAt; b++) {
  const s = b * BEAT, [root, notes] = CH[Math.floor(b / 4) % 4];
  if (b % 4 === 0) pad(s, BEAT * 4, notes, b < 4 ? 0.7 : 1);
  bass(s, root, BEAT * 0.9, b % 2 ? 0.6 : 1);
  if (b >= 4) { kick(s, b % 2 ? 0.55 : 0.85); hat(s + BEAT / 2, 0.8); }
}
for (const c of CUTS) {
  for (const k of keys(c)) tick(fr(k), 0.9);
  const s = fr(c.answerAt);
  if (c.ok) { bell(s, 81, 1.2, -0.2); bell(s + 0.09, 86, 0.9, 0.2); }
  else { bell(s, 64, 1.1, -0.1); bell(s + 0.14, 61, 1, 0.1); play(s, 0.35, (t) => sin(70, t) * Math.exp(-t * 9) * 0.25, 0, 0.1); }
}
for (const w of WIPES) swell(fr(w), 0.42, 1);
// the end card: one long chord and a last bell
kick(endAt, 1); bass(endAt, 38, 3.2, 1); pad(endAt, fr(TOTAL - END_AT), [50, 57, 62, 66, 69, 74], 1.6);
[74, 78, 81, 86].forEach((m, i) => bell(endAt + 0.3 + i * 0.12, m, 0.7, i % 2 ? 0.35 : -0.35));

// room: four combs and two all-passes a side
const room = (src, tune) => {
  const o = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const d = d0 + tune, buf = new Float32Array(d); let lp = 0; for (let i = 0, j = 0; i < LEN; i++, j = (j + 1) % d) { const y = buf[j]; lp = y * 0.6 + lp * 0.4; buf[j] = src[i] + lp * 0.72; o[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const d = d0 + tune, buf = new Float32Array(d); for (let i = 0, j = 0; i < LEN; i++, j = (j + 1) % d) { const b = buf[j], x = o[i]; buf[j] = x + b * 0.5; o[i] = b - x * 0.5; } }
  return o;
};
const rl = room(wetL, 0), rr = room(wetR, 23); let peak = 0;
for (let i = 0; i < LEN; i++) {
  const fade = Math.min(1, (LEN - i) / (0.8 * SR), i / (0.05 * SR));
  L[i] = Math.tanh((L[i] + rl[i] * 0.35) * 1.3) * fade; R[i] = Math.tanh((R[i] + rr[i] * 0.35) * 1.3) * fade;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22);
pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
for (let i = 0; i < LEN; i++) { pcm.writeInt16LE(Math.round(L[i] * 0.89 / peak * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(R[i] * 0.89 / peak * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true }); writeFileSync(new URL("lumeo-talk-to-edit.wav", dir), pcm);
// self-check: every answer's chime stands out from the 40 ms before it
const lvl = (a) => { let e = 0; const n = Math.round(0.04 * SR), s = Math.round(a * SR); for (let i = Math.max(0, s); i < s + n; i++) e += L[i] ** 2; return 10 * Math.log10(e / n + 1e-9); };
for (const c of CUTS) { const up = lvl(fr(c.answerAt)) - lvl(fr(c.answerAt) - 0.045); if (up < 1.5) throw new Error(`the answer to "${c.said}" does not stand out: ${up.toFixed(1)} dB`); }
console.log(`lumeo-talk-to-edit.wav: ${(LEN / SR).toFixed(2)} s, ${CUTS.length} answers, peak before gain ${peak.toFixed(2)}`);
