// "Contact sheet", an original 25 s track for the Snap film (RealSnapFilm.tsx), synthesized here so it is ours.
// 120 BPM in D: a round sub, a soft four-on-the-floor, rim clicks and a bell pluck on the off-beats. Every iris cut is a
// camera shutter and a rise; the camera opening is a soft whoosh; the snap is a shutter with a bright chord; each color
// the snap reads is a bell climbing; each letter of the name is a soft key; each contrast check is a ping; type and
// pattern get a stab each; each file saved is a bell. The end card holds one chord.
// Timings come from ../src/real-snap-print-link-takes.json, as the film reads them. Run: node scripts/real-snap-music.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const T = JSON.parse(readFileSync(new URL("../src/real-snap-print-link-takes.json", import.meta.url), "utf8")).snap;
const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30;
const sec = (f) => f / FPS, CUTF = [105, 330, 520, 665], CUTS = CUTF.map(sec);
// as in RealSnapFilm.tsx: the camera from take frame 56 at 0.85x from 105, the kit at 1.55x from 330, the post at 1.18x from 520
// a mark is logged as the pointer sets off; the click lands CLICK frames of the take later
const CLICK = 22, CAM = (k, c = CLICK) => sec(105 + (T.camera[k] + c - 56) / 0.85), KIT = (k, c = CLICK) => sec(330 + (T.kit[k] + c) / 1.55), POST = (k, c = CLICK) => sec(520 + (T.post[k] + c) / 1.18);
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

/** A camera shutter: a sharp click, a short mechanical rattle, a second click. */
const shutter = (t, v = 1) => { [0, 0.055].forEach((d, n) => each(t + d, 0.04, (i, x) => { const s = (rnd() * 0.7 + Math.sin(2 * Math.PI * (n ? 2600 : 3400) * x) * 0.5) * Math.exp(-x * 160) * 0.12 * v; add(i, s * 0.95, s * 1.05, 0.25); })); each(t + 0.01, 0.045, (i, x) => { const s = rnd() * Math.exp(-x * 70) * 0.03 * v * (0.6 + 0.4 * Math.sin(2 * Math.PI * 420 * x)); add(i, s, s, 0.2); }); };
const whoosh = (t, dur, v = 1) => { let lp = 0; each(t, dur, (i, x) => { const k = Math.sin(Math.PI * Math.min(1, x / dur)); lp += 0.06 * (rnd() - lp); const s = lp * k * 0.18 * v; add(i, s, s, 0.4); }); };
const CH = [[38, [57, 62, 66, 69, 73]], [35, [54, 59, 62, 66, 69]], [31, [55, 59, 62, 66, 71]], [33, [57, 61, 64, 69, 73]]]; // Dmaj7(9), Bm7, Gmaj7, A6
// 0 to 3.5 s: the coin; a pad and bells, then the groove at the first cut
pad(0, CH[0][1], 3.7, 1); sub(0, 26, 3.4, 0.5); [0.5, 1.25, 2, 2.75].forEach((t, k) => bell(t, CH[0][1][(k * 2) % 5] + 12, 0.6, k % 2 ? 0.4 : -0.4));
for (let b = 7; b < 44; b++) {
  const t = b * BEAT, [root, notes] = CH[Math.floor((b - 7) / 8) % 4];
  kick(t, b % 2 ? 0.75 : 1); sub(t + 0.25, root, 0.22, 0.8); if (b % 2) rim(t, 1); shaker(t + 0.25, 1); shaker(t + 0.125, 0.4);
  if ((b - 7) % 8 === 0) pad(t, notes, 4.1, 0.8);
  if (b % 2 === 0) bell(t + 0.25, notes[(b / 2) % 5] + 12, 0.35, b % 4 ? 0.35 : -0.35, 0.6);
}
// the iris cuts: a shutter as the blades part, and a rise into a chime
CUTS.forEach((t) => { rise(t + 0.2, 0.45, 0.9); shutter(t + 0.02, 0.8); bell(t + 0.3, 81, 0.7, 0, 1.4); });
// the camera opens; the snap
whoosh(CAM("open") - 0.05, 0.5, 1); bell(CAM("open") + 0.1, 74, 0.6, -0.3);
const SNAP = CAM("snap"); shutter(SNAP, 1.4); stab(SNAP + 0.04, CH[0][1].map((m) => m + 12), 1.2);
// each color the snap read, landing on the table
[0, 1, 2, 3].forEach((i) => bell(SNAP + sec(10 + i * 5) + 0.12, [74, 78, 81, 85][i], 1.05, (i - 1.5) * 0.25, 0.9));
// the name, typed: Solvo, 90 ms a letter at 1.55x
for (let c = 0; c < 5; c++) key(KIT("name", CLICK + 5) + (c * 0.09) / 1.55, 0.8 + (c % 2) * 0.15);
// the three contrast checks, then type and pattern
[0, 1, 2].forEach((i) => bell(KIT("colors", 0) + sec(i * 9) + 0.15, [86, 88, 90][i], 0.9, (i - 1) * 0.35, 0.8));
stab(KIT("type", 0), CH[2][1].map((m) => m + 12), 1); stab(KIT("pattern", 0), CH[3][1].map((m) => m + 12), 1);
// the two files saved
bell(POST("save", CLICK + 33) + 0.1, 81, 1.1, -0.3); bell(POST("pat") + 0.1, 85, 1.1, 0.3);
// 22.2 s: the end card, one chord held out
const END = sec(665);
kick(END); sub(END, 26, 2.6, 0.9); pad(END, [...CH[0][1], 78], 2.7, 1.2); [0, 1, 2, 3].forEach((k) => bell(END + 0.25 + k * BEAT, CH[0][1][k] + 24, 0.45, k % 2 ? 0.4 : -0.4, 1.4));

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
writeFileSync(new URL("lumeo-real-snap.wav", dir), pcm);
console.log("lumeo-real-snap.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
