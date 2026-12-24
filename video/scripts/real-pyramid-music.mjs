// "Showroom", an original 25 s track for the Phone hologram film (RealPyramidFilm.tsx), synthesized here so it is ours.
// 112 BPM in E minor: a round sub, a soft kick, rim clicks and glass bell plucks on the off-beats. Every cut (the
// pyramid's edges opening) is a rise into a glass ting; the outline on the phone is a bell; each chip a bell climbing;
// the size picks are soft keys; the saved template is a stab and its sheet a whoosh; the video save is a whoosh, and
// it landing a bell and a stab. The end card holds one chord.
// Timings come from ../src/real-pyramid-takes.json, as the film reads them. Run: node scripts/real-pyramid-music.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const T = JSON.parse(readFileSync(new URL("../src/real-pyramid-takes.json", import.meta.url), "utf8")).takes;
const SR = 44100, BEAT = 60 / 112, LEN = 25 * SR, FPS = 30;
const sec = (f) => f / FPS, CUTF = [105, 320, 500, 660], CUTS = CUTF.map(sec);
// as in RealPyramidFilm.tsx: the maker take from its frame 40 at 1.3x from 320, the video take from its frame 50 at 2.4x from 500
const CLICK = 14, MK = (k, c = CLICK) => sec(320 + (T.maker[k] + c - 40) / 1.3), VD = (k, c = CLICK) => sec(500 + (T.video[k] + c - 50) / 2.4);
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 41;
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

const whoosh = (t, dur, v = 1) => { let lp = 0; each(t, dur, (i, x) => { const k = Math.sin(Math.PI * Math.min(1, x / dur)); lp += 0.06 * (rnd() - lp); const s = lp * k * 0.18 * v; add(i, s, s, 0.4); }); };
const CH = [[28, [55, 59, 62, 66, 71]], [24, [55, 59, 64, 67, 71]], [31, [55, 59, 62, 64, 69]], [26, [54, 57, 62, 66, 69]]]; // Em9, Cmaj7, G6, D
// 0 to 3.5 s: the coin; a pad and bells, then the groove at the first cut
pad(0, CH[0][1], 3.7, 1); sub(0, 28, 3.4, 0.5); [0.4, 1.2, 2.0, 2.8].forEach((t, k) => bell(t, CH[0][1][(k * 2) % 5] + 12, 0.55, k % 2 ? 0.4 : -0.4));
for (let b = Math.ceil(sec(105) / BEAT); b * BEAT < sec(660); b++) {
  const t = b * BEAT, [root, notes] = CH[Math.floor(b / 8) % 4];
  kick(t, b % 2 ? 0.7 : 1); sub(t + BEAT / 2, root, 0.22, 0.8); if (b % 2) rim(t, 1); shaker(t + BEAT / 2, 1); shaker(t + BEAT / 4, 0.4);
  if (b % 8 === 0) pad(t, notes, BEAT * 8 + 0.2, 0.8);
  if (b % 2 === 0) bell(t + BEAT / 2, notes[(b / 2) % 5] + 12, 0.32, b % 4 ? 0.35 : -0.35, 0.6);
}
// the cuts: a rise as the edges open, a glass ting
CUTS.forEach((t) => { rise(t + 0.2, 0.45, 0.9); bell(t + 0.05, 88, 0.8, -0.2, 1.2); bell(t + 0.12, 95, 0.5, 0.25, 1); });
// the glass outline drawn on the phone, then the three chips
bell(sec(105 + 45), 83, 0.9, 0); [0, 1, 2].forEach((i) => bell(sec(105 + 60 + i * 22) + 0.1, [76, 79, 83][i], 1, (i - 1) * 0.35, 0.9));
// the size picks, the template saved, its sheet dropping in
key(MK("tablet"), 1); key(MK("phone"), 1); stab(MK("template"), CH[2][1].map((m) => m + 12), 1); whoosh(MK("template") + 0.15, 0.5, 0.9); bell(MK("template") + 0.4, 86, 0.9, 0.3);
// the video: wide picked, saved, and done
key(VD("wide"), 1); whoosh(VD("save") - 0.05, 0.6, 1); bell(VD("saved", 0) + 0.1, 88, 1.1, -0.3); stab(VD("saved", 0) + 0.1, CH[0][1].map((m) => m + 12), 1);
// 22 s: the end card, one chord held out
const END = sec(660);
kick(END); sub(END, 28, 2.8, 0.9); pad(END, [...CH[0][1], 74], 2.9, 1.2); [0, 1, 2, 3].forEach((k) => bell(END + 0.25 + k * BEAT, CH[0][1][k] + 24, 0.45, k % 2 ? 0.4 : -0.4, 1.4));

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
writeFileSync(new URL("lumeo-real-pyramid.wav", dir), pcm);
console.log("lumeo-real-pyramid.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
