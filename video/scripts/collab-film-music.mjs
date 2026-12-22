// "Two Halves", an original 25 s track for the collab film (CollabFilm.tsx), synthesized here so it is ours to use.
// 120 BPM, D minor to F major. Two voices answer each other, one hard left and one hard right, as the two brands do; every
// cut is two halves locking, so each lands on a heavy kick with a metal clunk. The opening is the two voices alone (0 to
// 3 s), the groove comes in with the page (3 s), and on the end card the two voices play the same line together (21.5 s).
// Run: node scripts/collab-film-music.mjs  ->  public/audio/lumeo-collab-film.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.5, LEN = 25 * SR, LOCK = 12 / 30; // CUT in CollabFilm.tsx
const CUTS = [3, 7, 10, 14, 17.5, 21.5]; // scene starts in CollabFilm.tsx
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

const kick = (t, v = 1) => { let ph = 0; each(t, 0.36, (i, x) => { ph += (46 + 130 * Math.exp(-x * 40)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 2) * Math.exp(-x * 8) * 0.42 * v; add(i, s, s); }); };
const hat = (t, v = 1, long = 60, pan = 0) => { let p = 0; each(t, 0.16, (i, x) => { const w = rnd(), s = (w - p) * Math.exp(-x * long) * 0.05 * v; p = w; add(i, s * (1 - pan), s * (1 + pan), 0.08); }); };
const clap = (t, v = 1) => { let lp = 0; each(t, 0.25, (i, x) => { const w = rnd(); lp += 0.35 * (w - lp); const s = (w - lp) * (Math.exp(-x * 22) * 0.6 + ([0, 0.011, 0.022].some((o) => x >= o && x < o + 0.006) ? 0.8 : 0)) * 0.11 * v; add(i, s, s, 0.45); }); };
/** Two plates meeting: a low thud with a ringing metal partial, centered. */
const clunk = (t, v = 1) => each(t, 0.5, (i, x) => { const s = (Math.sin(2 * Math.PI * 92 * x) * Math.exp(-x * 18) * 0.9 + (Math.sin(2 * Math.PI * 1710 * x) * 0.5 + Math.sin(2 * Math.PI * 2633 * x) * 0.35 + Math.sin(2 * Math.PI * 4120 * x) * 0.2) * Math.exp(-x * 11) + rnd() * Math.exp(-x * 300) * 0.6) * 0.12 * v; add(i, s, s, 0.35); });
/** A slide: two noise sweeps from the sides into the middle, as the halves come in. */
const sweep = (t, len, v = 1) => { let la = 0, lb = 0; each(t, len, (i, x) => { const k = x / len; la += (0.02 + 0.3 * k * k) * (rnd() - la); lb += (0.02 + 0.3 * k * k) * (rnd() - lb); const s = k * k * 0.16 * v; add(i, la * s * (1.6 - k * 0.6), lb * s * (0.4 + k * 0.6), 0.2); }); };
const bass = (t, m, len, v = 1) => { let ph = 0, lp = 0; const f = hz(m); each(t, len, (i, x) => { ph = (ph + f / SR) % 1; const env = Math.min(1, x * 300) * Math.min(1, (len - x) / 0.02); lp += (0.04 + 0.2 * Math.exp(-x * 8)) * (ph * 2 - 1 - lp); const s = Math.tanh(Math.sin(2 * Math.PI * ph) + lp) * env * 0.16 * v; add(i, s, s); }); };
/** A plucked voice, panned: -1 is the left brand, 1 the right. */
const pluck = (t, m, pan, v = 1, len = 0.4) => { const f = hz(m); let lp = 0; each(t, len, (i, x) => { const ph = f * x, raw = (2 * (ph % 1) - 1) * 0.6 + Math.sin(2 * Math.PI * ph) * 0.7; lp += (0.05 + 0.4 * Math.exp(-x * 14)) * (raw - lp); const s = lp * Math.min(1, x * 800) * Math.exp(-x * 6) * 0.09 * v; add(i, s * (1 - pan * 0.85), s * (1 + pan * 0.85), 0.3); }); };
const pad = (t, notes, len, v = 1) => notes.forEach((m, k) => { const f = hz(m); each(t, len, (i, x) => { const env = Math.min(1, x / 0.3) * Math.min(1, (len - x) / 0.4); const s = (Math.sin(2 * Math.PI * f * x) + 0.4 * Math.sin(2 * Math.PI * f * 2.003 * x) + 0.2 * Math.sin(2 * Math.PI * f * 3.01 * x)) * env * 0.022 * v; const p = k % 2 ? 0.4 : -0.4; add(i, s * (1 - p), s * (1 + p), 0.5); }); });

const CH = { dm: [38, [62, 65, 69]], bb: [34, [62, 65, 70]], f: [41, [60, 65, 69]], c: [36, [60, 64, 67]] };
const ORDER = [CH.dm, CH.bb, CH.f, CH.c];
/** The call and the answer: the same four notes, left then right a beat later. */
const CALL = [74, 72, 69, 72], ANSWER = [77, 76, 72, 69];
const bar = (b, ch, { drums = true, voices = true } = {}) => {
  for (let k = 0; k < 4; k++) {
    const t = (b + k) * BEAT;
    if (drums) { kick(t, k % 2 ? 0.75 : 1); hat(t + 0.25, 1, 34, 0.2); hat(t + 0.125, 0.45, 60, -0.3); hat(t + 0.375, 0.5, 60, 0.3); if (k % 2) clap(t); }
    bass(t, ch[0], 0.22); bass(t + 0.25, ch[0] + 12, 0.12, 0.7);
    if (voices) { pluck(t, (k < 2 ? CALL : ANSWER)[k * 2 % 4], k < 2 ? -1 : 1); pluck(t + 0.25, (k < 2 ? CALL : ANSWER)[(k * 2 + 1) % 4], k < 2 ? -1 : 1, 0.8); }
  }
};

// 0 to 3 s: the two voices alone, left asks, right answers; the coin lands
pad(0, CH.dm[1], 3.2, 1);
CALL.forEach((m, i) => pluck(i * 0.25, m, -1, 1.1));
ANSWER.forEach((m, i) => pluck(1 + i * 0.25, m, 1, 1.1));
CALL.forEach((m, i) => pluck(2 + i * 0.25, m + 12 * (i === 3), -1, 0.9));
bass(0, 38, 0.6, 0.8); kick(0, 0.7); kick(2.5, 0.6);
// 3 to 21.5 s: the groove, one chord a bar, and a lock on every cut
for (let b = 6; b < 43; b += 4) bar(b, ORDER[((b - 6) / 4) % 4], { voices: b !== 26 });
for (const c of CUTS) { sweep(c - 0.05, LOCK + 0.05); clunk(c + LOCK, 1.2); kick(c + LOCK, 0.9); }
pad(14, CH.f[1], 3.5, 0.8); // the posts rise
// 21.5 to 25 s: both voices play one line together, centered, and out on F
pad(21.5, [...CH.f[1], 72], 3.5, 1.3);
[69, 72, 74, 77, 76, 72, 77].forEach((m, i) => { const t = 21.9 + i * 0.25; pluck(t, m, -0.35, 1); pluck(t, m + 12, 0.35, 0.6); });
bass(21.9, 41, 1.6, 0.9); kick(23.75, 0.8); bass(23.75, 41, 1.2, 0.8); clunk(23.75, 0.8);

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
writeFileSync(new URL("lumeo-collab-film.wav", dir), pcm);
console.log("lumeo-collab-film.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
