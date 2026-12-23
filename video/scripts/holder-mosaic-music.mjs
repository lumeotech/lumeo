// "Bead Wall", an original 25 s track for the holder mosaic film (HolderMosaicFilm.tsx), synthesized here so it is ours.
// 112 BPM in E: a soft glassy pad and a round bass under a light kick, rim and shaker. Pressing Read is a click and the
// read is a rising air with fast ticks; as the holders fly into the logo they land as a shower of glass beads on a
// pentatonic scale, thinning out as the mark fills. The new holder falls with a short whistle and lands on a bell with
// a sub under it; the layer dropping into the post is a thump with a chord. Each dot-matrix cut is a quick cascade of
// beads over a swell, and the end card holds one chord.
// Run: node scripts/holder-mosaic-music.mjs -> public/audio/lumeo-holder-mosaic.wav
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 60 / 112, LEN = 25 * SR, FPS = 30;
// timings as in HolderMosaicFilm.tsx: cuts at 105, 405, 540, 660; the read shot starts at 105 (press 40, done 92, beads
// land 96 to 176 with the curve (k / n) ** 0.8); the new holder shot at 405 (refresh 10, drop 30, land 52); the drop at 540 + 22.
const sec = (f) => f / FPS, CUTS = [105, 405, 540, 660].map(sec);
const PRESS = sec(105 + 40), DONE = sec(105 + 92), N = 412;
const LANDS = Array.from({ length: N }, (_, k) => sec(105 + 96 + (k / N) ** 0.8 * 80 + 12)).filter((_, k) => k % 5 === 0);
const REFRESH = sec(405 + 10), FALL = sec(405 + 30), JOIN = sec(405 + 52), DROP = sec(540 + 22 + 8);
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

/** A glassy pad: three slightly detuned sines per note, slow attack and release. */
const pad = (t, notes, len, v = 1) => notes.forEach((m, k) => { const f = hz(m), pan = (k / (notes.length - 1 || 1)) * 0.8 - 0.4; each(t, len, (i, x) => { const env = Math.min(1, x / 0.6) * Math.min(1, (len - x) / 0.9); const s = (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(2 * Math.PI * f * 1.003 * x) + 0.5 * Math.sin(2 * Math.PI * f * 0.997 * x) + 0.12 * Math.sin(4 * Math.PI * f * x)) * env * 0.018 * v; add(i, s * (1 - pan), s * (1 + pan), 0.6); }); });
const bass = (t, m, len = 0.45, v = 1) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.2 * Math.sin(4 * Math.PI * f * x)) * Math.min(1, x * 250) * Math.min(1, (len - x) / 0.05) * 0.22 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (45 + 85 * Math.exp(-x * 40)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.5) * Math.exp(-x * 11) * 0.28 * v; add(i, s, s); }); };
/** A rim: a short woody click. */
const rim = (t, v = 1) => each(t, 0.06, (i, x) => { const s = (Math.sin(2 * Math.PI * 1700 * x) * 0.6 + Math.sin(2 * Math.PI * 520 * x)) * Math.exp(-x * 90) * 0.06 * v; add(i, s * 0.9, s * 1.1, 0.25); });
const shaker = (t, v = 1) => { let p = 0; each(t, 0.07, (i, x) => { const w = rnd(); const s = (w - p) * Math.exp(-x * 60) * Math.min(1, x * 400) * 0.022 * v; p = w; add(i, s, s, 0.1); }); };
/** A glass bead: a high sine with an inharmonic partial and a very fast decay. */
const bead = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 0.35, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 14) + 0.45 * Math.sin(2 * Math.PI * f * 2.76 * x) * Math.exp(-x * 40)) * Math.min(1, x * 4000) * 0.05 * v; add(i, s * (1 - pan), s * (1 + pan), 0.45); }); };
const bell = (t, m, v = 1) => { const f = hz(m); each(t, 2.4, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 1.6) + 0.5 * Math.sin(2 * Math.PI * f * 2.4 * x) * Math.exp(-x * 3) + 0.25 * Math.sin(2 * Math.PI * f * 3.9 * x) * Math.exp(-x * 6)) * Math.min(1, x * 3000) * 0.09 * v; add(i, s, s, 0.6); }); };
const click = (t, v = 1) => each(t, 0.03, (i, x) => { const s = (rnd() * 0.6 + Math.sin(2 * Math.PI * 2400 * x)) * Math.exp(-x * 220) * 0.08 * v; add(i, s, s, 0.1); });
const rise = (t, dur, v = 1) => { let lp = 0, hp = 0; each(t - dur, dur + 0.05, (i, x) => { const k = Math.min(1, x / dur) ** 2; lp += (0.03 + 0.4 * k) * (rnd() - lp); hp += 0.03 * (lp - hp); const s = (lp - hp) * k * 0.14 * v; add(i, s, s, 0.3); }); };
const whistle = (t, dur, v = 1) => { let ph = 0; each(t, dur, (i, x) => { const k = x / dur; ph += (2400 - 1700 * k) / SR; const s = Math.sin(2 * Math.PI * ph) * Math.sin(Math.PI * k) * 0.035 * v; add(i, s, s, 0.4); }); };
const thump = (t, v = 1) => { let ph = 0; each(t, 0.45, (i, x) => { ph += (62 - 24 * Math.min(1, x * 4)) / SR; const s = Math.sin(2 * Math.PI * ph) * Math.exp(-x * 8) * 0.3 * v; add(i, s, s, 0.2); }); };

