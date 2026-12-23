// "Darkroom", an original 25 s track for the post templates film (PostTemplatesFilm.tsx), synthesized here so it is ours.
// 120 BPM in D minor: a warm electric piano over a round sub and soft snaps. The ten tiles fanning out are a riffle of
// paper flicks; the pick is a pluck, the flight a rising air; every letter typed is a soft key; each layer of the new post
// landing is a mallet note climbing the scale, and the six checks are bright blips. In the run-through every post that
// drops onto the stack is a low thump with a chord stab, one chord per post. Each light-blade cut is a swish over a swell.
// The end card holds one chord. Run: node scripts/post-templates-music.mjs -> public/audio/lumeo-post-templates.wav
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30;
// timings as in PostTemplatesFilm.tsx: cuts at 105, 480, 660; the picker shot starts at 105 (PICK: at 88, fly 94,
// type 170-250, build 256, layers every 5 frames from 260, checks from 304 every 5); the run lands a post every 30 frames, 5 early.
const sec = (f) => f / FPS, P = 105, CUTS = [105, 480, 660].map(sec);
const FAN = Array.from({ length: 10 }, (_, i) => sec(P + 6 + i * 3)), CLICK = sec(P + 88), FLY = sec(P + 94);
const OWN = "New release: the Orvane app is now on mobile";
const KEYS = Array.from({ length: OWN.length }, (_, k) => sec(P + 170 + ((k + 1) * 80) / OWN.length)).filter((t, k) => OWN[k] !== " ");
const LAYERS = Array.from({ length: 5 }, (_, j) => sec(P + 260 + j * 5)), CHECKS = Array.from({ length: 6 }, (_, j) => sec(P + 304 + j * 5));
const LANDS = Array.from({ length: 6 }, (_, k) => sec(k ? 480 + k * 30 - 5 : 480));
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 41;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

/** An electric piano: a sine with a bell-like FM attack that softens, and a slow tremolo. */
const epiano = (t, m, v = 1, pan = 0, len = 1.6) => { const f = hz(m); each(t, len, (i, x) => { const idx = 1.6 * Math.exp(-x * 6); const s = Math.sin(2 * Math.PI * f * x + idx * Math.sin(2 * Math.PI * f * x)) * Math.exp(-x * 1.6) * Math.min(1, x * 1500) * Math.min(1, (len - x) / 0.08) * (1 + 0.12 * Math.sin(x * 2 * Math.PI * 4.5)) * 0.045 * v; add(i, s * (1 - pan), s * (1 + pan), 0.5); }); };
const chord = (t, notes, v = 1, len = 1.6) => notes.forEach((m, k) => epiano(t + k * 0.012, m, v, (k / (notes.length - 1 || 1)) * 0.7 - 0.35, len));
const sub = (t, m, len = 0.45, v = 1) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.15 * Math.sin(4 * Math.PI * f * x)) * Math.min(1, x * 250) * Math.min(1, (len - x) / 0.05) * 0.24 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.32, (i, x) => { ph += (42 + 90 * Math.exp(-x * 38)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.6) * Math.exp(-x * 10) * 0.3 * v; add(i, s, s); }); };
/** A soft snap: a short band of noise with a little body. */
const snap = (t, v = 1) => { let lp = 0, hp = 0; each(t, 0.16, (i, x) => { const w = rnd(); lp += 0.35 * (w - lp); hp += 0.06 * (lp - hp); const s = ((lp - hp) * 1.4 + Math.sin(2 * Math.PI * 190 * x) * 0.3 * Math.exp(-x * 40)) * Math.exp(-x * 26) * 0.09 * v; add(i, s * 0.95, s * 1.05, 0.35); }); };
const hat = (t, v = 1) => { let p = 0; each(t, 0.04, (i, x) => { const w = rnd(); const s = (w - p) * Math.exp(-x * 120) * 0.025 * v; p = w; add(i, s, s, 0.1); }); };
/** A paper flick: a bright filtered noise burst, panned. */
const flick = (t, v = 1, pan = 0) => { let lp = 0; each(t, 0.07, (i, x) => { const w = rnd(); lp += 0.6 * (w - lp); const s = (w - lp) * Math.exp(-x * 70) * 0.11 * v; add(i, s * (1 - pan), s * (1 + pan), 0.25); }); };
const key = (t, v = 1) => each(t, 0.035, (i, x) => { const s = (Math.sin(2 * Math.PI * 1900 * x) * Math.exp(-x * 180) + rnd() * Math.exp(-x * 400) * 0.4) * 0.045 * v; add(i, s, s, 0.15); });
const mallet = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 0.6, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 6) + 0.3 * Math.sin(2 * Math.PI * f * 4 * x) * Math.exp(-x * 28)) * Math.min(1, x * 2500) * 0.075 * v; add(i, s * (1 - pan), s * (1 + pan), 0.4); }); };
const blip = (t, m, v = 1) => { const f = hz(m); each(t, 0.09, (i, x) => { const s = Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 40) * Math.min(1, x * 3000) * 0.05 * v; add(i, s, s, 0.3); }); };
const pluck = (t, m, v = 1) => { const f = hz(m); each(t, 0.5, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(2 * Math.PI * 2 * f * x) * Math.exp(-x * 12)) * Math.exp(-x * 7) * Math.min(1, x * 3000) * 0.08 * v; add(i, s, s, 0.4); }); };
const rise = (t, dur, v = 1) => { let lp = 0, hp = 0; each(t - dur, dur + 0.05, (i, x) => { const k = Math.min(1, x / dur) ** 2; lp += (0.03 + 0.4 * k) * (rnd() - lp); hp += 0.03 * (lp - hp); const s = (lp - hp) * k * 0.14 * v; add(i, s, s, 0.3); }); };
const thump = (t, v = 1) => { let ph = 0; each(t, 0.45, (i, x) => { ph += (64 - 26 * Math.min(1, x * 4)) / SR; const s = Math.sin(2 * Math.PI * ph) * Math.exp(-x * 8) * 0.3 * v; add(i, s, s, 0.2); }); };

