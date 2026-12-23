// "Two ways in", an original 25 s track for the hold-and-run film (HoldRunFilm.tsx), synthesized here so it is ours to use.
// 120 BPM in E: the hold half (green) is warm and wide, bells over a held chord and a round bass; the run half (violet)
// tightens into a busier groove with a ticking hat. NVDA arriving in the vault and the wallet is a bright bell chord;
// every verified job on the node is a marimba note; the credit is a bell; the closing split is both motifs at once.
// Each blind cut is a quick run of clicks, one per slat, over a low swell. The end card settles on one held chord.
// Run: node scripts/hold-run-music.mjs  ->  public/audio/lumeo-hold-run.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30;
// timings as in HoldRunFilm.tsx: cuts at 105, 240, 375, 585, 660; the epoch line runs 119-209 and is checked at 209;
// the whitelist row at 165; NVDA flies at 274 + 7k and lands in the wallet at 290; jobs at 393 + 16k, checked +6;
// the minimum check at 489, the credit at 519; the split opens at 589 and 599.
const sec = (f) => f / FPS, CUTS = [105, 240, 375, 585, 660].map(sec), RUN = [sec(375), sec(585)];
const EPOCH = [sec(119), sec(209)], WHITE = sec(165), NVDA = [0, 1, 2].map((k) => sec(274 + k * 7)), LAND = sec(290);
const JOBS = [18, 34, 50, 66, 82].map((f) => sec(375 + f + 6)), CHECK = sec(489), CREDIT = sec(519), SPLIT = [sec(589), sec(599)];
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 7;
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
/** A cut: a low swell under the closing slats. */
const swell = (t) => { rise(t + 0.3, 0.55, 0.8); bass(t + 0.5, 38, 0.8, 0.9); };

/** A marimba note: a sine with a quick wooden overtone. */
const mallet = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 0.5, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 7) + 0.35 * Math.sin(2 * Math.PI * f * 4 * x) * Math.exp(-x * 30)) * Math.min(1, x * 2500) * 0.08 * v; add(i, s * (1 - pan), s * (1 + pan), 0.35); }); };

const SCALE = [64, 66, 68, 71, 73, 76, 78, 80, 83, 85, 88];
const CH = [[40, [64, 68, 71, 75, 78]], [37, [61, 64, 68, 71, 76]], [45, [61, 64, 69, 73, 76]], [47, [63, 66, 71, 73, 78]]]; // Emaj9, C#m9, A, B
const groove = (b, root, busy) => { const t = b * BEAT; kick(t, b % 2 ? 0.7 : 1); bass(t, root); brush(t + 0.25); if (busy) { tick(t + 0.125, 0.4); tick(t + 0.375, 0.5); brush(t + 0.375, 0.5); } };

// 0 to 3.5 s: the coin; bells over a held chord
pad(0, CH[0][1], 3.6, 1.1); [0, 1, 2, 3, 4, 5, 6].forEach((k) => bell(k * BEAT, CH[0][1][(k * 2) % 5] + 12, 0.55, k % 2 ? 0.4 : -0.4));
// 3.5 s to 22 s: one chord per two bars, busier while the run half plays
for (let b = 7; b < 44; b++) { const [root, notes] = CH[Math.floor((b - 7) / 8) % 4], t = b * BEAT, busy = t >= RUN[0] && t < RUN[1]; groove(b, root, busy && b < 43); if ((b - 7) % 8 === 0) pad(t, notes, 4.1, busy ? 0.6 : 0.9); if (!busy && b % 2 === 0) bell(t, notes[(b / 2) % 5] + 12, 0.35, 0.3); }
CUTS.forEach((t) => { swell(t); for (let k = 0; k < 12; k++) tick(t + k * 0.016, 0.5 + k * 0.04); });
for (let k = 0; k < 6; k++) mallet(EPOCH[0] + ((EPOCH[1] - EPOCH[0]) * k) / 5, SCALE[k] + 12, 0.7, (k / 5 - 0.5) * 0.8);
bell(EPOCH[1], 83, 0.9, -0.3, 1.4); bell(WHITE, 80, 0.6, 0.4);
NVDA.forEach((t, k) => bell(t, SCALE[4 + k * 2] + 12, 0.8, (k - 1) * 0.5, 1.2)); [76, 80, 83, 88].forEach((m, k) => bell(LAND + k * 0.03, m + 12, 1, k % 2 ? 0.5 : -0.5, 1.8));
JOBS.forEach((t, k) => mallet(t, SCALE[3 + k] + 12, 0.95, Math.sin(k * 1.7) * 0.5));
bell(CHECK, 83, 0.8); bell(CREDIT, 88, 1, -0.2, 1.4); bell(CREDIT + 0.05, 92, 0.6, 0.3, 1.2);
[76, 80, 83].forEach((m, k) => bell(SPLIT[0] + k * 0.04, m + 12, 1, -0.5, 1.6)); [3, 5, 7].forEach((i, k) => mallet(SPLIT[1] + k * 0.08, SCALE[i] + 12, 0.9, 0.5));
// 22 s: the end card, one chord held out
kick(22); bass(22, 40, 2.4, 0.9); pad(22, [...CH[0][1], 83], 3, 1.3); [0, 1, 2, 3].forEach((k) => bell(22 + k * BEAT, CH[0][1][k] + 12, 0.5));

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
writeFileSync(new URL("lumeo-hold-run.wav", dir), pcm);
console.log("lumeo-hold-run.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
