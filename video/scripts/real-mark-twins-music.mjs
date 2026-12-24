// Two original 15 s tracks, synthesized here so they are ours. "Safelight" for the Invisible mark film (RealMarkFilm.tsx):
// 96 BPM in C minor, a slow round bass, a brushed beat, a darkroom timer ticking, water drops, and paper lifted out of
// the bath on every cut. "Platform nine" for the Look-alike domains film (RealTwinsFilm.tsx): 120 BPM in F major, a
// light walking bass, a two-note hall chime, and split flaps rattling on every cut and as the rows turn.
// Run: node scripts/real-mark-twins-music.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, LEN = 15 * SR, FPS = 30, sec = (f) => f / FPS, hz = (m) => 440 * 2 ** ((m - 69) / 12);
let L, R, S, seed;
const start = () => { L = new Float32Array(LEN); R = new Float32Array(LEN); S = new Float32Array(LEN); seed = 91; };
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const each = (t, dur, fn, pan = 0, send = 0.2) => { const n0 = Math.round(t * SR), n = Math.round(dur * SR); for (let i = 0; i < n; i++) { const k = n0 + i; if (k < 0) continue; if (k >= LEN) break; const s = fn(i / SR); L[k] += s * (1 - pan); R[k] += s * (1 + pan); S[k] += s * send; } };
const sin = (f, x) => Math.sin(2 * Math.PI * f * x);

const pad = (t, notes, len, v = 1) => notes.forEach((m, k) => { const f = hz(m); let lp = 0; each(t, len, (x) => { const saw = ((f * (1 + 0.002 * (k % 2)) * x) % 1) * 2 - 1; lp += 0.045 * (saw - lp); return lp * Math.min(1, x / 0.4) * Math.min(1, (len - x) / 0.5) * 0.07 * v; }, (k / Math.max(1, notes.length - 1) - 0.5) * 0.7, 0.6); });
const bass = (t, m, len, v = 1) => { const f = hz(m); each(t, len, (x) => (sin(f, x) + 0.35 * sin(f * 2, x) + 0.12 * sin(f * 3, x)) * Math.exp(-x * (2.2 / len)) * Math.min(1, x * 200) * Math.min(1, (len - x) / 0.03) * 0.2 * v, 0, 0.05); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (x) => { ph += (44 + 95 * Math.exp(-x * 38)) / SR; return Math.sin(2 * Math.PI * ph) * Math.exp(-x * 12) * 0.42 * v; }, 0, 0.05); };
const brush = (t, v = 1, d = 24) => { let lp = 0; each(t, 0.2, (x) => { const w = rnd(); lp += 0.4 * (w - lp); return (w - lp) * Math.exp(-x * d) * Math.min(1, x * 300) * 0.08 * v; }, 0.12, 0.35); };
const tick = (t, v = 1, pan = -0.35) => each(t, 0.05, (x) => (sin(3100, x) * 0.5 + sin(4700, x) * 0.3 + rnd() * 0.3) * Math.exp(-x * 190) * 0.09 * v, pan, 0.3);
const drop = (t, m, v = 1, pan = 0) => { let ph = 0; const f = hz(m); each(t, 0.35, (x) => { ph += (f * (1 + 0.5 * Math.min(1, x / 0.05))) / SR; return Math.sin(2 * Math.PI * ph) * Math.exp(-x * 17) * Math.min(1, x * 900) * 0.13 * v; }, pan, 0.8); };
const keys = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 1.1, (x) => (sin(f, x + 0.0006 * Math.sin(2 * Math.PI * 5 * x)) + 0.3 * sin(2 * f, x) * Math.exp(-x * 6) + 0.1 * sin(7 * f, x) * Math.exp(-x * 30)) * Math.exp(-x * 3.6) * Math.min(1, x * 500) * 0.085 * v, pan, 0.55); };
/** Paper lifted out of a bath: a wet sheet's flap, then its drips. */
const liftOut = (t) => { let lp = 0, hp = 0; each(t, 0.5, (x) => { const c = 0.1 + 0.5 * Math.sin(Math.min(1, x / 0.45) * Math.PI); lp += c * (rnd() - lp); hp += 0.08 * (lp - hp); return (lp - hp) * Math.sin(Math.min(1, x / 0.5) * Math.PI) * 0.34; }, 0, 0.4); [0.36, 0.47, 0.6].forEach((d, k) => drop(t + d, 84 - k * 5, 0.6, k * 0.3 - 0.3)); };
/** One flap falling: a dry clack with a small thud. */
const flap = (t, v = 1, pan = 0) => { let lp = 0; each(t, 0.045, (x) => { const w = rnd(); lp += 0.55 * (w - lp); return ((w - lp) * 0.6 * Math.exp(-x * 210) + lp * 0.5 * Math.exp(-x * 120) + sin(310, x) * 0.35 * Math.exp(-x * 90)) * 0.2 * v; }, pan, 0.25); };
const rattle = (t, dur, n, v = 1) => { for (let i = 0; i < n; i++) flap(t + (dur * i) / n + (rnd() * dur) / n / 3, v * (0.5 + 0.5 * Math.abs(rnd())), rnd() * 0.7); };
const chime = (t, m, v = 1) => each(t, 2.2, (x) => (sin(hz(m), x) + 0.4 * sin(hz(m) * 2.01, x) * Math.exp(-x * 3) + 0.2 * sin(hz(m) * 3.9, x) * Math.exp(-x * 8)) * Math.exp(-x * 2.2) * Math.min(1, x * 400) * 0.1 * v, 0, 0.8);

