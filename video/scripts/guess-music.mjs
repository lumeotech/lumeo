// "Flap hall", an original 25 s track for the logo guess film (GuessFilm.tsx), synthesized here so it is ours to use.
// 120 BPM, D major: a soft kick, a plucked bass, glassy chords, and the rattle of split flaps on every cut and on the
// board's waves. Each miss on the page gets a low two-note "not that one" on the page's own clock, the right name a
// bright chord, the copy a click, and the end board lands on D as its flaps settle.
// Run: node scripts/guess-music.mjs  ->  public/audio/lumeo-guess.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

// as in GuessFilm.tsx: where each scene starts (frames), where it cuts its take in and how fast it plays
const START = { open: 0, board: 120, wrong: 180, right: 360, result: 465, hub: 540, end: 615 };
const CUTS = { wrong: { from: 50, rate: 1.6 }, right: { from: 360, rate: 1.4 }, result: { from: 0, rate: 1 } };
const SR = 44100, BEAT = 0.5, LEN = 25 * SR;
const { takes } = JSON.parse(readFileSync(new URL("../src/guess-takes.json", import.meta.url), "utf8"));
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR), sec = (f) => f / 30;
/** When frame `f` of a take plays in the film. */
const take = (k, f) => sec(START[k] + (f - CUTS[k].from) / CUTS[k].rate);
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (50 + 110 * Math.exp(-x * 40)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.6) * Math.exp(-x * 10) * 0.36 * v; add(i, s, s); }); };
const hat = (t, v = 1, long = 70) => { let p = 0; each(t, 0.12, (i, x) => { const w = rnd(), s = (w - p) * Math.exp(-x * long) * 0.045 * v; p = w; add(i, s * 0.8, s * 1.1, 0.1); }); };
const clap = (t, v = 1) => { let lp = 0; each(t, 0.2, (i, x) => { const w = rnd(); lp += 0.35 * (w - lp); const s = (w - lp) * (Math.exp(-x * 30) * 0.5 + ([0, 0.01, 0.021].some((o) => x >= o && x < o + 0.005) ? 0.7 : 0)) * 0.09 * v; add(i, s, s, 0.45); }); };
const bass = (t, m, len, v = 1) => { let ph = 0; const f = hz(m); each(t, len, (i, x) => { ph = (ph + f / SR) % 1; const env = Math.min(1, x * 400) * Math.min(1, (len - x) / 0.02) * (0.55 + 0.45 * Math.exp(-x * 12)); const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.2 + Math.sin(4 * Math.PI * ph) * 0.3 * Math.exp(-x * 14)) * env * 0.17 * v; add(i, s, s); }); };
/** Glass: two inharmonic partials, a bright strike and a long ring. */
const ping = (t, m, v = 1, pan = 0, len = 1.4) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 3.4) + 0.42 * Math.sin(2 * Math.PI * f * 2.76 * x) * Math.exp(-x * 7) + 0.2 * Math.sin(2 * Math.PI * f * 5.4 * x) * Math.exp(-x * 16)) * Math.min(1, x * 1500) * 0.085 * v; add(i, s * (1 - pan), s * (1 + pan), 0.5); }); };
/** A soft electric-piano chord. */
const pad = (t, notes, len = 1.8, v = 1) => notes.forEach((m, k) => { const f = hz(m), pan = (k / (notes.length - 1 || 1)) * 0.6 - 0.3; each(t, len + 0.4, (i, x) => { const env = Math.min(1, x * 80) * (x < len ? 1 : Math.exp(-(x - len) * 10)) * (0.6 + 0.4 * Math.exp(-x * 2)); const s = (Math.sin(2 * Math.PI * f * x + 0.8 * Math.exp(-x * 4) * Math.sin(2 * Math.PI * f * x)) + 0.15 * Math.sin(4 * Math.PI * f * x)) * env * 0.032 * v; add(i, s * (1 - pan), s * (1 + pan), 0.4); }); });
/** A click of the mouse on a button. */
const click = (t, v = 1) => each(t, 0.03, (i, x) => { const s = (rnd() * Math.exp(-x * 600) * 0.6 + Math.sin(2 * Math.PI * 1900 * x) * Math.exp(-x * 220)) * 0.12 * v; add(i, s, s, 0.1); });
/** Air rising into a cut. */
const rise = (t, v = 1) => { let lp = 0, hp = 0; each(t - 0.45, 0.6, (i, x) => { const k = x < 0.45 ? x / 0.45 : Math.max(0, 1 - (x - 0.45) / 0.15); lp += (0.02 + 0.3 * k * k) * (rnd() - lp); hp += 0.02 * (lp - hp); const s = (lp - hp) * k * k * 0.16 * v; add(i, s, s, 0.3); }); };

