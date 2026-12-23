// "Print run", an original 25 s track for the NVDA vault film (NvdaVaultFilm.tsx), synthesized here so it is ours to use.
// 120 BPM in D: glass bells over a warm held chord, a round low bass, a soft kick and a brushed hat. Every bonus chip
// that lands in the vault is a small water drop, pitched up the scale as the vault fills; the swap is a rising shimmer into a
// bright chord; the epoch is six clock ticks; each step printing out of its slot is a short tick run; every wallet distribute() pays
// is a light chime, and the NVDA landing in your wallet rings out louder. Each cut gets a low swell. The end card settles on one held chord.
// Run: node scripts/nvda-vault-music.mjs  ->  public/audio/lumeo-nvda-vault.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30;
// timings as in NvdaVaultFilm.tsx: the stage starts at 105 and its five steps print at 105 + [0, 105, 225, 330, 450];
// within a step: the job is verified at 70, bonus chips land at 42/56/70/84, the swap turns at 26-46, the epoch runs
// 10-88 and is read at 90, distribute() pays at 24 + 7k and NVDA lands in your wallet at 66 + 6k.
const STAGE = 105, CUTS = [105, 660].map((f) => f / FPS), STEP = [0, 105, 225, 330, 450].map((b) => (STAGE + b) / FPS);
const JOB = STEP[0] + 70 / FPS, LANDINGS = [42, 56, 70, 84].map((f) => STEP[1] + f / FPS), SWAP = STEP[2] + 26 / FPS;
const EPOCH = [STEP[3] + 10 / FPS, STEP[3] + 88 / FPS], READ = STEP[3] + 90 / FPS;
const PAYOUTS = Array.from({ length: 6 }, (_, k) => STEP[4] + (24 + k * 7) / FPS), YOURS = [0, 1, 2].map((k) => STEP[4] + (66 + k * 6) / FPS);
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 19;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

/** A glass bell: two inharmonic partials, a hard attack and a long ring. */
const bell = (t, m, v = 1, pan = 0, len = 1.2) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 3) + 0.4 * Math.sin(2 * Math.PI * f * 2.76 * x) * Math.exp(-x * 9)) * Math.min(1, x * 2000) * 0.05 * v; add(i, s * (1 - pan), s * (1 + pan), 0.55); }); };
/** A held chord of warm sines with a slow swell. */
const pad = (t, notes, len, v = 1) => notes.forEach((m, k) => { const f = hz(m), pan = (k / (notes.length - 1 || 1)) * 0.8 - 0.4; each(t, len, (i, x) => { const env = Math.min(1, x / 0.5) * Math.min(1, (len - x) / 0.6); const s = (Math.sin(2 * Math.PI * f * x) + 0.2 * Math.sin(2 * Math.PI * f * 2 * x + Math.sin(x * 3))) * env * 0.02 * v; add(i, s * (1 - pan), s * (1 + pan), 0.6); }); });
const bass = (t, m, len = 0.45, v = 1) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.3 * Math.sin(4 * Math.PI * f * x)) * Math.min(1, x * 300) * Math.min(1, (len - x) / 0.04) * 0.2 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (44 + 100 * Math.exp(-x * 40)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.5) * Math.exp(-x * 11) * 0.32 * v; add(i, s, s); }); };
const brush = (t, v = 1) => { let lp = 0; each(t, 0.12, (i, x) => { const w = rnd(); lp += 0.5 * (w - lp); const s = (w - lp) * Math.min(1, x * 80) * Math.exp(-x * 30) * 0.035 * v; add(i, s * 0.9, s * 1.1, 0.15); }); };
/** A water drop: a sine that bends up fast and fades. */
const drop = (t, m, v = 1, pan = 0) => { let ph = 0; const f = hz(m); each(t, 0.16, (i, x) => { ph += (f * (0.7 + 0.6 * Math.min(1, x * 40))) / SR; const s = Math.sin(2 * Math.PI * ph) * Math.exp(-x * 28) * Math.min(1, x * 3000) * 0.06 * v; add(i, s * (1 - pan), s * (1 + pan), 0.4); }); };
const tick = (t, v = 1) => each(t, 0.05, (i, x) => { const s = (Math.sin(2 * Math.PI * 2400 * x) * Math.exp(-x * 140) + rnd() * Math.exp(-x * 500) * 0.3) * 0.06 * v; add(i, s, s, 0.2); });
/** Rising air into time t. */
const rise = (t, dur, v = 1) => { let lp = 0, hp = 0; each(t - dur, dur + 0.05, (i, x) => { const k = Math.min(1, x / dur) ** 2; lp += (0.03 + 0.4 * k) * (rnd() - lp); hp += 0.03 * (lp - hp); const s = (lp - hp) * k * 0.14 * v; add(i, s, s, 0.3); }); };
/** A cut: a low swell under the print head. */
const swell = (t) => { rise(t + 0.3, 0.55, 0.8); bass(t + 0.5, 38, 0.8, 0.9); };

