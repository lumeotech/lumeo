// "Inside the link", an original 25 s track for the Link film (RealLinkFilm.tsx), synthesized here so it is ours.
// 120 BPM in B-flat: a round sub, a soft four-on-the-floor, rim clicks and a bright bell pluck riding the off-beats.
// Every pill cut is an airy rise into a glassy chime; each letter typed in the editor is a soft key; each button landing
// is a bell note climbing; each layout picked is a chord stab; on the phone each address lit is a ping. The end card
// holds one chord. Timings come from ../src/real-snap-print-link-takes.json, as the film reads them. Run: node scripts/real-link-music.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const T = JSON.parse(readFileSync(new URL("../src/real-snap-print-link-takes.json", import.meta.url), "utf8")).link;
const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30;
const sec = (f) => f / FPS, CUTF = [105, 375, 505, 665], CUTS = CUTF.map(sec);
// as in RealLinkFilm.tsx: build at 1.78x from 105, layouts at 1.5x from 375, the phone at 0.9x from 505
// a mark is logged as the pointer sets off; the click (or hover) lands CLICK frames of the take later
const CLICK = 22, B = (k, c = CLICK) => sec(105 + (T.build[k] + c) / 1.78), LY = (k) => sec(375 + (T.layouts[k] + CLICK) / 1.5), V = (k) => sec(505 + (T.visitor[k] + 10) / 0.9); // the phone take only glides: it reaches each button 10 frames after its mark
const TYPED = [["bio", "Field notes from two towers", 55], ["url0", "halden.example", 45], ["words0", "Website", 50], ["url1", "docs.halden.example/start", 45], ["words1", "Read the docs", 50], ["url2", "halden.example/journal", 45], ["words2", "Journal", 50]];
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 29;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

/** A bell pluck: two detuned partials and a bright inharmonic one that dies fast. */
const bell = (t, m, v = 1, pan = 0, len = 1.2) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(2 * Math.PI * f * 2.002 * x) * Math.exp(-x * 3) + 0.25 * Math.sin(2 * Math.PI * f * 5.4 * x) * Math.exp(-x * 14)) * Math.exp(-x * 2.6) * Math.min(1, x * 3000) * 0.05 * v; add(i, s * (1 - pan), s * (1 + pan), 0.5); }); };
const pad = (t, notes, len, v = 1) => notes.forEach((m, k) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.3 * Math.sin(2 * Math.PI * f * 2 * x + Math.sin(x * 3))) * Math.min(1, x / 0.4) * Math.min(1, (len - x) / 0.5) * 0.028 * v; const pan = (k / Math.max(1, notes.length - 1)) * 0.8 - 0.4; add(i, s * (1 - pan), s * (1 + pan), 0.6); }); });
const sub = (t, m, len = 0.45, v = 1) => { const f = hz(m); each(t, len, (i, x) => { const s = Math.sin(2 * Math.PI * f * x) * Math.min(1, x * 250) * Math.min(1, (len - x) / 0.05) * 0.26 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (48 + 95 * Math.exp(-x * 36)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.5) * Math.exp(-x * 10) * 0.3 * v; add(i, s, s); }); };
const rim = (t, v = 1) => each(t, 0.05, (i, x) => { const s = (Math.sin(2 * Math.PI * 1700 * x) * 0.6 + rnd() * 0.4) * Math.exp(-x * 90) * 0.06 * v; add(i, s * 0.9, s * 1.1, 0.2); });
const shaker = (t, v = 1) => { let p = 0; each(t, 0.06, (i, x) => { const w = rnd(); const s = (w - p) * Math.sin(Math.PI * Math.min(1, x / 0.06)) * 0.022 * v; p = w; add(i, s, s, 0.1); }); };
const key = (t, v = 1) => each(t, 0.03, (i, x) => { const s = (Math.sin(2 * Math.PI * 2100 * x) * Math.exp(-x * 200) + rnd() * Math.exp(-x * 500) * 0.4) * 0.03 * v; add(i, s, s, 0.12); });
const rise = (t, dur, v = 1) => { let lp = 0, hp = 0; each(t - dur, dur + 0.05, (i, x) => { const k = Math.min(1, x / dur) ** 2; lp += (0.03 + 0.4 * k) * (rnd() - lp); hp += 0.03 * (lp - hp); const s = (lp - hp) * k * 0.13 * v; add(i, s, s, 0.3); }); };
const stab = (t, notes, v = 1) => notes.forEach((m, k) => { const f = hz(m); each(t, 0.35, (i, x) => { const s = Math.sin(2 * Math.PI * f * x + 0.8 * Math.sin(2 * Math.PI * f * 2 * x) * Math.exp(-x * 10)) * Math.exp(-x * 7) * Math.min(1, x * 2000) * 0.04 * v; add(i, s * (k % 2 ? 0.8 : 1.2), s * (k % 2 ? 1.2 : 0.8), 0.4); }); });

