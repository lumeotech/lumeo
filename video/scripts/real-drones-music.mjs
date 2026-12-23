// "Lift", an original 25 s track for film 36 (RealDronesFilm.tsx), synthesized here so it is ours.
// 112 BPM in D major: bright bell plucks over a round sub, soft claps and an airy whir of rotors that rises while the
// drones lift and falls when they land. The typed words are soft keys and the drone-count slider a run of ticks. In the
// show each chapter lands on a bell chord: trace climbs, fill opens up, words carry a short motif, landing walks down.
// Every cut is a sweep of light: a quick whoosh with a pitched rise. The end card holds one chord.
// Run: node scripts/real-drones-music.mjs -> public/audio/lumeo-real-drones.wav
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, LEN = 25 * SR, FPS = 30, BEAT = 60 / 112;
// timings as in RealDronesFilm.tsx: cuts at 100, 280, 640; the show from 280 at 2x (chapters at 9, 75, 176, 285 of it)
const sec = (f) => f / FPS, CUTS = [100, 280, 640].map(sec);
const CHAP = [9, 75, 176, 285].map((f) => sec(280 + f));
const KEYS = [124, 128, 132, 136, 140].map(sec), TICKS = Array.from({ length: 7 }, (_, k) => sec(100 + 104 + k * 4));
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 36;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

const bell = (t, m, v = 1, pan = 0, len = 1.4) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x + 1.2 * Math.exp(-x * 8) * Math.sin(2 * Math.PI * f * 3.5 * x)) * Math.exp(-x * 3.2) + 0.25 * Math.sin(2 * Math.PI * f * 2 * x) * Math.exp(-x * 9)) * Math.min(1, x * 2500) * 0.05 * v; add(i, s * (1 - pan), s * (1 + pan), 0.5); }); };
const chord = (t, notes, v = 1, len = 1.6) => notes.forEach((m, k) => bell(t + k * 0.015, m, v, (k / (notes.length - 1 || 1)) * 0.8 - 0.4, len));
const sub = (t, m, len = 0.45, v = 1) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.12 * Math.sin(4 * Math.PI * f * x)) * Math.min(1, x * 250) * Math.min(1, (len - x) / 0.05) * 0.24 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (46 + 100 * Math.exp(-x * 40)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.6) * Math.exp(-x * 10) * 0.28 * v; add(i, s, s); }); };
const clap = (t, v = 1) => { [0, 0.012, 0.024].forEach((d) => { let lp = 0; each(t + d, 0.12, (i, x) => { const w = rnd(); lp += 0.5 * (w - lp); const s = (w - lp) * Math.exp(-x * 30) * 0.06 * v; add(i, s * 0.9, s * 1.1, 0.4); }); }); };
const hat = (t, v = 1) => { let p = 0; each(t, 0.035, (i, x) => { const w = rnd(); const s = (w - p) * Math.exp(-x * 130) * 0.02 * v; p = w; add(i, s, s, 0.1); }); };
const key = (t, v = 1) => each(t, 0.035, (i, x) => { const s = (Math.sin(2 * Math.PI * 2000 * x) * Math.exp(-x * 180) + rnd() * Math.exp(-x * 400) * 0.4) * 0.045 * v; add(i, s, s, 0.15); });
const tick = (t, v = 1) => each(t, 0.02, (i, x) => { const s = Math.sin(2 * Math.PI * 3200 * x) * Math.exp(-x * 300) * 0.04 * v; add(i, s, s, 0.1); });
const whoosh = (t, v = 1) => { let lp = 0, hp = 0; each(t - 0.2, 0.55, (i, x) => { const k = Math.sin(Math.PI * Math.min(1, x / 0.55)); lp += (0.05 + 0.4 * k) * (rnd() - lp); hp += 0.04 * (lp - hp); const s = (lp - hp) * k * 0.2 * v; const p = -0.8 + 1.6 * (x / 0.55); add(i, s * (1 - p), s * (1 + p), 0.3); }); const f0 = hz(74); each(t - 0.1, 0.35, (i, x) => { const s = Math.sin(2 * Math.PI * f0 * (1 + x) * x) * Math.sin(Math.PI * x / 0.35) * 0.02 * v; add(i, s, s, 0.4); }); };
/** Rotors: a band of noise with a fast flutter, its level following the show's lift and landing. */
const whir = (t0, t1, level) => { let lp = 0, hp = 0; each(t0, t1 - t0, (i, x) => { lp += 0.25 * (rnd() - lp); hp += 0.08 * (lp - hp); const s = (lp - hp) * (0.75 + 0.25 * Math.sin(x * 2 * Math.PI * 38)) * 0.05 * level(x); add(i, s * 0.95, s * 1.05, 0.2); }); };

