// Two original 15 s tracks, synthesized here so they are ours. "Lid" (RealMazeFilm.tsx): a music box in G minor at 120 BPM
// over a round bass; the box's notes climb as the line finds its way, the solve ends on a chime, and every cut is a brass
// lid: a ringing slide and a clack as it shuts. "Taut" (RealThreadFilm.tsx): plucked strings in A major at 112 BPM; the
// thread's chords are a harp figure, each tap of the winding mode is a struck nail, and every cut is a string swept past.
// Timings come from the takes, as the films read them. Run: node scripts/real-maze-thread-music.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const json = (n) => JSON.parse(readFileSync(new URL(`../src/real-${n}-takes.json`, import.meta.url), "utf8"));
const SR = 44100, LEN = 15 * SR, sec = (f) => f / 30, hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let L, R, sL, sR, seed;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; R[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };
const sin = (f, x) => Math.sin(2 * Math.PI * f * x);

const pad = (t, notes, len, v = 1, open = 0.05) => notes.forEach((m, k) => { const f = hz(m) * (k % 2 ? 1.003 : 0.997); let lp = 0, ph = 0; each(t, len, (i, x) => { ph = (ph + f / SR) % 1; lp += open * (ph * 2 - 1 - lp); const s = lp * Math.min(1, x / 0.3) * Math.min(1, (len - x) / 0.5) * 0.055 * v, pan = (k / Math.max(1, notes.length - 1)) * 0.8 - 0.4; add(i, s * (1 - pan), s * (1 + pan), 0.5); }); });
const bass = (t, m, v = 1, len = 0.3) => { const f = hz(m); let lp = 0; each(t, len, (i, x) => { lp += 0.2 * (sin(f, x) + 0.3 * sin(f * 3, x) + 0.12 * sin(f * 5, x) - lp); const s = lp * Math.exp(-x * (2.2 / len)) * Math.min(1, x * 300) * Math.min(1, (len - x) * 60) * 0.26 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (46 + 105 * Math.exp(-x * 42)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.7) * Math.exp(-x * 11) * 0.34 * v; add(i, s, s); }); };
const hat = (t, v = 1, pan = 0) => { let p = 0; each(t, 0.04, (i, x) => { const w = rnd(), s = (w - p) * Math.exp(-x * 130) * 0.03 * v; p = w; add(i, s * (1 - pan), s * (1 + pan), 0.1); }); };
const clap = (t, v = 1) => { let lp = 0; each(t, 0.18, (i, x) => { const w = rnd(); lp += 0.42 * (w - lp); const s = (w - lp) * (x < 0.03 && Math.floor(x / 0.01) % 2 ? 0.6 : 1) * Math.exp(-x * 24) * 0.09 * v; add(i, s, s, 0.4); }); };
/** A music box tooth: a short bright tine with two off-pitch partials. */
const tine = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 1.3, (i, x) => { const s = (sin(f, x) * Math.exp(-x * 4.5) + 0.4 * sin(f * 2.76, x) * Math.exp(-x * 14) + 0.16 * sin(f * 5.4, x) * Math.exp(-x * 34)) * Math.min(1, x * 2500) * 0.085 * v; add(i, s * (1 - pan), s * (1 + pan), 0.45); }); };
/** A plucked string: noise going round a delay the length of the note (Karplus and Strong). */
const pluck = (t, m, v = 1, pan = 0, len = 1.4, soft = 0.5) => { const n = Math.round(SR / hz(m)), buf = new Float32Array(n); let lp = 0; for (let i = 0; i < n; i++) { lp += soft * (rnd() - lp); buf[i] = lp; } let j = 0; each(t, len, (i, x) => { const a = buf[j], b = buf[(j + 1) % n]; buf[j] = (a + b) * 0.4985; j = (j + 1) % n; const s = a * Math.min(1, (len - x) * 20) * 0.3 * v; add(i, s * (1 - pan), s * (1 + pan), 0.35); }); };
/** The brass lid: a metal slide rising to the moment it shuts, a clack, and a slide away. */
const lid = (t) => { let lp = 0; each(t - 0.3, 0.66, (i, x) => { const k = x < 0.3 ? x / 0.3 : 1 - (x - 0.3) / 0.36; lp += (0.12 + 0.5 * k) * (rnd() - lp); const s = (lp * 0.13 + (sin(1870 + 300 * k, x) + sin(2790 + 420 * k, x)) * 0.008) * k * k, pan = 0.6 - x * 1.8; add(i, s * (1 - pan), s * (1 + pan), 0.3); }); each(t, 0.5, (i, x) => { const s = (rnd() * Math.exp(-x * 130) * 0.2 + sin(142, x) * Math.exp(-x * 22) * 0.3 + (sin(1240, x) + 0.7 * sin(2213, x) + 0.5 * sin(3391, x)) * Math.exp(-x * 11) * 0.03); add(i, s, s, 0.4); }); };
/** A nail tapped with a small hammer. */
const tap = (t, v = 1) => each(t, 0.16, (i, x) => { const s = (rnd() * Math.exp(-x * 420) * 0.5 + (sin(2630, x) + 0.6 * sin(4110, x)) * Math.exp(-x * 42) * 0.5 + sin(210, x) * Math.exp(-x * 50)) * 0.11 * v; add(i, s, s, 0.25); });
/** The thread swept past: a run over the strings under a short breath of air. */
const sweep = (t, notes) => { let lp = 0; each(t, 0.55, (i, x) => { const k = Math.sin((Math.PI * x) / 0.55); lp += (0.1 + 0.4 * k) * (rnd() - lp); const s = lp * k * k * 0.12, pan = x * 2.6 - 0.7; add(i, s * (1 - pan), s * (1 + pan), 0.2); }); notes.forEach((m, k) => pluck(t + 0.05 + k * 0.036, m, 0.55, (k / notes.length) * 1.2 - 0.6, 1.1, 0.8)); };

