// "Hour hand", an original 25 s track for the node rewards film (NodeRewardsFilm.tsx), synthesized here so it is ours to use.
// 120 BPM in A minor: a clock that ticks every beat while the hour runs, a round low bass, a soft kick and a brushed hat.
// Each verified job that lands on the dial is a short marimba note climbing the scale; the disputed one is a low thud;
// the hour closing is a bright chord; the receipts folding into one root are a rising run; each job's draw is a quick
// roll of blips that stops on one note; the credit is a bell and the claim a click into a chord. Each sweep cut gets a
// low swell. The end card settles on one held chord.
// Run: node scripts/node-rewards-music.mjs  ->  public/audio/lumeo-node-rewards.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30;
// timings as in NodeRewardsFilm.tsx: the stage starts at 105; entries land at 12 + 14k (the sixth is disputed at 150),
// the hour closes at 245, the panels cut at 255, 375 and 480; the tree grows at 265-313, draws settle at 319 + 5k,
// jobs reach the wallet at 409 + 10k, the minimum check at 445, the credit at 461, the claim at 515.
const STAGE = 105, at30 = (f) => (STAGE + f) / FPS, CUTS = [105, 660].map((f) => f / FPS);
const ENTRIES = Array.from({ length: 16 }, (_, k) => at30(12 + k * 14)), DISPUTE = at30(150), CLOSE = at30(245);
const PANELS = [255, 375, 480].map(at30), TREE = [265, 277, 289].map(at30), DRAWS = Array.from({ length: 8 }, (_, k) => at30(255 + 64 + k * 5));
const JOBS = [0, 1, 2, 3].map((k) => at30(375 + 34 + k * 10)), CHECK = at30(375 + 70), CREDIT = at30(375 + 86), CLAIM = at30(480 + 34);
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 41;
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
/** A cut: a low swell under the sweeping hand. */
const swell = (t) => { rise(t + 0.3, 0.55, 0.8); bass(t + 0.5, 38, 0.8, 0.9); };

/** A marimba note: a sine with a quick wooden overtone. */
const mallet = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 0.5, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 7) + 0.35 * Math.sin(2 * Math.PI * f * 4 * x) * Math.exp(-x * 30)) * Math.min(1, x * 2500) * 0.08 * v; add(i, s * (1 - pan), s * (1 + pan), 0.35); }); };
const thud = (t) => { let ph = 0; each(t, 0.4, (i, x) => { ph += (70 - 30 * Math.min(1, x * 4)) / SR; const s = Math.sin(2 * Math.PI * ph) * Math.exp(-x * 9) * 0.3; add(i, s, s, 0.2); }); };
const blip = (t, m, v = 1) => { const f = hz(m); each(t, 0.06, (i, x) => { const s = Math.sign(Math.sin(2 * Math.PI * f * x)) * Math.exp(-x * 60) * 0.018 * v; add(i, s, s, 0.2); }); };

const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];
const CH = [[45, [57, 60, 64, 67, 71]], [41, [57, 60, 64, 65, 69]], [43, [55, 59, 62, 67, 71]], [40, [56, 59, 62, 64, 68]]]; // Am9, Fmaj7, G, E7
const groove = (b, root, full = true) => { const t = b * BEAT; kick(t, b % 2 ? 0.7 : 1); bass(t, root); if (full) { brush(t + 0.25); brush(t + 0.375, 0.5); } };

// 0 to 3.5 s: the coin; bells over a held chord, the ring ticking round
pad(0, CH[0][1], 3.6, 1.1); [0, 1, 2, 3, 4, 5, 6].forEach((k) => { bell(k * BEAT, CH[0][1][(k * 2) % 5] + 12, 0.55, k % 2 ? 0.4 : -0.4); tick(k * BEAT + 0.25, 0.6); });
// 3.5 s to 22 s: one chord per two bars under the stage, the clock ticking every beat while the hour runs
for (let b = 7; b < 44; b++) { const [root, notes] = CH[Math.floor((b - 7) / 8) % 4]; groove(b, root, b < 43); if ((b - 7) % 8 === 0) pad(b * BEAT, notes, 4.1, 0.8); if (b * BEAT < CLOSE) tick(b * BEAT, b % 4 === 3 ? 1.2 : 0.8); }
CUTS.forEach(swell); PANELS.forEach((t) => { rise(t + 0.3, 0.5, 0.6); tick(t, 1.2); });
ENTRIES.forEach((t, k) => k !== 5 && mallet(t, SCALE[Math.min(SCALE.length - 1, 2 + Math.floor(k / 2))] + 12, 0.9, Math.sin(k * 1.7) * 0.5));
mallet(ENTRIES[5], 69, 0.7); thud(DISPUTE); thud(DISPUTE + 0.45);
[69, 72, 76, 81].forEach((m, k) => bell(CLOSE + k * 0.03, m + 12, 0.9, k % 2 ? 0.5 : -0.5, 1.6));
TREE.forEach((t, k) => [0, 1, 2].forEach((j) => mallet(t + j * 0.06, SCALE[3 + k * 2 + j] + 12, 0.7, (j - 1) * 0.4)));
DRAWS.forEach((t, k) => { for (let j = 0; j < 6; j++) blip(t - 0.4 + j * 0.065, SCALE[(k * 5 + j * 3) % SCALE.length] + 24, 0.8); mallet(t, SCALE[4 + (k % 6)] + 12, 1, (k / 7 - 0.5) * 0.9); });
JOBS.forEach((t, k) => mallet(t, SCALE[5 + k] + 12, 0.9, 0.3)); bell(CHECK, 81, 0.8); bell(CREDIT, 84, 1, -0.2, 1.4); bell(CREDIT + 0.05, 88, 0.6, 0.3, 1.2);
tick(CLAIM, 1.6); [69, 72, 76, 79].forEach((m, k) => bell(CLAIM + 0.2 + k * 0.04, m + 12, 0.85, k % 2 ? 0.4 : -0.4, 1.4));
// 22 s: the end card, one chord held out
kick(22); bass(22, 45, 2.4, 0.9); pad(22, [...CH[0][1], 76], 3, 1.3); [0, 1, 2, 3].forEach((k) => bell(22 + k * BEAT, CH[0][1][k] + 12, 0.5));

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
writeFileSync(new URL("lumeo-node-rewards.wav", dir), pcm);
console.log("lumeo-node-rewards.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