const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86];
const CH = [[38, [62, 66, 69, 73, 76]], [35, [59, 62, 66, 69, 74]], [43, [59, 62, 67, 71, 74]], [45, [61, 64, 67, 69, 73]]]; // Dmaj9, Bm9, G, A7sus
const groove = (b, root, full = true) => { const t = b * BEAT; kick(t, b % 2 ? 0.7 : 1); bass(t, root); if (full) { brush(t + 0.25); brush(t + 0.125, 0.4); brush(t + 0.375, 0.5); } };

// 0 to 3.5 s: the coin; bells over a held chord
pad(0, CH[0][1], 3.6, 1.1); [0, 1, 2, 3, 4, 5, 6].forEach((k) => bell(k * BEAT, CH[0][1][(k * 2) % 5] + 12, 0.6, k % 2 ? 0.4 : -0.4));
// 3.5 s to 22 s: one chord per two bars under the stage
for (let b = 7; b < 44; b++) { const [root, notes] = CH[Math.floor((b - 7) / 8) % 4]; groove(b, root, b < 43); if ((b - 7) % 8 === 0) pad(b * BEAT, notes, 4.1, 0.85); if (b % 2 === 0) bell(b * BEAT, notes[(b / 2) % 5] + 12, 0.35, 0.3); }
CUTS.forEach(swell);
bell(JOB, 81, 0.9, -0.5); bell(JOB + 0.06, 86, 0.6, -0.3);
LANDINGS.forEach((t, i) => drop(t, SCALE[2 + i * 2] + 12, 1, i % 2 ? 0.4 : -0.4));
STEP.forEach((t) => [0, 0.04, 0.08].forEach((d, k) => tick(t + d, 0.7 - k * 0.15))); // each step prints out of the slot
rise(SWAP + 0.67, 1.2, 0.9); [74, 78, 81, 86].forEach((m, k) => bell(SWAP + 0.67 + k * 0.03, m + 12, 0.8, k % 2 ? 0.5 : -0.5, 1.6));
for (let k = 0; k < 6; k++) tick(EPOCH[0] + ((EPOCH[1] - EPOCH[0]) * k) / 5, k === 5 ? 1.8 : 1);
bell(READ, 81, 0.8, -0.3); bell(READ + 0.05, 86, 0.6, 0.3);
PAYOUTS.forEach((t, j) => bell(t, SCALE[(j * 3) % SCALE.length] + 12, j ? 0.45 : 0.7, Math.cos(j) * 0.5, 0.6));
YOURS.forEach((t, k) => bell(t, SCALE[4 + k * 2] + 12, 1, 0.3, 1.2));
// 22 s: the end card, one chord held out
kick(22); bass(22, 38, 2.4, 0.9); pad(22, [...CH[0][1], 81], 3, 1.3); [0, 1, 2, 3].forEach((k) => bell(22 + k * BEAT, CH[0][1][k] + 12, 0.5));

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
writeFileSync(new URL("lumeo-nvda-vault.wav", dir), pcm);
console.log("lumeo-nvda-vault.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
