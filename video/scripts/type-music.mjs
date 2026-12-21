// "Sorts", an original 25 s track for the brand type film (BrandTypeFilm.tsx), synthesized here so it is ours to use.
// 120 BPM, F minor: a dry kick, a round bass, short organ stabs on the off-beats and the clack of metal type. The opening
// is clacks and a muted bass; the drums come in with the page (4 s), each kit has its own chord (8, 9.5, 11, 12.5 s), the
// sliders push a filter open (14 to 18 s), the save leaves a gap for its click (18 s), and five notes set the last word.
// Run: node scripts/type-music.mjs  ->  public/audio/lumeo-brand-type.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const SAVED = 22; // as in BrandTypeFilm.tsx
const SR = 44100, BEAT = 0.5, LEN = 25 * SR;
const { takes } = JSON.parse(readFileSync(new URL("../src/type-takes.json", import.meta.url), "utf8"));
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 29;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

/** A sort dropped on the bed: a short knock with two metal partials. */
const clack = (t, v = 1, tone = 1, pan = 0) => each(t, 0.09, (i, x) => { const s = (rnd() * Math.exp(-x * 420) * 0.5 + (Math.sin(2 * Math.PI * 2350 * tone * x) * 0.5 + Math.sin(2 * Math.PI * 3870 * tone * x) * 0.3) * Math.exp(-x * 95) + Math.sin(2 * Math.PI * 320 * tone * x) * Math.exp(-x * 70) * 0.8) * 0.1 * v; add(i, s * (1 - pan), s * (1 + pan), 0.18); });
const kick = (t, v = 1) => { let ph = 0; each(t, 0.32, (i, x) => { ph += (48 + 120 * Math.exp(-x * 42)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.9) * Math.exp(-x * 9) * 0.4 * v; add(i, s, s); }); };
const hat = (t, v = 1, long = 60) => { let p = 0; each(t, 0.16, (i, x) => { const w = rnd(), s = (w - p) * Math.exp(-x * long) * 0.05 * v; p = w; add(i, s * 1.1, s * 0.8, 0.08); }); };
const snap = (t, v = 1) => { let lp = 0; each(t, 0.22, (i, x) => { const w = rnd(); lp += 0.3 * (w - lp); const s = (w - lp) * (Math.exp(-x * 28) * 0.6 + ([0, 0.012, 0.023].some((o) => x >= o && x < o + 0.006) ? 0.8 : 0)) * 0.1 * v; add(i, s, s, 0.4); }); };
const bass = (t, m, len, bright = 0.3, v = 1) => { let ph = 0, lp = 0; const f = hz(m); each(t, len, (i, x) => { ph = (ph + f / SR) % 1; const env = Math.min(1, x * 300) * Math.min(1, (len - x) / 0.02) * (0.65 + 0.35 * Math.exp(-x * 9)); const saw = ph * 2 - 1; lp += (0.02 + bright * 0.25 * Math.exp(-x * 7)) * (saw - lp); const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 0.9 + lp * 0.9) * env * 0.17 * v; add(i, s, s); }); };
/** An organ stab: drawbars through a filter that `open` lifts. */
const stab = (t, notes, len = 0.17, v = 1, open = 0.5) => notes.forEach((m, k) => { const f = hz(m), pan = (k / (notes.length - 1 || 1)) * 0.7 - 0.35; let lp = 0; each(t, len + 0.12, (i, x) => { const env = Math.min(1, x * 500) * (x < len ? 1 : Math.exp(-(x - len) * 45)); let s = 0; [1, 2, 3, 4, 6, 8].forEach((h, j) => { s += Math.sin(2 * Math.PI * f * h * x + j) * [1, 0.6, 0.45 * open * 2, 0.3 * open * 2, 0.24 * open * 2, 0.16 * open * 2][j]; }); lp += (0.12 + 0.5 * open) * (s - lp); const o = Math.tanh(lp * 0.8) * env * 0.05 * v; add(i, o * (1 - pan), o * (1 + pan), 0.3); }); });
const bell = (t, m, v = 1, len = 1.6) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x + 1.4 * Math.exp(-x * 7) * Math.sin(2 * Math.PI * f * 3.5 * x)) * Math.exp(-x * 3.2) + 0.3 * Math.sin(2 * Math.PI * f * 2 * x) * Math.exp(-x * 6)) * Math.min(1, x * 900) * 0.1 * v; add(i, s, s, 0.5); }); };
/** Air rising into a cut, and the rush of going through the letter. */
const rush = (t, v = 1) => { let lp = 0, hp = 0; each(t - 0.25, 0.75, (i, x) => { const k = x < 0.42 ? x / 0.42 : Math.max(0, 1 - (x - 0.42) / 0.33); lp += (0.03 + 0.35 * k * k) * (rnd() - lp); hp += 0.02 * (lp - hp); const s = (lp - hp) * k * k * 0.2 * v; add(i, s * (0.7 + k * 0.3), s * (1.3 - k * 0.3), 0.25); }); };

const CH = { fm: [41, [60, 63, 67, 68]], db: [37, [60, 63, 65, 68]], ab: [44, [58, 60, 63, 67]], eb: [39, [58, 62, 65, 67]], bbm: [46, [61, 65, 68, 72]], c: [36, [58, 61, 64, 67]] };
/** One bar's groove from beat `b`: `n` beats, bass on the push. */
const groove = (b, n, [root, notes], { open = 0.4, snare = true, busy = false } = {}) => {
  for (let k = 0; k < n; k++) {
    const t = (b + k) * BEAT;
    kick(t); hat(t + 0.25, 1, 34); hat(t + 0.125, 0.4); hat(t + 0.375, 0.5);
    if (snare && (b + k) % 2 === 1) snap(t);
    bass(t, root, 0.2, open); bass(t + 0.375, root + (k % 2 ? 12 : 0), 0.11, open, 0.9);
    stab(t + 0.25, notes, 0.1, 1, open); if (busy || k % 2) stab(t + 0.375, notes, 0.05, 0.7, open);
  }
};