const CH = [[38, [57, 60, 64, 65, 69]], [34, [58, 62, 65, 69, 72]], [41, [57, 60, 64, 67, 69]], [36, [55, 60, 64, 67, 69]]]; // Dm9, Bbmaj7, Fmaj7, C6
const SCALE = [62, 64, 65, 67, 69, 72, 74, 76, 77, 79];
// 0 to 3.5 s: the coin; the piano alone, then the groove comes in at the first cut
chord(0, CH[0][1], 0.9, 3.4); [1, 2, 3, 4, 5, 6].forEach((k) => epiano(k * BEAT, CH[0][1][(k * 3) % 5] + 12, 0.45, k % 2 ? 0.4 : -0.4, 0.9)); sub(0, 38, 3.4, 0.6);
for (let b = 7; b < 44; b++) {
  const t = b * BEAT, run = t >= CUTS[1] && t < CUTS[2];
  const [root, notes] = run ? CH[Math.min(5, Math.floor((t - CUTS[1]) / 1)) % 4] : CH[Math.floor((b - 7) / 8) % 4];
  kick(t, b % 2 ? 0.6 : 1); sub(t, root, 0.45); if (b % 2) snap(t, 0.9); hat(t + 0.25, 0.8); hat(t + 0.375, 0.4);
  if (!run && (b - 7) % 8 === 0) chord(t, notes, 0.65, 3.8);
  if (!run && b % 2 === 0) epiano(t + 0.25, notes[(b / 2) % 5] + 12, 0.3, 0.3, 0.7);
}
CUTS.forEach((t) => { rise(t + 0.2, 0.4, 0.9); flick(t + 0.18, 1.2, 0); sub(t + 0.2, 38, 0.8, 0.7); });
FAN.forEach((t, i) => flick(t, 0.9, (i - 4.5) / 6));
pluck(CLICK, 74, 1); rise(FLY + 0.55, 0.5, 0.7);
KEYS.forEach((t, k) => key(t, 0.7 + (k % 3) * 0.12));
LAYERS.forEach((t, j) => mallet(t, SCALE[2 + j], 0.9, j % 2 ? 0.35 : -0.35));
CHECKS.forEach((t, j) => blip(t, SCALE[4 + j] + 12, 1));
LANDS.forEach((t, k) => { thump(t, 1); chord(t, CH[k % 4][1], 0.75, 1.0); });
// 22 s: the end card, one chord held out
kick(22); sub(22, 38, 2.6, 0.9); chord(22, [...CH[0][1], 74], 1, 2.9); [0, 1, 2, 3].forEach((k) => epiano(22.25 + k * BEAT, CH[0][1][k] + 24, 0.4, k % 2 ? 0.4 : -0.4, 1.2));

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
writeFileSync(new URL("lumeo-post-templates.wav", dir), pcm);
console.log("lumeo-post-templates.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