const CH = [[40, [64, 68, 71, 73, 76]], [37, [61, 64, 68, 71, 75]], [33, [61, 64, 69, 71, 76]], [35, [63, 66, 71, 73, 78]]]; // E6/9, C#m9, A(add9), B6
const PENTA = [76, 78, 80, 83, 85, 88, 90, 92, 95];
// 0 to 3.5 s: the coin; the pad alone with a few beads, then the groove at the first cut
pad(0, CH[0][1], 3.8, 1); bass(0, 40, 3.5, 0.5); [0.6, 1.3, 1.9, 2.6, 3.1].forEach((t, k) => bead(t, PENTA[(k * 3) % PENTA.length], 0.5, k % 2 ? 0.4 : -0.4));
const FIRST = Math.ceil(CUTS[0] / BEAT), LAST = Math.floor(CUTS[3] / BEAT);
for (let b = FIRST; b < LAST; b++) {
  const t = b * BEAT, [root, notes] = CH[Math.floor((b - FIRST) / 8) % 4];
  kick(t, b % 2 ? 0.55 : 1); bass(t, root, 0.42); if (b % 2) rim(t, 0.9); shaker(t + BEAT / 2, 0.9); shaker(t + BEAT * 0.75, 0.45);
  if ((b - FIRST) % 8 === 0) pad(t, notes, BEAT * 8 + 0.4, 0.8);
}
CUTS.forEach((t) => { rise(t + 0.15, 0.4, 0.8); for (let k = 0; k < 8; k++) bead(t + k * 0.035, PENTA[(k * 2) % PENTA.length], 0.55, (k / 7) * 1.2 - 0.6); bass(t + 0.2, 40, 0.8, 0.6); });
click(PRESS, 1); rise(DONE, DONE - PRESS, 0.7); for (let t = PRESS + 0.1; t < DONE; t += 0.09) click(t, 0.3);
LANDS.forEach((t, k) => bead(t, PENTA[Math.floor(Math.abs(rnd()) * PENTA.length)], 0.5 + 0.5 * (1 - k / LANDS.length), rnd() * 0.6));
click(REFRESH, 0.8); whistle(FALL, JOIN - FALL, 1); bell(JOIN, 88, 1); bell(JOIN + 0.01, 76, 0.6); bass(JOIN, 28, 1.2, 0.9);
thump(DROP, 1); pad(DROP, CH[2][1], 1.6, 0.9);
// 22 s: the end card, one chord held out
kick(22); bass(22, 40, 2.6, 0.9); pad(22, [...CH[0][1], 80], 3, 1.1); bell(22.05, 88, 0.6); [0, 1, 2, 3].forEach((k) => bead(22.3 + k * BEAT, PENTA[k * 2], 0.5, k % 2 ? 0.4 : -0.4));

/* ---------- a short room on the send ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.5 + lp * 0.5; buf[j] = src[i] + lp * 0.82; j = (j + 1) % n; out[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
  return out;
};
const vl = verb(sL, 0), vr = verb(sR, 23);
let peak = 0;
for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / at(1.2), i / at(0.004)); L[i] = Math.tanh((L[i] + vl[i] * 0.5) * 1.5) * fade; Rr[i] = Math.tanh((Rr[i] + vr[i] * 0.5) * 1.5) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); }
const gain = 0.89 / peak, pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
let rms = 0;
for (let i = 0; i < LEN; i++) { const l = L[i] * gain, r = Rr[i] * gain; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("lumeo-holder-mosaic.wav", dir), pcm);
console.log("lumeo-holder-mosaic.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
