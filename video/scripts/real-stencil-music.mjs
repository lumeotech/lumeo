// "Bridges", an original 25 s track for the Stencil film (RealStencilFilm.tsx), synthesized here so it is ours.
// 110 BPM in D minor: a round plucked bass, a tight kick and clap, ticking hats and a filtered saw pad. Every cut is a
// blade: a bright metal ring over a fast falling hiss. The typed word is four key ticks; each bridge that pops on the cut
// plan is a marimba note climbing; each width or size picked is a click and a blip; each A4 page that lands is a paper
// flap, and the pages taping into one sheet are a chord; the spray pass on the wall is a can's hiss. The end holds a chord.
// Timings come from ../src/real-stencil-takes.json, as the film reads them. Run: node scripts/real-stencil-music.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const T = JSON.parse(readFileSync(new URL("../src/real-stencil-takes.json", import.meta.url), "utf8"));
const SR = 44100, BEAT = 60 / 110, LEN = 25 * SR, FPS = 30;
const sec = (f) => f / FPS, CUTF = [110, 330, 500, 640], CUTS = CUTF.map(sec);
// as in RealStencilFilm.tsx
const CLICK = 22, MAKE_FROM = T.make.word - 8, MAKE_RATE = 1.09, BR_FROM = T.bridges.thin - 8, BR_RATE = 1.4;
const m = (f) => sec(110 + (f - MAKE_FROM) / MAKE_RATE), b = (f) => sec(330 + (f - BR_FROM) / BR_RATE);
const KEYS = [0, 1, 2, 3].map((k) => m(T.make.word + CLICK + 6 + k * 4.8));
const PLAN = m(T.make.plan + CLICK), POPS = T.make.rings.map((_, i) => PLAN + sec(4 + i * 4));
const PICKS = ["thin", "sturdy", "size"].map((k) => b(T.bridges[k] + CLICK));
const PAGES = Array.from({ length: T.files.pages }, (_, i) => sec(500 + 4 + i * 2.6 + 6)), JOIN = sec(500 + 64);
const SPRAY = sec(640 + 6), END = sec(640);
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 73;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

/** A saw pad through a one-pole low-pass that opens slowly. */
const pad = (t, notes, len, v = 1, open = 0.06) => notes.forEach((m, k) => { const f = hz(m) * (1 + (k % 2 ? 0.003 : -0.003)); let lp = 0, ph = 0; each(t, len, (i, x) => { ph = (ph + f / SR) % 1; const saw = ph * 2 - 1, c = open * (0.6 + 0.4 * Math.min(1, x / 1.5)); lp += c * (saw - lp); const env = Math.min(1, x / 0.35) * Math.min(1, (len - x) / 0.5); const s = lp * env * 0.05 * v; const pan = (k / Math.max(1, notes.length - 1)) * 0.8 - 0.4; add(i, s * (1 - pan), s * (1 + pan), 0.55); }); });
/** The stepper bass: a short square-ish pluck. */
const bass = (t, m, v = 1, len = 0.22) => { const f = hz(m); let lp = 0; each(t, len, (i, x) => { const sq = Math.sin(2 * Math.PI * f * x) + 0.33 * Math.sin(6 * Math.PI * f * x) + 0.2 * Math.sin(10 * Math.PI * f * x); lp += 0.25 * (sq - lp); const s = lp * Math.exp(-x * 9) * Math.min(1, x * 400) * 0.2 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (45 + 100 * Math.exp(-x * 40)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.8) * Math.exp(-x * 11) * 0.32 * v; add(i, s, s); }); };
const hat = (t, v = 1, pan = 0) => { let p = 0; each(t, 0.035, (i, x) => { const w = rnd(); const s = (w - p) * Math.exp(-x * 140) * 0.03 * v; p = w; add(i, s * (1 - pan), s * (1 + pan), 0.08); }); };
const clap = (t, v = 1) => { let lp = 0; each(t, 0.18, (i, x) => { const w = rnd(); lp += 0.45 * (w - lp); const burst = x < 0.03 ? (Math.floor(x / 0.01) % 2 ? 0.6 : 1) : 1; const s = (w - lp) * burst * Math.exp(-x * 22) * 0.1 * v; add(i, s, s, 0.4); }); };
/** A stepper chirp: a buzzy tone gliding from one pitch to another, like a motor ramping up. */
const click = (t, v = 1) => each(t, 0.025, (i, x) => { const s = (rnd() * Math.exp(-x * 500) + Math.sin(2 * Math.PI * 2400 * x) * Math.exp(-x * 220) * 0.5) * 0.06 * v; add(i, s, s, 0.1); });
const marimba = (t, m, v = 1) => { const f = hz(m); each(t, 0.5, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.25 * Math.sin(2 * Math.PI * f * 10 * x) * Math.exp(-x * 60)) * Math.exp(-x * 9) * Math.min(1, x * 3000) * 0.09 * v; add(i, s, s, 0.35); }); };
const blip = (t, m, v = 1) => { const f = hz(m); each(t, 0.1, (i, x) => { const s = Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 36) * Math.min(1, x * 3000) * 0.06 * v; add(i, s, s, 0.3); }); };
const thump = (t, v = 1) => { let ph = 0; each(t, 0.45, (i, x) => { ph += (62 - 24 * Math.min(1, x * 4)) / SR; const s = Math.sin(2 * Math.PI * ph) * Math.exp(-x * 8) * 0.3 * v; add(i, s, s, 0.2); }); };
/** A blade: a bright metal ring and a hiss falling fast from high to low. */
const slice = (t, v = 1) => { let lp = 0, hp = 0; each(t, 0.4, (i, x) => { const k = x / 0.4, c = 0.9 - 0.75 * k; lp += c * (rnd() - lp); hp += 0.2 * (lp - hp); const ring = (Math.sin(2 * Math.PI * 3150 * x) + 0.6 * Math.sin(2 * Math.PI * 4720 * x)) * Math.exp(-x * 14); const s = ((lp - hp) * Math.exp(-x * 9) * 0.16 + ring * 0.03) * v; add(i, s * 0.8, s, 0.35); }); };
/** A sheet of paper landing: a soft low thud of filtered noise. */
const flap = (t, v = 1, pan = 0) => { let lp = 0; each(t, 0.12, (i, x) => { lp += 0.12 * (rnd() - lp); const s = lp * Math.exp(-x * 30) * 0.5 * v; add(i, s * (1 - pan), s * (1 + pan), 0.15); }); };
/** A spray can: a bright hiss with the nozzle's flutter. */
const can = (t, dur, v = 1) => { let lp = 0, hp = 0; each(t, dur, (i, x) => { const k = x / dur; lp += 0.7 * (rnd() - lp); hp += 0.25 * (lp - hp); const s = (lp - hp) * (0.85 + 0.15 * Math.sin(2 * Math.PI * 31 * x)) * Math.min(1, x / 0.05) * Math.min(1, (dur - x) / 0.15) * 0.12 * v; add(i, s * (1 - 0.3 * k), s * (0.7 + 0.3 * k), 0.25); }); };