function save(name, drive = 1.4) {
  const verb = (tune) => {
    const out = new Float32Array(LEN);
    for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.55 + lp * 0.45; buf[j] = S[i] + lp * 0.83; j = (j + 1) % n; out[i] += y * 0.25; } }
    for (const d0 of [556, 441]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
    return out;
  };
  const vl = verb(0), vr = verb(23), pcm = Buffer.alloc(44 + LEN * 4);
  let peak = 0;
  for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / (0.9 * SR), i / 200); L[i] = Math.tanh((L[i] + vl[i] * 0.45) * drive) * fade; R[i] = Math.tanh((R[i] + vr[i] * 0.45) * drive) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
  pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
  let rms = 0;
  for (let i = 0; i < LEN; i++) { const l = (L[i] * 0.89) / peak, r = (R[i] * 0.89) / peak; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
  const dir = new URL("../public/audio/", import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(name, dir), pcm);
  console.log(name, "15.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
}

/* ---------- Safelight ---------- */
{
  start();
  const B = 60 / 96, CUTS = [90, 208, 292, 370].map(sec), CH = [[36, [60, 63, 67, 70]], [32, [60, 63, 68, 72]], [41, [60, 65, 68, 72]], [43, [59, 62, 67, 71]]]; // Cm7, Abmaj, Fm, G
  for (let b = 0; b < 24; b++) {
    const t = b * B, [root, notes] = CH[Math.floor(b / 4) % 4], end = t >= CUTS[3];
    if (b % 4 === 0) pad(t, notes, B * 4.2, 0.9);
    if (!end || b === 20) { bass(t, root, B * 0.95, b % 2 ? 0.65 : 1); if (b % 4 === 3) bass(t + B / 2, root + 7, B * 0.45, 0.6); }
    if (t >= CUTS[0] - 0.01 && !end) { kick(t, b % 2 ? 0 : 1); if (b % 2) brush(t, 1.5, 18); brush(t + B / 2, 0.7, 40); if (b % 4 === 2) kick(t + B * 0.75, 0.6); }
    tick(t, 0.7); tick(t + B / 2, 0.35, 0.35); // the timer
    if (b % 2 === 0) keys(t + B / 2, notes[(b / 2) % 4] + 12, 0.6, 0.2);
  }
  CUTS.forEach((c) => liftOut(c - 0.05));
  drop(sec(208 + 12), 72, 1); for (let k = 0; k < 7; k++) drop(sec(208 + 14 + k * 4.4), 72 + [0, 3, 7, 10, 12, 15, 19][k], 0.75, k * 0.16 - 0.5); // the change developing
  [0, 4, 7, 12].forEach((k, i) => keys(sec(292 + 44) + i * 0.07, 67 + k, 1.1)); // the mark read
  kick(CUTS[3] + 0.05); pad(CUTS[3], [60, 63, 67, 70, 74], 2.7, 1.2); [72, 75, 79, 82].forEach((m, k) => keys(CUTS[3] + 0.3 + (k * B) / 2, m, 0.9));
  save("lumeo-real-mark.wav");
}
/* ---------- Platform nine ---------- */
{
  start();
  const B = 0.5, CUTS = [92, 232, 354].map(sec), CH = [[41, [65, 69, 72, 76]], [38, [65, 69, 72, 74]], [46, [65, 70, 74, 77]], [36, [64, 67, 70, 76]]]; // Fmaj7, Dm7, Bb, C7
  chime(0.15, 77, 1); chime(0.6, 72, 1);
  for (let b = 0; b < 30; b++) {
    const t = b * B, [root, notes] = CH[Math.floor(b / 4) % 4], end = t >= CUTS[2];
    if (b % 4 === 0) pad(t, notes, B * 4.3, 0.75);
    if (!end) { bass(t, root + [0, 4, 7, 9][b % 4], B * 0.9, 0.9); brush(t, b % 2 ? 1.4 : 0.6, b % 2 ? 22 : 40); brush(t + B * 0.66, 0.5, 46); if (t >= CUTS[0]) { kick(t, b % 2 ? 0.45 : 0.9); if (b % 2) notes.slice(1).forEach((m, k) => keys(t + B * 0.66, m, 0.45, k * 0.3 - 0.3)); } }
  }
  rattle(sec(8), 0.75, 16, 0.9); rattle(sec(40), 0.6, 12, 0.8);
  CUTS.forEach((c) => rattle(c - 0.05, 0.5, 26, 1.3));
  rattle(sec(92 + 62), 1.6, 46, 0.55); // the rows on the page
  rattle(sec(232 + 10), 1.9, 60, 0.8); // the big board
  chime(CUTS[2] + 0.15, 77, 1); chime(CUTS[2] + 0.55, 72, 0.9); chime(CUTS[2] + 0.95, 81, 0.8); bass(CUTS[2], 41, 2.4, 1); pad(CUTS[2], [65, 69, 72, 76, 79], 2.8, 1.1);
  save("lumeo-real-twins.wav", 1.3);
}
