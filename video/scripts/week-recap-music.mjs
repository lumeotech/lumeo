// An original track for the build recap (WeekRecap.tsx), synthesized here so it is ours to use: 120 BPM, A minor, 23 s.
// The beat drops out where the film holds its breath (one beat before each cut named in CUTS) and comes back on the cut.
// Run: node scripts/week-recap-music.mjs  ->  public/audio/lumeo-week-recap.wav (16-bit stereo, 44.1 kHz)
// The multichain launch and the brand meta explainer use the same track, shorter: node scripts/week-recap-music.mjs launch|meta
import { mkdirSync, writeFileSync } from "node:fs";

const TRACKS = {
  "lumeo-week-recap": { BEATS: 46, CUTS: [3.5, 5.5, 8.5, 11, 13.5, 16.5, 19.5], END: 19.5 },
  "lumeo-multichain-launch": { BEATS: 31, CUTS: [3, 6.5, 8, 9.5, 11, 13], END: 13 },
  "lumeo-brand-meta": { BEATS: 30, CUTS: [2.5, 5.5, 8, 10.5, 13], END: 13 },
};
const NAME = { launch: "lumeo-multichain-launch", meta: "lumeo-brand-meta" }[process.argv[2]] ?? "lumeo-week-recap", { BEATS, CUTS, END } = TRACKS[NAME];
const SR = 44100, BEAT = 0.5, LEN = BEATS * BEAT * SR;
const L = new Float32Array(LEN), R = new Float32Array(LEN), S = new Float32Array(LEN); // S: reverb send
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 14;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
/** Adds a voice: `fn(seconds, index)` for `len` seconds from `t`. */
const play = (t, len, fn, pan = 0, send = 0) => {
  const n0 = Math.round(t * SR), n = Math.round(len * SR);
  for (let i = 0; i < n && n0 + i < LEN; i++) { const v = fn(i / SR, i); L[n0 + i] += v * (1 - pan); R[n0 + i] += v * (1 + pan); S[n0 + i] += v * send; }
};
const CHORDS = [[45, [57, 60, 64, 67, 71]], [41, [57, 60, 64, 65, 69]], [48, [55, 60, 64, 67, 71]], [43, [55, 59, 62, 67, 69]]]; // Am9 Fmaj7 Cmaj7 Gadd9
const chord = (t) => CHORDS[Math.floor(t / 2) % 4];
const breath = (t) => CUTS.some((c) => t >= c - BEAT && t < c - 0.01);

const kick = (t, v = 1) => { let p = 0; play(t, 0.4, (x) => { p += (48 + 120 * Math.exp(-x * 38)) / SR; return Math.tanh(Math.sin(2 * Math.PI * p) * 1.8) * Math.exp(-x * 8) * 0.42 * v; }); };
const hat = (t, v, len = 60) => { let a = 0; play(t, 0.12, (x) => { const w = rnd(), h = w - a; a = w; return h * Math.exp(-x * len) * 0.05 * v; }, 0.2, 0.1); };
const clap = (t) => { let lp = 0; play(t, 0.25, (x) => { const w = rnd(); lp += 0.25 * (w - lp); return (w - lp) * ((x % 0.011 < 0.007 && x < 0.03 ? 0.9 : 0) + Math.exp(-x * 24) * 0.6) * 0.13; }, 0, 0.5); };
const bass = (t, m, len) => { let p = 0, lp = 0; play(t, len, (x) => { p = (p + hz(m) / SR) % 1; lp += (0.03 + 0.2 * Math.exp(-x * 14)) * ((p * 2 - 1) - lp); return Math.tanh(lp * 2.4) * Math.min(1, x * 300, (len - x) / 0.02) * 0.2; }); };
const pluck = (t, m, v, pan) => { let a = 0, b = 0, lp = 0; play(t, 0.6, (x) => { a = (a + hz(m) / SR) % 1; b = (b + (hz(m) * 1.006) / SR) % 1; lp += (0.04 + 0.4 * Math.exp(-x * 20)) * ((a < 0.5 ? 1 : -1) + (b * 2 - 1) - lp); return lp * Math.exp(-x * 9) * Math.min(1, x * 500) * 0.055 * v; }, pan, 0.45); };
const stab = (t, notes, len, v, fade = 1.4) => notes.forEach((m, k) => { let a = 0, b = 0, lp = 0; play(t, len, (x) => { a = (a + (hz(m) * 0.997) / SR) % 1; b = (b + (hz(m) * 1.004) / SR) % 1; lp += (0.03 + 0.25 * Math.exp(-x * 4 * fade)) * (a + b - 1 - lp); return lp * Math.min(1, x * 120, (len - x) / 0.08) * Math.exp(-x * fade) * 0.07 * v; }, k / 5 - 0.4, 0.5); });
const rise = (end, len, v) => { let lp = 0; play(end - len, len, (x) => { const k = x / len; lp += (0.02 + 0.6 * k * k) * (rnd() - lp); return lp * k * k * v; }, 0, 0.3); };