// 0 to 4 s: the same clack, over and over; the copies hop on beats 2 to 6
for (let k = 0; k < 16; k++) clack(k * 0.25, k % 2 ? 0.45 : 1, 1, k % 2 ? 0.3 : -0.3);
[0, 2, 3, 4, 5, 6].forEach((b) => { kick(b * BEAT, b ? 0.6 : 0.85); bass(b * BEAT, 41, 0.16, 0.05, 0.8); });
stab(0, CH.fm[1], 0.5, 0.8, 0.15);
bell(3, 72, 0.5); bell(3.25, 75, 0.5); bell(3.5, 79, 0.6);
// 4 to 8 s: the page; a clack for each letter typed
const { type, typed } = takes.write;
for (let i = 0; i < 9; i++) clack(4 + (4 + (i * (typed - type)) / 9) / 30, 1.25, 1.12 + (i % 3) * 0.05, i % 2 ? 0.25 : -0.25);
groove(8, 4, CH.fm); groove(12, 4, CH.db);
bell(13 * BEAT - 0.02, 79, 0.7); // the reason comes up
// 8 to 14 s: a chord for each kit
[[16, CH.ab, 80], [19, CH.eb, 79], [22, CH.bbm, 82], [25, CH.c, 84]].forEach(([b, c, top]) => { groove(b, 3, c, { open: 0.55, busy: true }); stab(b * BEAT, c[1], 0.32, 1.25, 0.8); bell(b * BEAT + 0.1, top, 0.55, 1); });
// 14 to 18 s: the sliders open the filter
for (let k = 0; k < 4; k++) groove(28 + k * 2, 2, k % 2 ? CH.db : CH.fm, { open: 0.15 + k * 0.28, busy: k > 1 });
for (const [t0, lo, hi] of [[14.2, 48, 60], [16.2, 55, 72]]) { let ph = 0, lp = 0; each(t0, 1.75, (i, x) => { const k = x / 1.75; ph = (ph + hz(lo + (hi - lo) * k * k * (3 - 2 * k)) / SR) % 1; lp += (0.03 + 0.22 * k) * (ph * 2 - 1 - lp); const s = lp * Math.min(1, x * 20) * Math.min(1, (1.75 - x) * 12) * 0.075; add(i, s * (1 - k * 0.6), s * (1 + k * 0.6), 0.4); }); }
// 18 to 20 s: a name and a press; the film cuts the take in SAVED frames late
for (let i = 0; i < 10; i++) { const t = 18 + (takes.save.type - SAVED + (i * 26) / 10) / 30; if (t >= 18) clack(t, 1.1, 1.2 + (i % 2) * 0.06, i % 2 ? 0.2 : -0.2); }
kick(18, 0.9); bass(18, 41, 0.4, 0.1); hat(18.5); hat(19);
{ const t = 18 + (takes.save.press - SAVED) / 30; clack(t, 2.2, 0.62); kick(t, 0.8); const g = 18 + (takes.save.file - SAVED) / 30; bell(g, 77, 1); bell(g + 0.09, 84, 0.9); }
// 20 to 22 s: the file at work, a clack for every other letter it sets
for (let i = 0; i < 20; i++) clack(20 + (6 + (i * 2) / 1.35) / 30, 0.8, 1.05 + (i % 4) * 0.04, i % 2 ? 0.3 : -0.3);
groove(40, 2, CH.db, { open: 0.6, busy: true }); groove(42, 2, CH.eb, { open: 0.75, busy: true });
// 22 to 25 s: five letters, five notes, and out on F minor
kick(22); stab(22, CH.fm[1], 0.3, 1.2, 0.7); bass(22, 41, 0.45, 0.4);
[65, 68, 72, 75, 79].forEach((m, i) => { const t = 22 + (12 + i * 4) / 30; bell(t, m, 0.9, 2.2); clack(t, 1.3, 0.8 + i * 0.05); });
kick(23); bass(23, 41, 0.9, 0.3); stab(23, [...CH.fm[1], 72], 0.9, 1.1, 0.5); snap(23); kick(23.5, 0.8); kick(24, 0.6); bass(24, 41, 0.8, 0.1, 0.8);
[4, 8, 9.5, 11, 12.5, 14, 18, 20, 22].forEach((t) => rush(t, 1));

/* ---------- a short room on the send ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.6 + lp * 0.4; buf[j] = src[i] + lp * 0.76; j = (j + 1) % n; out[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
  return out;
};
const vl = verb(sL, 0), vr = verb(sR, 23);
let peak = 0;
for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / at(0.9), i / at(0.004)); L[i] = Math.tanh((L[i] + vl[i] * 0.4) * 1.5) * fade; Rr[i] = Math.tanh((Rr[i] + vr[i] * 0.4) * 1.5) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); }
const gain = 0.89 / peak, pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
let rms = 0;
for (let i = 0; i < LEN; i++) { const l = L[i] * gain, r = Rr[i] * gain; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("lumeo-brand-type.wav", dir), pcm);
console.log("lumeo-brand-type.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
