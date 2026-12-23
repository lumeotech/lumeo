// "Recount", an original 25 s track for the Studio data cards film (DataCardsFilm.tsx), synthesized here so it is ours to use.
// 120 BPM in G: a dry, tidy groove under bells. Every digit typed into the fake number is a key click; the Self-reported
// badge lands as a stamp (a low thud and a snap), and each language it switches to is a soft blip. While the Stats card
// reads the blocks, a ticking run climbs; the count settling is a bell chord. The scan is a rising beep, the recount
// ticks again, and the match is a bright chord. Each card-flip cut is a quick swish. The end card holds one chord.
// Run: node scripts/data-cards-music.mjs  ->  public/audio/lumeo-data-cards.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30;
// timings as in DataCardsFilm.tsx: flips at 105, 300, 510, 660; typed: digits 135-205, the stamp at 223, languages
// at 255 + 9k; stats: blocks read 324-450, the card set at 450; scan: beam 524-544, recount 566-630, the match at 630.
const sec = (f) => f / FPS, CUTS = [105, 300, 510, 660].map(sec);
const KEYS = Array.from({ length: 9 }, (_, k) => sec(105 + 30 + ((k + 1) * 70) / 9)), STAMP = sec(223), LANGS = [0, 1, 2, 3].map((k) => sec(255 + k * 9));
const READ = [sec(324), sec(450)], SET = sec(450), BEAM = sec(524), RECOUNT = [sec(566), sec(630)], MATCH = sec(630);
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 23;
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
/** A cut: a low swell under the card flip. */
const swell = (t) => { rise(t + 0.3, 0.55, 0.8); bass(t + 0.5, 38, 0.8, 0.9); };

/** A marimba note: a sine with a quick wooden overtone. */
const mallet = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 0.5, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 7) + 0.35 * Math.sin(2 * Math.PI * f * 4 * x) * Math.exp(-x * 30)) * Math.min(1, x * 2500) * 0.08 * v; add(i, s * (1 - pan), s * (1 + pan), 0.35); }); };
const thud = (t) => { let ph = 0; each(t, 0.4, (i, x) => { ph += (70 - 30 * Math.min(1, x * 4)) / SR; const s = Math.sin(2 * Math.PI * ph) * Math.exp(-x * 9) * 0.3; add(i, s, s, 0.2); }); };
const blip = (t, m, v = 1) => { const f = hz(m); each(t, 0.06, (i, x) => { const s = Math.sign(Math.sin(2 * Math.PI * f * x)) * Math.exp(-x * 60) * 0.018 * v; add(i, s, s, 0.2); }); };

const SCALE = [55, 57, 59, 62, 64, 67, 69, 71, 74, 76, 79, 81];
const CH = [[43, [55, 59, 62, 66, 69]], [40, [55, 59, 62, 64, 67]], [36, [55, 60, 64, 67, 71]], [38, [57, 62, 66, 69, 72]]]; // Gmaj9, Em7, Cmaj7, D
const groove = (b, root, full = true) => { const t = b * BEAT; kick(t, b % 2 ? 0.7 : 1); bass(t, root); if (full) { brush(t + 0.25); tick(t + 0.375, 0.35); } };
const key = (t, v = 1) => { tick(t, 0.9 * v); blip(t + 0.004, 96, 0.5 * v); };
const swish = (t) => { rise(t, 0.22, 0.7); rise(t + 0.3, 0.22, 0.5); };

// 0 to 3.5 s: the coin; bells over a held chord
pad(0, CH[0][1], 3.6, 1.1); [0, 1, 2, 3, 4, 5, 6].forEach((k) => bell(k * BEAT, CH[0][1][(k * 2) % 5] + 12, 0.55, k % 2 ? 0.4 : -0.4));
// 3.5 s to 22 s: one chord per two bars
for (let b = 7; b < 44; b++) { const [root, notes] = CH[Math.floor((b - 7) / 8) % 4]; groove(b, root, b < 43); if ((b - 7) % 8 === 0) pad(b * BEAT, notes, 4.1, 0.8); if (b % 2 === 0) bell(b * BEAT, notes[(b / 2) % 5] + 12, 0.3, 0.3); }
CUTS.forEach((t) => { swish(t - 0.15); swell(t); });
KEYS.forEach((t, k) => key(t, k > 4 ? 1.2 : 0.9));
thud(STAMP); thud(STAMP + 0.02); tick(STAMP + 0.01, 1.8); bell(STAMP + 0.05, 74, 0.5, 0, 0.8);
LANGS.forEach((t, k) => blip(t, SCALE[6 + k] + 12, 1.2));
for (let k = 0; k < 24; k++) tick(READ[0] + ((READ[1] - READ[0]) * k) / 24, 0.5 + k * 0.03);
[67, 71, 74, 79].forEach((m, k) => bell(SET + k * 0.03, m + 12, 0.85, k % 2 ? 0.5 : -0.5, 1.6));
rise(BEAM + 0.66, 0.66, 0.6); for (let k = 0; k < 4; k++) blip(BEAM + k * 0.16, 84 + k * 2, 1);
for (let k = 0; k < 16; k++) tick(RECOUNT[0] + ((RECOUNT[1] - RECOUNT[0]) * k) / 16, 0.5 + k * 0.04);
[67, 71, 74, 79, 83].forEach((m, k) => bell(MATCH + k * 0.035, m + 12, 1, k % 2 ? 0.5 : -0.5, 1.8)); mallet(MATCH, 79, 0.8);
// 22 s: the end card, one chord held out
kick(22); bass(22, 43, 2.4, 0.9); pad(22, [...CH[0][1], 74], 3, 1.3); [0, 1, 2, 3].forEach((k) => bell(22 + k * BEAT, CH[0][1][k] + 12, 0.5));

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
writeFileSync(new URL("lumeo-data-cards.wav", dir), pcm);
console.log("lumeo-data-cards.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