const CH = [[38, [62, 65, 69, 72, 76]], [46, [62, 65, 70, 74, 77]], [41, [60, 65, 69, 72, 76]], [45, [61, 64, 69, 73, 76]]]; // Dm9, Bbmaj7, F, A
// 0 to 3.7 s: the coin; a pad and a slow bass, then the groove from the first cut
pad(0, CH[0][1], 3.8, 0.9, 0.03); bass(0, 38, 0.6, 1.4); [1, 3, 5].forEach((k) => marimba(k * BEAT, CH[0][1][k % 5] + 12, 0.35));
const G0 = Math.ceil(CUTS[0] / BEAT);
for (let bt = G0; bt < Math.floor(END / BEAT); bt++) {
  const t = bt * BEAT, [root, notes] = CH[Math.floor((bt - G0) / 8) % 4];
  kick(t, bt % 2 ? 0.7 : 1); if (bt % 2) clap(t, 0.75);
  [0, BEAT / 2].forEach((o, k) => bass(t + o, root + (k && bt % 4 === 3 ? 12 : 0), 0.85));
  hat(t + BEAT / 2, 0.9, 0.2); hat(t + BEAT / 4, 0.35, -0.2); hat(t + (BEAT * 3) / 4, 0.35, -0.2);
  if ((bt - G0) % 8 === 0) pad(t, notes, BEAT * 8.2, 0.7, 0.05);
}
CUTS.forEach((t) => slice(t - 0.05, 1));
KEYS.forEach((t, k) => click(t, 0.9 + k * 0.05));
click(PLAN, 1.2); POPS.forEach((t, k) => { marimba(t, [62, 65, 69, 72, 74, 77, 81, 84, 86, 89][k % 10], 1); blip(t + 0.02, 86 + (k % 3) * 3, 0.4); });
PICKS.forEach((t, k) => { click(t, 1.1); blip(t + 0.03, [74, 81, 86][k], 0.9); if (k === 2) { thump(t + 0.1, 0.8); pad(t, [69, 72, 76, 81], 1.4, 0.6, 0.1); } });
PAGES.forEach((t, k) => flap(t, 0.9, (k % 4) / 2 - 0.75));
thump(JOIN + 0.4, 1); pad(JOIN + 0.4, [62, 65, 69, 74, 77], 2, 0.8, 0.12);
can(SPRAY, sec(28), 1);
// the end card, one chord held out
kick(END + 0.1); bass(END + 0.1, 38, 1, 2.6); pad(END + 0.1, [...CH[0][1], 81], 3.4, 1, 0.07); [0, 1, 2, 3].forEach((k) => marimba(END + 0.6 + k * BEAT, CH[0][1][k] + 24, 0.45));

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
writeFileSync(new URL("lumeo-real-stencil.wav", dir), pcm);
console.log("lumeo-real-stencil.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