for (let i = 0; i < END / BEAT; i++) {
  const t = i * BEAT, [root, notes] = chord(t), quiet = breath(t), intro = t < 1.5;
  if (!quiet) {
    kick(t);
    if (!intro) { hat(t + BEAT / 2, 1.1, 34); hat(t + BEAT / 4, 0.5); hat(t + BEAT * 0.75, 0.6); }
    if (!intro && i % 2) clap(t);
    if (!intro) { bass(t, root - 12, 0.18); bass(t + BEAT * 0.5, root, 0.12); bass(t + BEAT * 0.75, root - 12, 0.1); }
  }
  for (let s = 0; s < 4; s++) if (!quiet || s < 1) pluck(t + (s * BEAT) / 4, notes[[0, 2, 4, 1, 3, 2, 4, 3][(i * 4 + s) % 8]] + 12, s % 2 ? 0.6 : 1, s % 2 ? 0.45 : -0.45);
  if (t % 2 === 0) stab(t, notes, 1.1, 0.9);
}
for (const c of CUTS) { rise(c, c === CUTS[0] || c === END ? 1.5 : 0.5, 0.2); if (c < END) stab(c, chord(c)[1], 0.5, 1); }
// The last chord: the coin lands, the name stands.
kick(END); stab(END, [45, 57, 60, 64, 67, 72], 3.5, 1.7, 0.45); kick(END + 1, 0.6);
[0, 1, 2, 3, 4, 5, 6].forEach((k) => pluck(END + 0.25 + k * 0.25, [69, 72, 76, 79, 83, 84, 88][k], 0.9, k % 2 ? 0.4 : -0.4));

// reverb: four combs and two all-passes (Schroeder), a little different on each side
const verb = (tune) => {
  const out = new Float32Array(LEN);
  for (const d of [1557, 1617, 1491, 1422]) { const b = new Float32Array(d + tune); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = b[j]; lp = y * 0.7 + lp * 0.3; b[j] = S[i] + lp * 0.8; j = (j + 1) % b.length; out[i] += y * 0.25; } }
  for (const d of [556, 441]) { const b = new Float32Array(d + tune); let j = 0; for (let i = 0; i < LEN; i++) { const y = b[j], x = out[i]; b[j] = x + y * 0.5; out[i] = y - x * 0.5; j = (j + 1) % b.length; } }
  return out;
};
const wet = [verb(0), verb(23)];
let peak = 0;
[L, R].forEach((ch, c) => { for (let i = 0; i < LEN; i++) { ch[i] = Math.tanh((ch[i] + wet[c][i] * 0.35) * 1.4) * Math.min(1, (LEN - i) / (SR * 0.8)); peak = Math.max(peak, Math.abs(ch[i])); } });
const pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22);
pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
for (let i = 0; i < LEN; i++) { pcm.writeInt16LE(Math.round((L[i] / peak) * 0.89 * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round((R[i] / peak) * 0.89 * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL(`${NAME}.wav`, dir), pcm);
console.log(`${NAME}.wav: ${LEN / SR} s, peak ${peak.toFixed(2)}`);
