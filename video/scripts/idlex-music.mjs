// "Buckets", an original 25 s track for the Lumeo × Idlex film (IdlexFilm.tsx), synthesized here so it is ours to use.
// 120 BPM in A minor: a low filtered pulse bass in eighths, soft mallet arpeggios, a tight kick, rim and shaker. The
// opening is the mallets over a held chord; the beat comes in at the first page shot (3.5 s). Every cut in the film is
// drawn bucket by bucket, so each gets a cascade of small clicks rising in pitch, one per few buckets, into a low hit.
// The pointer gets a soft knock on each step of the job flow; the end card settles on one held chord.
// Run: node scripts/idlex-music.mjs  ->  public/audio/lumeo-idlex.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30;
const takes = JSON.parse(readFileSync(new URL("../src/idlex-takes.json", import.meta.url), "utf8"));
const CUTS = [105, 435, 570, 660].map((f) => f / FPS), HERO = 105 / FPS, WIPE = 14 / FPS; // as in IdlexFilm.tsx
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 77;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

/** A soft mallet: a sine and its fourth partial, a rounded attack. */
const mallet = (t, m, v = 1, pan = 0, len = 0.7) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.3 * Math.sin(2 * Math.PI * f * 4 * x) * Math.exp(-x * 30)) * Math.exp(-x * 5) * Math.min(1, x * 300) * 0.07 * v; add(i, s * (1 - pan), s * (1 + pan), 0.5); }); };
/** A held chord of detuned soft triangles. */
const pad = (t, notes, len, v = 1) => notes.forEach((m, k) => { const f = hz(m), pan = (k / (notes.length - 1 || 1)) * 0.8 - 0.4; each(t, len, (i, x) => { const env = Math.min(1, x / 0.4) * Math.min(1, (len - x) / 0.5), tri = (p) => 2 * Math.abs(2 * (p - Math.floor(p + 0.5))) - 1; const s = (tri(f * x) + tri(f * 1.004 * x)) * env * 0.014 * v; add(i, s * (1 - pan), s * (1 + pan), 0.6); }); });
/** The bass: a pulse through a one-pole filter that closes on each note. */
const bass = (t, m, len = 0.22, v = 1) => { let ph = 0, lp = 0; const f = hz(m); each(t, len, (i, x) => { ph = (ph + f / SR) % 1; const raw = ph < 0.3 ? 1 : -1; lp += (0.02 + 0.2 * Math.exp(-x * 25)) * (raw - lp); const s = lp * Math.min(1, x * 500) * Math.min(1, (len - x) / 0.02) * 0.17 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (42 + 120 * Math.exp(-x * 50)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 2) * Math.exp(-x * 10) * 0.38 * v; add(i, s, s); }); };
const shaker = (t, v = 1) => { let p = 0; each(t, 0.07, (i, x) => { const w = rnd(), s = (w - p) * Math.min(1, x * 200) * Math.exp(-x * 70) * 0.04 * v; p = w; add(i, s * 1.1, s * 0.8, 0.1); }); };
const rim = (t, v = 1) => each(t, 0.06, (i, x) => { const s = (Math.sin(2 * Math.PI * 1700 * x) * 0.6 + rnd() * 0.5) * Math.exp(-x * 120) * 0.09 * v; add(i, s, s, 0.35); });
/** One bucket finishing: a tiny click, its pitch set by how far the render is. */
const click = (t, tone, v = 1, pan = 0) => each(t, 0.03, (i, x) => { const s = Math.sin(2 * Math.PI * (1200 + 1600 * tone) * x) * Math.exp(-x * 260) * 0.05 * v; add(i, s * (1 - pan), s * (1 + pan), 0.2); });
/** A cut: clicks spreading out over the WIPE, rising, then a low hit when the last bucket lands. */
const render = (t) => {
  for (let k = 0; k < 24; k++) click(t + (k / 24) * WIPE, k / 24, 0.6 + 0.4 * (k / 24), Math.sin(k * 2.3) * 0.6);
  kick(t + WIPE, 0.7); bass(t + WIPE, 33, 0.5, 1.2);
};

const CH = [[45, [57, 60, 64, 67, 71]], [41, [57, 60, 64, 65, 69]], [43, [55, 59, 62, 64, 67]], [40, [56, 59, 62, 64, 68]]]; // Am9, Fmaj7, G6, E7
/** Eighth-note mallets up the chord, `n` beats from beat `b`. */
const arp = (b, n, notes, v = 1) => { for (let k = 0; k < n * 2; k++) mallet((b + k / 2) * BEAT, notes[(k * 2) % notes.length] + (k % 4 === 3 ? 12 : 0), (k % 2 ? 0.6 : 0.9) * v, k % 2 ? 0.4 : -0.4); };
const groove = (b, root, full = true) => { const t = b * BEAT; kick(t, b % 2 ? 0.75 : 1); bass(t, root); bass(t + 0.25, root + (b % 4 === 3 ? 7 : 12), 0.2, 0.7); if (full) { shaker(t + 0.125, 0.5); shaker(t + 0.25); shaker(t + 0.375, 0.5); if (b % 2) rim(t); } };

// 0 to 3.5 s: the coin; mallets over a held chord, no drums
pad(0, CH[0][1], 3.6, 1.1); arp(0, 7, CH[0][1], 0.75);
// 3.5 s to 22 s: one chord per two bars, the beat under the page
for (let b = 7; b < 44; b++) { const [root, notes] = CH[Math.floor((b - 7) / 8) % 4]; groove(b, root, b < 43); arp(b, 1, notes, 0.7); if ((b - 7) % 8 === 0) pad(b * BEAT, notes, 4.1, 0.8); }
// the pointer on the job flow: a soft knock on each step
const h = takes.hero;
for (const k of [h.visit, h.step1, h.step2, h.step3, h.step4]) click(HERO + k / FPS, 0.15, 1.8);
CUTS.forEach(render);
// 22 s: the end card, one chord held out
kick(22); bass(22, 33, 2.4, 0.9); pad(22, [...CH[0][1], 76], 3, 1.3); arp(22, 4, CH[0][1], 0.55);

/* ---------- a short room on the send ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.5 + lp * 0.5; buf[j] = src[i] + lp * 0.78; j = (j + 1) % n; out[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
  return out;
};
const vl = verb(sL, 0), vr = verb(sR, 23);
let peak = 0;
for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / at(1.2), i / at(0.004)); L[i] = Math.tanh((L[i] + vl[i] * 0.4) * 1.5) * fade; Rr[i] = Math.tanh((Rr[i] + vr[i] * 0.4) * 1.5) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); }
const gain = 0.89 / peak, pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
let rms = 0;
for (let i = 0; i < LEN; i++) { const l = L[i] * gain, r = Rr[i] * gain; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("lumeo-idlex.wav", dir), pcm);
console.log("lumeo-idlex.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
