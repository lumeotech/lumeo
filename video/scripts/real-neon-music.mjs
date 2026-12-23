// "After hours", an original 25 s track for film 35 (RealNeonFilm.tsx), synthesized here so it is ours.
// 96 BPM in E minor: a low tube hum under a muted pluck arpeggio, a round sub and a dry rim. Every cut is a power cut
// (the hum drops out) and a tube strike (a crackle, two buzzes and the hum back on); every wall the recording switches
// to is a smaller strike; the typed name is five soft keys. The end card holds one chord.
// Run: node scripts/real-neon-music.mjs -> public/audio/lumeo-real-neon.wav
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, LEN = 25 * SR, FPS = 30, BEAT = 60 / 96;
// timings as in RealNeonFilm.tsx
const sec = (f) => f / FPS, CUTS = [100, 370, 545, 640].map(sec);
const WALLS = [194, 250, 308, 364].map(sec), KEYS = [113, 116, 119, 122, 125].map(sec);
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 35;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

/** The tube hum: 100 Hz with odd harmonics, a little uneven, gated off during each power cut. */
const humGate = (t) => { for (const c of CUTS) { if (t >= c - 0.02 && t < c + 0.1) return 0; if (t >= c + 0.1 && t < c + 0.37) return [0, 0.8, 0.1, 0.6, 1][Math.floor((t - c - 0.1) / 0.055)] ?? 1; } return 1; };
each(0, 25, (i, x) => { const g = humGate(x), w = Math.sin(2 * Math.PI * 100 * x) + 0.35 * Math.sin(2 * Math.PI * 300 * x) + 0.12 * Math.sin(2 * Math.PI * 500 * x); const s = w * 0.012 * g * (1 + 0.15 * Math.sin(x * 2 * Math.PI * 0.7)) * Math.min(1, x / 0.6); add(i, s, s); });
/** A strike: a crackle of clicks and a short bright buzz. */
const strike = (t, v = 1) => {
  [0, 0.05, 0.1, 0.19, 0.23].forEach((d, k) => each(t + d, 0.012, (i, x) => { const s = rnd() * Math.exp(-x * 400) * 0.22 * v; add(i, s * (k % 2 ? 0.8 : 1.1), s * (k % 2 ? 1.1 : 0.8), 0.2); }));
  each(t + 0.1, 0.32, (i, x) => { const ph = (x * 200) % 1; const s = (ph < 0.5 ? 1 : -1) * 0.025 * v * Math.exp(-x * 9) * (Math.floor(x / 0.05) % 2 ? 0.4 : 1); add(i, s, s, 0.3); });
};
const pluck = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 0.7, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.45 * Math.sin(2 * Math.PI * 2 * f * x) * Math.exp(-x * 14) + 0.2 * Math.sin(2 * Math.PI * 3 * f * x) * Math.exp(-x * 20)) * Math.exp(-x * 6.5) * Math.min(1, x * 3000) * 0.06 * v; add(i, s * (1 - pan), s * (1 + pan), 0.45); }); };
const pad = (t, notes, len, v = 1) => notes.forEach((m, k) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.3 * Math.sin(2 * Math.PI * f * 1.003 * x)) * Math.min(1, x / 0.4, (len - x) / 0.6) * 0.022 * v; const p = (k / (notes.length - 1)) * 0.8 - 0.4; add(i, s * (1 - p), s * (1 + p), 0.6); }); });
const sub = (t, m, len = 0.5, v = 1) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.12 * Math.sin(4 * Math.PI * f * x)) * Math.min(1, x * 250) * Math.min(1, (len - x) / 0.05) * 0.25 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.34, (i, x) => { ph += (44 + 96 * Math.exp(-x * 36)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.7) * Math.exp(-x * 9.5) * 0.3 * v; add(i, s, s); }); };
const rim = (t, v = 1) => each(t, 0.05, (i, x) => { const s = (Math.sin(2 * Math.PI * 1700 * x) * 0.6 + rnd() * 0.5) * Math.exp(-x * 120) * 0.07 * v; add(i, s * 1.1, s * 0.9, 0.25); });
const hat = (t, v = 1) => { let p = 0; each(t, 0.035, (i, x) => { const w = rnd(); const s = (w - p) * Math.exp(-x * 130) * 0.022 * v; p = w; add(i, s, s, 0.1); }); };
const key = (t, v = 1) => each(t, 0.035, (i, x) => { const s = (Math.sin(2 * Math.PI * 2100 * x) * Math.exp(-x * 180) + rnd() * Math.exp(-x * 400) * 0.4) * 0.045 * v; add(i, s, s, 0.15); });

// Em9, Cmaj7, Am9, Bsus4: one chord a bar
const CH = [[40, [55, 59, 62, 66]], [36, [55, 59, 64, 67]], [45, [55, 60, 64, 71]], [47, [54, 59, 64, 66]]];
const ARP = [0, 2, 1, 3, 2, 1, 3, 0];
pad(0, CH[0][1], 3.3, 0.9); sub(0.2, 40, 3, 0.5);
[0.5, 1.1, 1.7, 2.3, 2.7].forEach((t, k) => pluck(t, CH[0][1][ARP[k]] + 12, 0.5, k % 2 ? 0.4 : -0.4));
const START = CUTS[0], BARS = Math.floor((CUTS[3] - START) / (4 * BEAT));
for (let bar = 0; bar <= BARS; bar++) {
  const [root, notes] = CH[bar % 4];
  for (let b = 0; b < 4; b++) {
    const t = START + (bar * 4 + b) * BEAT;
    if (t >= CUTS[3] - 0.05) break;
    kick(t, b % 2 ? 0.55 : 1); sub(t, root, 0.5, b ? 0.8 : 1); if (b % 2) rim(t, 1); hat(t + BEAT / 2, 0.9); hat(t + (3 * BEAT) / 4, 0.4);
    pluck(t, notes[ARP[(bar * 4 + b) % 8]] + 12, 0.75, -0.35); pluck(t + BEAT / 2, notes[ARP[(bar * 4 + b + 3) % 8]] + 12, 0.5, 0.35);
    if (b === 0) pad(t, notes, 4 * BEAT, 0.55);
  }
}
CUTS.forEach((t) => strike(t + 0.08, 1.1));
WALLS.forEach((t) => strike(t, 0.55));
KEYS.forEach((t, k) => key(t, 0.8 + (k % 2) * 0.15));
// the end card: one chord, the hum and the arp thinning out
const E = CUTS[3];
kick(E + 0.1); sub(E + 0.1, 40, 3.2, 0.9); pad(E + 0.1, [...CH[0][1], 71], 3.9, 1.1);
[0, 1, 2, 3, 4].forEach((k) => pluck(E + 0.4 + k * BEAT, CH[0][1][ARP[k]] + 24, 0.45 - k * 0.06, k % 2 ? 0.4 : -0.4));

/* ---------- a short room on the send ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.5 + lp * 0.5; buf[j] = src[i] + lp * 0.82; j = (j + 1) % n; out[i] += y * 0.25; } }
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
writeFileSync(new URL("lumeo-real-neon.wav", dir), pcm);
console.log("lumeo-real-neon.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
