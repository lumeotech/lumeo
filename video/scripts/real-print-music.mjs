// "Layer by layer", an original 25 s track for the Print film (RealPrintFilm.tsx), synthesized here so it is ours.
// 120 BPM in A minor: a pulsing eighth-note bass like a printer's steppers, a filtered saw pad, a tight kick and ticking
// hats. Every layer-line cut is a stepper chirp that climbs in pitch over a hot hiss. The hand turning the model is a soft
// whirr; the thin-line warning is a low two-note mallet; the fix is a chord that fills in; each object picked is a marimba
// note climbing; each file saved is a thump with a bright blip. The end card holds one chord.
// Timings come from ../src/real-snap-print-link-takes.json, as the film reads them. Run: node scripts/real-print-music.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const T = JSON.parse(readFileSync(new URL("../src/real-snap-print-link-takes.json", import.meta.url), "utf8")).print;
const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30;
const sec = (f) => f / FPS, CUTF = [105, 405, 575, 665], CUTS = CUTF.map(sec);
// as in RealPrintFilm.tsx: THIN_IN = drag - 26, objects at 1.5x, files at 1.3x
// a mark is logged as the pointer sets off; the click lands CLICK frames of the take later
const CLICK = 22, IN = T.thin.drag - 26, thin = (k, c = 0) => sec(105 + T.thin[k] + c - IN);
const DRAG = thin("drag"), WARN = thin("warn"), THICK = thin("thicken", CLICK), PASS = thin("thicken", CLICK + 12);
const OBJ = ["Coaster", "Desk sign", "Fridge magnet", "Keychain"].map((k) => sec(405 + Math.round((T.objects[k] + CLICK) / 1.5)));
const FILES = [T.files["3mf"], T.files.stl].map((s) => sec(575 + Math.round((s + CLICK) / 1.3)));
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
const chirp = (t, dur, f0, f1, v = 1) => { let ph = 0, lp = 0; each(t, dur, (i, x) => { const k = x / dur, f = f0 * (f1 / f0) ** k; ph = (ph + f / SR) % 1; const sq = ph < 0.5 ? 1 : -1; lp += 0.18 * (sq - lp); const s = lp * Math.sin(Math.PI * k) * 0.05 * v; add(i, s, s, 0.25); }); };
const hiss = (t, dur, v = 1) => { let lp = 0, hp = 0; each(t, dur, (i, x) => { const k = x / dur; lp += 0.5 * (rnd() - lp); hp += 0.08 * (lp - hp); const s = (lp - hp) * Math.sin(Math.PI * k) * 0.09 * v; add(i, s, s, 0.3); }); };
const whirr = (t, dur, v = 1) => { let ph = 0; each(t, dur, (i, x) => { const k = x / dur; ph += (180 + 120 * k) / SR; const s = Math.sin(2 * Math.PI * ph) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 23 * x)) * Math.sin(Math.PI * k) * 0.035 * v; add(i, s, s, 0.2); }); };
const click = (t, v = 1) => each(t, 0.025, (i, x) => { const s = (rnd() * Math.exp(-x * 500) + Math.sin(2 * Math.PI * 2400 * x) * Math.exp(-x * 220) * 0.5) * 0.06 * v; add(i, s, s, 0.1); });
const mallet = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 0.7, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 5) + 0.35 * Math.sin(2 * Math.PI * f * 4 * x) * Math.exp(-x * 30)) * Math.min(1, x * 2500) * 0.085 * v; add(i, s * (1 - pan), s * (1 + pan), 0.4); }); };
const marimba = (t, m, v = 1) => { const f = hz(m); each(t, 0.5, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.25 * Math.sin(2 * Math.PI * f * 10 * x) * Math.exp(-x * 60)) * Math.exp(-x * 9) * Math.min(1, x * 3000) * 0.09 * v; add(i, s, s, 0.35); }); };
const blip = (t, m, v = 1) => { const f = hz(m); each(t, 0.1, (i, x) => { const s = Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 36) * Math.min(1, x * 3000) * 0.06 * v; add(i, s, s, 0.3); }); };
const thump = (t, v = 1) => { let ph = 0; each(t, 0.45, (i, x) => { ph += (62 - 24 * Math.min(1, x * 4)) / SR; const s = Math.sin(2 * Math.PI * ph) * Math.exp(-x * 8) * 0.3 * v; add(i, s, s, 0.2); }); };

const CH = [[45, [57, 60, 64, 67, 71]], [41, [57, 60, 64, 65, 69]], [43, [55, 59, 62, 67, 69]], [40, [55, 59, 64, 67, 71]]]; // Am9, Fmaj7, G6, Em7
// 0 to 3.5 s: the coin; pad and a slow chirp, then the groove at the first cut
pad(0, CH[0][1], 3.7, 0.9, 0.03); bass(0, 33, 0.6, 1.4); [1, 3, 5].forEach((k) => mallet(k * BEAT, CH[0][1][k % 5] + 12, 0.35, k % 2 ? 0.4 : -0.4));
for (let b = 7; b < 44; b++) {
  const t = b * BEAT, [root, notes] = CH[Math.floor((b - 7) / 8) % 4];
  kick(t, b % 2 ? 0.7 : 1); if (b % 2) clap(t, 0.8);
  [0, 0.25].forEach((o, k) => bass(t + o, root + (k && b % 4 === 3 ? 12 : 0), 0.85));
  hat(t + 0.25, 0.9, 0.2); hat(t + 0.125, 0.35, -0.2); hat(t + 0.375, 0.35, -0.2);
  if ((b - 7) % 8 === 0) pad(t, notes, 4.1, 0.7, 0.05);
}
// the layer-line cuts
CUTS.forEach((t) => { chirp(t, 0.55, 220, 880, 1); hiss(t, 0.55, 1); });
// the keychain: turned by hand, a thin line, the fix
whirr(DRAG, 1.3, 1); click(DRAG - 0.05, 0.8);
mallet(WARN, 52, 1.1, -0.2); mallet(WARN + 0.25, 53, 1.1, 0.2);
click(THICK, 1.2); pad(THICK, [64, 67, 71, 74, 79], 1.6, 0.8, 0.12); [0, 1, 2, 3].forEach((k) => blip(THICK + 0.08 + k * 0.06, 76 + k * 3, 0.9));
blip(PASS, 88, 0.8);
// four objects
OBJ.forEach((t, k) => { click(t, 1); marimba(t + 0.02, [69, 72, 76, 81][k], 1); chirp(t + 0.05, 0.25, 330 + k * 60, 520 + k * 80, 0.5); });
// two files
FILES.forEach((t, k) => { click(t, 1); thump(t + 0.2, 1); blip(t + 0.22, [81, 88][k], 1); });
// 22.2 s: the end card, one chord held out
const END = sec(665);
kick(END); bass(END, 33, 1, 2.5); pad(END, [...CH[0][1], 76], 2.7, 1, 0.07); [0, 1, 2, 3].forEach((k) => mallet(END + 0.25 + k * BEAT, CH[0][1][k] + 24, 0.4, k % 2 ? 0.4 : -0.4));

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
writeFileSync(new URL("lumeo-real-print.wav", dir), pcm);
console.log("lumeo-real-print.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
