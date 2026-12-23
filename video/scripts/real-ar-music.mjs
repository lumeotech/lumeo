// "Daylight desk", an original 25 s track for film 37 (RealArFilm.tsx), synthesized here so it is ours.
// 104 BPM in A major: a wooden marimba line over a warm sub, a shaker and a soft rim. Every cut is a camera shutter
// (the slats closing and opening: two mechanical clicks and a short air); the photo in the recording is a shutter
// with a bright chime; each change of finish is a glassy ping; the network rows land as soft ticks and the "0 uploads"
// line as a calm two-note close. The end card holds one chord.
// Run: node scripts/real-ar-music.mjs -> public/audio/lumeo-real-ar.wav
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, LEN = 25 * SR, FPS = 30, BEAT = 60 / 104;
// timings as in RealArFilm.tsx: cuts at 100, 330, 520, 650 (slats shut 8 frames in); photo at about 100 + 208;
// finishes change at 330 + 63 and 330 + 126; network rows at 520 + 16 + 5k, the totals at 520 + 46
const sec = (f) => f / FPS, CUTS = [100, 330, 520, 650].map(sec);
const PHOTO = sec(308), FIN = [393, 456].map(sec), ROWS = [536, 541, 546, 551].map(sec), TOTALS = sec(566);
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 37;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

/** A marimba: a sine with its fourth partial, a quick wooden attack. */
const marimba = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 0.9, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 5) + 0.35 * Math.sin(2 * Math.PI * f * 3.93 * x) * Math.exp(-x * 22) + rnd() * Math.exp(-x * 600) * 0.15) * Math.min(1, x * 4000) * 0.07 * v; add(i, s * (1 - pan), s * (1 + pan), 0.35); }); };
const pad = (t, notes, len, v = 1) => notes.forEach((m, k) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.25 * Math.sin(2 * Math.PI * f * 2.002 * x)) * Math.min(1, x / 0.3, (len - x) / 0.5) * 0.018 * v; const p = (k / (notes.length - 1)) * 0.8 - 0.4; add(i, s * (1 - p), s * (1 + p), 0.6); }); });
const sub = (t, m, len = 0.45, v = 1) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.12 * Math.sin(4 * Math.PI * f * x)) * Math.min(1, x * 250) * Math.min(1, (len - x) / 0.05) * 0.24 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (48 + 90 * Math.exp(-x * 40)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.5) * Math.exp(-x * 11) * 0.27 * v; add(i, s, s); }); };
const shaker = (t, v = 1) => { let lp = 0; each(t, 0.07, (i, x) => { const w = rnd(); lp += 0.7 * (w - lp); const s = (w - lp) * Math.sin(Math.PI * Math.min(1, x / 0.07)) * 0.03 * v; add(i, s * 1.1, s * 0.9, 0.1); }); };
const rim = (t, v = 1) => each(t, 0.05, (i, x) => { const s = (Math.sin(2 * Math.PI * 1500 * x) * 0.6 + rnd() * 0.4) * Math.exp(-x * 110) * 0.06 * v; add(i, s, s, 0.25); });
const click = (t, v = 1) => each(t, 0.02, (i, x) => { const s = (rnd() * 0.7 + Math.sin(2 * Math.PI * 2600 * x) * 0.5) * Math.exp(-x * 500) * 0.2 * v; add(i, s, s, 0.15); });
const air = (t, dur, v = 1) => { let lp = 0; each(t, dur, (i, x) => { lp += 0.15 * (rnd() - lp); const s = lp * Math.sin(Math.PI * x / dur) * 0.09 * v; add(i, s, s, 0.2); }); };
const shutter = (t, v = 1) => { click(t, v); air(t, 0.18, v); click(t + 0.21, v * 0.8); air(t + 0.2, 0.12, v * 0.6); };
const ping = (t, m, v = 1) => { const f = hz(m); each(t, 1.2, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.4 * Math.sin(2 * Math.PI * f * 2.76 * x) * Math.exp(-x * 6)) * Math.exp(-x * 3.5) * Math.min(1, x * 3000) * 0.045 * v; add(i, s, s, 0.55); }); };
const tick = (t, v = 1) => each(t, 0.025, (i, x) => { const s = Math.sin(2 * Math.PI * 2400 * x) * Math.exp(-x * 260) * 0.05 * v; add(i, s, s, 0.15); });

const CH = [[45, [61, 64, 68, 71]], [42, [61, 64, 69, 73]], [38, [61, 66, 69, 74]], [40, [59, 64, 68, 71]]]; // Amaj7, F#m7, Dmaj9, E
const RIFF = [0, 2, 3, 1, 2, 3, 0, 2];
pad(0, CH[0][1], 3.3, 1); sub(0.1, 45, 3, 0.5); [0.4, 1.0, 1.6, 2.2, 2.8].forEach((t, k) => marimba(t, CH[0][1][RIFF[k]] + 12, 0.5, k % 2 ? 0.4 : -0.4));
for (let b = 0; ; b++) {
  const t = CUTS[0] + 0.27 + b * BEAT;
  if (t >= CUTS[3] + 0.2) break;
  const [root, notes] = CH[Math.floor(b / 4) % 4];
  kick(t, b % 2 ? 0.5 : 0.95); sub(t, root, 0.45); if (b % 2) rim(t, 0.9); shaker(t + BEAT / 2, 1); shaker(t + BEAT / 4, 0.4); shaker(t + (3 * BEAT) / 4, 0.4);
  marimba(t, notes[RIFF[b % 8]] + 12, 0.75, -0.3); marimba(t + BEAT / 2, notes[RIFF[(b + 3) % 8]] + 12, 0.5, 0.3);
  if (b % 4 === 0) pad(t, notes, 4 * BEAT, 0.6);
}
CUTS.forEach((t) => shutter(t + 0.02, 1.1));
shutter(PHOTO, 1.2); ping(PHOTO + 0.05, 88, 0.8);
FIN.forEach((t, k) => ping(t, [83, 86][k], 0.9));
ROWS.forEach((t, k) => tick(t, 0.8 + k * 0.05));
ping(TOTALS, 81, 0.8); ping(TOTALS + 0.22, 85, 0.8);
// the end card: one chord held out
const E = CUTS[3] + 0.27;
kick(E); sub(E, 45, 2.9, 0.9); pad(E, [...CH[0][1], 76], 3.0, 1.3);
[0, 1, 2, 3].forEach((k) => marimba(E + 0.3 + k * BEAT, CH[0][1][RIFF[k]] + 24, 0.45 - k * 0.07, k % 2 ? 0.4 : -0.4));

/* ---------- a short room on the send ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.5 + lp * 0.5; buf[j] = src[i] + lp * 0.78; j = (j + 1) % n; out[i] += y * 0.25; } }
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
writeFileSync(new URL("lumeo-real-ar.wav", dir), pcm);
console.log("lumeo-real-ar.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