const CH = [[46, [58, 62, 65, 69, 72]], [43, [55, 58, 62, 65, 70]], [39, [55, 58, 63, 67, 70]], [41, [57, 60, 65, 69, 72]]]; // Bbmaj7(9), Gm7, Ebmaj7, F6
// 0 to 3.5 s: the coin; a pad and bells, then the groove at the first cut
pad(0, CH[0][1], 3.7, 1); sub(0, 34, 3.4, 0.5); [0.5, 1.25, 2, 2.75].forEach((t, k) => bell(t, CH[0][1][(k * 2) % 5] + 12, 0.6, k % 2 ? 0.4 : -0.4));
for (let b = 7; b < 44; b++) {
  const t = b * BEAT, [root, notes] = CH[Math.floor((b - 7) / 8) % 4];
  kick(t, b % 2 ? 0.75 : 1); sub(t + 0.25, root, 0.22, 0.8); if (b % 2) rim(t, 1); shaker(t + 0.25, 1); shaker(t + 0.125, 0.4);
  if ((b - 7) % 8 === 0) pad(t, notes, 4.1, 0.8);
  if (b % 2 === 0) bell(t + 0.25, notes[(b / 2) % 5] + 12, 0.35, b % 4 ? 0.35 : -0.35, 0.6);
}
// the pill cuts
CUTS.forEach((t) => { rise(t + 0.25, 0.45, 1); bell(t + 0.28, 82, 0.9, 0, 1.4); bell(t + 0.32, 89, 0.6, 0.3, 1.4); });
// typing in the editor, then each button landing
TYPED.forEach(([k, text, delay]) => { const t0 = B(k, CLICK + 5); for (let c = 0; c < text.length; c++) if (text[c] !== " ") key(t0 + (c * delay) / 1000 / 1.78, 0.7 + (c % 3) * 0.12); });
[0, 1, 2].forEach((i) => bell(B(`words${i}`, CLICK + 5 + TYPED[2 + i * 2][1].length * 1.5) + 0.15, [70, 74, 77][i], 1.1, (i - 1) * 0.4));
// layouts: one stab each, and the copy
["Card", "Poster", "tile", "Stack"].filter((k) => LY(k) < sec(505)).forEach((k, i) => stab(LY(k) + 0.05, CH[i % 4][1].map((m) => m + 12), 1));
if (LY("copy") < sec(505)) bell(LY("copy") + 0.05, 86, 1);
// the phone: a ping on each address
[0, 1, 2].forEach((i) => { bell(V(`hover${i}`) + 0.05, [77, 81, 84][i], 1.2, (i - 1) * 0.3, 0.9); });
// 22.2 s: the end card, one chord held out
const END = sec(665);
kick(END); sub(END, 34, 2.6, 0.9); pad(END, [...CH[0][1], 77], 2.7, 1.2); [0, 1, 2, 3].forEach((k) => bell(END + 0.25 + k * BEAT, CH[0][1][k] + 24, 0.45, k % 2 ? 0.4 : -0.4, 1.4));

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
// about 3 dB under full scale, level with the Print film
const gain = (0.89 / peak) * 0.72, pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
let rms = 0;
for (let i = 0; i < LEN; i++) { const l = L[i] * gain, r = Rr[i] * gain; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("lumeo-real-link.wav", dir), pcm);
console.log("lumeo-real-link.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