const CH = { D: [38, [62, 66, 69, 73]], G: [43, [62, 66, 67, 71]], Bm: [35, [62, 66, 69, 71]], A: [33, [61, 64, 69, 71]], Em: [40, [62, 64, 67, 71]] };
const groove = (b, n, [root, notes], { clapOn = true, chord = true } = {}) => {
  if (chord) pad(b * BEAT, notes, n * BEAT - 0.1, 1);
  for (let k = 0; k < n; k++) {
    const t = (b + k) * BEAT;
    kick(t); hat(t + 0.25, 1); hat(t + 0.125, 0.35); hat(t + 0.375, 0.45);
    if (clapOn && (b + k) % 2 === 1) clap(t);
    bass(t, root, 0.22); bass(t + 0.25, root + 12, 0.1, 0.55); bass(t + 0.375, root, 0.1, 0.8);
  }
};

/** Split flaps falling: a run of small clacks, denser in the middle. */
const rattle = (t, dur = 0.45, v = 1) => { for (let x = 0; x < dur; x += 0.022 + Math.abs(rnd()) * 0.02) { const k = Math.sin((x / dur) * Math.PI); click(t + x, (0.18 + 0.32 * k) * v); } };
/** A miss: two low glass notes falling a tone. */
const miss = (t) => { ping(t, 69, 0.7, -0.2, 0.8); ping(t + 0.14, 67, 0.6, 0.2, 0.9); };
const cut = (k) => { const t = START[k] / 30; rise(t, 0.7); rattle(t - 0.24, 0.48); };

// 0 to 4 s: the board in the hall; a wave of flaps on beats 2, 4 and 6
pad(0, CH.D[1], 3.7, 0.8); bass(0, 38, 1.6, 0.6);
[2, 4, 6].forEach((b, k) => { rattle(b * BEAT, 0.55, 0.8); ping(b * BEAT, [81, 78, 74][k], 0.6, k % 2 ? 0.3 : -0.3); });
kick(6 * BEAT, 0.7); kick(7 * BEAT, 0.8); hat(7.5 * BEAT);
// 4 to 6 s: the hidden shape
cut("board"); groove(8, 4, CH.G);
// 6 to 12 s: three misses on the page's own clock
cut("wrong"); groove(12, 4, CH.Bm); groove(16, 4, CH.A); groove(20, 4, CH.Em);
for (const g of ["g1", "g2", "g3"]) { const t = take("wrong", takes.play[g]); click(t, 0.8); miss(t + 0.05); }
// 12 to 15.5 s: the right name
cut("right"); groove(24, 7, CH.D);
{ const t = take("right", takes.play.g4); click(t, 0.8); [74, 78, 81, 86].forEach((m, k) => ping(t + 0.04 + k * 0.07, m, 1.1, k % 2 ? 0.35 : -0.35, 1.8)); pad(t, [...CH.D[1], 78], 1.6, 0.9); }
// 15.5 to 20.5 s: the grid copied, then the Hub page
cut("result"); groove(31, 5, CH.G);
{ const t = take("result", takes.result.copy); click(t); ping(t, 86, 0.7, 0.2); }
cut("hub"); groove(36, 5, CH.Bm);
// 20.5 to 25 s: the end board flips to the grid and the link, out on D
cut("end");
kick(20.5); bass(20.5, 38, 1.2, 0.8); pad(20.5, CH.A[1], 1.4, 0.7);
rattle(20.85, 1.3, 0.7); rattle(22.0, 1.2, 0.8);
kick(22); pad(22, [...CH.D[1], 78], 2.7, 1.2); bass(22, 38, 1.4); clap(22.5); kick(23, 0.7); bass(23, 38, 1.2, 0.7);
[74, 78, 81, 86].forEach((m, k) => ping(22.6 + k * 0.25, m, 0.8, k % 2 ? 0.3 : -0.3, 2));

/* ---------- a short room ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.6 + lp * 0.4; buf[j] = src[i] + lp * 0.8; j = (j + 1) % n; out[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
  return out;
};
const vl = verb(sL, 0), vr = verb(sR, 23);
let peak = 0;
for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / at(0.9), i / at(0.004)); L[i] = Math.tanh((L[i] + vl[i] * 0.45) * 1.5) * fade; Rr[i] = Math.tanh((Rr[i] + vr[i] * 0.45) * 1.5) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); }
const gain = 0.89 / peak, pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
let rms = 0;
for (let i = 0; i < LEN; i++) { const l = L[i] * gain, r = Rr[i] * gain; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("lumeo-guess.wav", dir), pcm);
console.log("lumeo-guess.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