const CH = [[38, [62, 66, 69, 73]], [43, [62, 67, 71, 74]], [47, [62, 66, 71, 74]], [45, [61, 64, 69, 73]]]; // Dmaj7, G, Bm, A
const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81];
chord(0, CH[0][1], 0.8, 3.2); sub(0.1, 38, 3, 0.5); [0.6, 1.2, 1.8, 2.4].forEach((t, k) => bell(t, SCALE[k * 2] + 12, 0.45, k % 2 ? 0.4 : -0.4, 0.8));
for (let b = 0; ; b++) {
  const t = CUTS[0] + b * BEAT;
  if (t >= CUTS[2] - 0.05) break;
  const [root, notes] = CH[Math.floor(b / 4) % 4];
  kick(t, b % 2 ? 0.55 : 1); sub(t, root, 0.45); if (b % 2) clap(t, 0.9); hat(t + BEAT / 2, 0.9);
  bell(t + BEAT / 2, notes[(b * 3) % 4] + 12, 0.32, b % 2 ? 0.45 : -0.45, 0.6);
}
CUTS.forEach((t) => whoosh(t + 0.25, 1));
KEYS.forEach((t, k) => key(t, 0.8 + (k % 2) * 0.15));
TICKS.forEach((t, k) => tick(t, 0.6 + k * 0.06));
// the show: rotors swell with the lift, hold low, swell when the words form, then fade with the landing
const S = CUTS[1], E = CUTS[2];
whir(S, E, (x) => { const t = x * 2 + 0.6; return Math.min(1, x / 0.4) * (t < 2.4 ? t / 2.4 : t < 11.5 ? 0.7 : t < 14.4 ? 1 : t < 19.5 ? 0.6 : Math.max(0, 1 - (t - 19.5) / 4)); });
// trace: climbing bells; fill: the chord opens; words: a short motif; land: a walk down
[0, 1, 2, 3, 4].forEach((k) => bell(CHAP[0] + k * 0.18, SCALE[k], 0.8, -0.4 + k * 0.2, 0.9));
chord(CHAP[1], [...CH[0][1], 78], 1.1, 2.2); sub(CHAP[1], 38, 1.2, 0.8);
[[0, 74], [0.27, 78], [0.54, 81], [0.81, 78], [1.2, 76]].forEach(([d, m]) => bell(CHAP[2] + d, m, 1, 0, 1.0)); chord(CHAP[2], CH[2][1], 0.6, 1.8);
[0, 1, 2, 3, 4, 5].forEach((k) => bell(CHAP[3] + k * 0.22, SCALE[8 - k], 0.7, 0.4 - k * 0.16, 0.9));
// the end card: one chord held out
kick(E + 0.25); sub(E + 0.25, 38, 3.2, 0.9); chord(E + 0.25, [...CH[0][1], 78], 1, 3.5);
[0, 1, 2, 3].forEach((k) => bell(E + 0.6 + k * BEAT, SCALE[5 + (k % 3)] + 12, 0.35, k % 2 ? 0.4 : -0.4, 1.1));

/* ---------- a short room on the send ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.5 + lp * 0.5; buf[j] = src[i] + lp * 0.8; j = (j + 1) % n; out[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
  return out;
};
const vl = verb(sL, 0), vr = verb(sR, 23);
let peak = 0;
for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / at(1.2), i / at(0.004)); L[i] = Math.tanh((L[i] + vl[i] * 0.45) * 1.5) * fade; Rr[i] = Math.tanh((Rr[i] + vr[i] * 0.45) * 1.5) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); }
const gain = 0.89 / peak, pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
let rms = 0;
for (let i = 0; i < LEN; i++) { const l = L[i] * gain, r = Rr[i] * gain; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("lumeo-real-drones.wav", dir), pcm);
console.log("lumeo-real-drones.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