function start(s) { [L, R, sL, sR] = Array.from({ length: 4 }, () => new Float32Array(LEN)); seed = s; }
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.5 + lp * 0.5; buf[j] = src[i] + lp * 0.82; j = (j + 1) % n; out[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
  return out;
};
function finish(name) {
  const vl = verb(sL, 0), vr = verb(sR, 23);
  let peak = 0, rms = 0;
  for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / at(0.9), i / at(0.004)); L[i] = Math.tanh((L[i] + vl[i] * 0.45) * 1.5) * fade; R[i] = Math.tanh((R[i] + vr[i] * 0.45) * 1.5) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
  const gain = 0.89 / peak, pcm = Buffer.alloc(44 + LEN * 4);
  pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
  for (let i = 0; i < LEN; i++) { const l = L[i] * gain, r = R[i] * gain; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
  const dir = new URL("../public/audio/", import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(name, dir), pcm);
  console.log(name, "15 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
}

// ---- "Lid", 120 BPM in G minor. Cuts and speeds as in RealMazeFilm.tsx
{
  start(41);
  const T = json("maze"), CUTS = [92, 200, 362].map(sec), B = 0.5, SOLVED = sec(200 + 86 + 6 / 1.6);
  const make = (k) => sec(92 + (T["maze-make"][k] + 8 - (T["maze-make"].medium - 6)) / 0.95);
  const CH = [[43, [67, 70, 74, 77, 79, 82]], [39, [67, 70, 75, 79, 82, 87]], [46, [65, 70, 74, 77, 82, 86]], [41, [65, 69, 72, 77, 81, 84]]]; // Gm7, Eb, Bb, F
  pad(0, [55, 62, 67, 70], 3.4, 0.9, 0.03);
  [0, 2, 4, 1, 3, 5, 4, 5, 3, 4, 5].forEach((k, i) => tine(0.1 + i * B * 0.5, CH[0][1][k], 0.7 + i * 0.03, i % 2 ? 0.3 : -0.3));
  for (let b = 6; b < 24; b++) {
    const t = b * B, [root, n] = CH[Math.floor((b - 6) / 4) % 4];
    kick(t, b % 2 ? 0.65 : 1); if (b % 2) clap(t, 0.7);
    bass(t, root, 0.9); bass(t + B / 2, root + (b % 4 === 3 ? 12 : 0), 0.6, 0.2);
    [1, 2, 3].forEach((q) => hat(t + (q * B) / 4, q === 2 ? 0.9 : 0.35, q % 2 ? 0.3 : -0.2));
    if ((b - 6) % 4 === 0) pad(t, n.slice(0, 4).map((m) => m - 12), B * 4.2, 0.7, 0.045);
    if (b < 13) [0, 2, 1, 4].forEach((k, q) => tine(t + (q * B) / 4, n[(k + b) % 6], q ? 0.4 : 0.65, q % 2 ? 0.35 : -0.35));
  }
  ["medium", "large"].forEach((k, i) => { tine(make(k), 86 + i * 5, 1.1); tine(make(k) + 0.06, 91 + i * 3, 0.8); });
  // the solve: the line climbs two octaves of the scale, a step a sixteenth
  const SCALE = [67, 69, 70, 72, 74, 75, 77, 79], from = CUTS[1] + 0.3, n = Math.floor((SOLVED - from) / (B / 4));
  for (let i = 0; i < n; i++) { const k = Math.floor((i / n) * 13) + [0, 2, 1, 3][i % 4]; tine(from + (i * B) / 4, SCALE[k % 8] + 12 * Math.floor(k / 8), 0.55 + (i / n) * 0.35, Math.sin(i) * 0.4); }
  [70, 74, 79, 82, 86, 91].forEach((m, k) => tine(SOLVED + k * 0.045, m, 1.15, k / 5 - 0.5)); kick(SOLVED, 1.1); pad(SOLVED, [58, 65, 70, 74], 1.9, 0.9, 0.09);
  CUTS.forEach(lid);
  const E = CUTS[2] + 0.06; bass(E, 43, 1, 2.2); pad(E, [55, 62, 67, 70, 74], 2.9, 1, 0.06); [79, 82, 86, 91, 94].forEach((m, k) => tine(E + 0.3 + k * 0.25, m, 0.75, k % 2 ? 0.3 : -0.3));
  finish("lumeo-real-maze.wav");
}

// ---- "Taut", 112 BPM in A major. Cuts and speeds as in RealThreadFilm.tsx
{
  start(97);
  const T = json("thread"), CUTF = [92, 226, 354], CUTS = CUTF.map(sec), B = 60 / 112, DONE = sec(92 + 86), W = T["thread-real"];
  const TAPS = Object.keys(W).filter((k) => k.startsWith("tap")).map((k) => sec(226 + (W[k] - (W.tap0 - 8)) / 1.15)).filter((t) => t < CUTS[2]);
  const CH = [[45, [57, 61, 64, 69, 71, 76]], [42, [54, 61, 66, 69, 73, 76]], [38, [57, 62, 66, 69, 73, 78]], [40, [56, 59, 64, 68, 71, 76]]]; // Aadd9, F#m7, Dmaj7, E
  pad(0, [57, 64, 69, 73], 3.4, 0.7, 0.03);
  for (let i = 0; i < 12; i++) pluck(0.06 + (i * B) / 2, CH[0][1][[0, 3, 1, 4, 2, 5][i % 6]] + (i > 5 ? 12 : 0), 0.75, i % 2 ? 0.35 : -0.35);
  const b0 = 6, b1 = Math.floor(CUTS[2] / B);
  for (let b = b0; b <= b1; b++) {
    const t = b * B, [root, n] = CH[Math.floor((b - b0) / 4) % 4];
    if (t > CUTS[2] - 0.2) break;
    kick(t, b % 2 ? 0.55 : 0.95); if (b % 2) clap(t, 0.5);
    bass(t, root, 0.9, 0.42); hat(t + B / 2, 0.8, 0.2); hat(t + B / 4, 0.25, -0.2); hat(t + (3 * B) / 4, 0.25, 0.1);
    if ((b - b0) % 4 === 0) pad(t, n.slice(0, 4), B * 4.2, 0.5, 0.04);
    const run = t < DONE; // while the board winds, the harp runs in sixteenths; after, in eighths
    for (let q = 0; q < (run ? 4 : 2); q++) pluck(t + q * B * (run ? 0.25 : 0.5), n[(b * 3 + q * 2) % 6] + (q % 2 ? 12 : 0), q ? 0.5 : 0.8, q % 2 ? 0.4 : -0.4, 1.1);
  }
  [69, 73, 76, 81, 85, 88].forEach((m, k) => pluck(DONE + k * 0.05, m, 0.9, k / 5 - 0.5, 2));
  TAPS.forEach((t, k) => { tap(t, 1.1); pluck(t + 0.01, [81, 85, 88, 83, 85, 90, 88, 85, 93][k % 9], 0.55, 0, 0.8); });
  CUTS.forEach((t) => sweep(t, [57, 61, 64, 69, 73, 76, 81, 85, 88, 93]));
  const E = CUTS[2] + 0.5; bass(E, 45, 1, 2.2); kick(E, 0.9); pad(E, [57, 64, 69, 73, 76], 2.5, 0.8, 0.06); [69, 73, 76, 81, 88].forEach((m, k) => pluck(E + k * 0.14, m, 0.95, k / 4 - 0.5, 2.3));
  finish("lumeo-real-thread.wav");
}
