// "Foil", an original 25 s track for the holo card film (HoloFilm.tsx), synthesized here so it is ours to use.
// 120 BPM in E: glassy FM plucks running in sixteenths, a round sub on the downbeats, a dry clap and fine hats. The
// opening is the plucks alone over a held chord; the beat comes in with the first card (3.5 s). Every cut in the film is
// a band of foil sweeping across, and each gets a glint (a high bright chord with a short air rise into it). The maker
// gets a tick for every letter typed and a knock for each layout picked; the end card settles on one held chord.
// Run: node scripts/holo-music.mjs  ->  public/audio/lumeo-holo.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30;
const takes = JSON.parse(readFileSync(new URL("../src/holo-takes.json", import.meta.url), "utf8"));
const CUTS = [105, 285, 450, 570, 600, 630, 660].map((f) => f / FPS), MAKER = 285 / FPS; // as in HoloFilm.tsx
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 41;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

/** A glass pluck: FM with a bright attack that closes fast. */
const pluck = (t, m, v = 1, pan = 0, len = 0.5) => { const f = hz(m); each(t, len, (i, x) => { const s = Math.sin(2 * Math.PI * f * x + 2.2 * Math.exp(-x * 26) * Math.sin(2 * Math.PI * f * 3 * x)) * Math.exp(-x * 7) * Math.min(1, x * 1500) * 0.07 * v; add(i, s * (1 - pan), s * (1 + pan), 0.45); }); };
/** A held chord of soft sines with a slow shimmer. */
const pad = (t, notes, len, v = 1) => notes.forEach((m, k) => { const f = hz(m), pan = (k / (notes.length - 1 || 1)) * 0.8 - 0.4; each(t, len, (i, x) => { const env = Math.min(1, x / 0.35) * Math.min(1, (len - x) / 0.5); const s = (Math.sin(2 * Math.PI * f * x) + 0.25 * Math.sin(2 * Math.PI * f * 2.003 * x + Math.sin(x * 5))) * env * 0.022 * v; add(i, s * (1 - pan), s * (1 + pan), 0.6); }); });
const sub = (t, m, len = 0.42, v = 1) => { let ph = 0; const f = hz(m); each(t, len, (i, x) => { ph = (ph + f / SR) % 1; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.4) * Math.min(1, x * 400) * Math.min(1, (len - x) / 0.03) * 0.2 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.28, (i, x) => { ph += (46 + 110 * Math.exp(-x * 45)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.7) * Math.exp(-x * 11) * 0.36 * v; add(i, s, s); }); };
const hat = (t, v = 1) => { let p = 0; each(t, 0.06, (i, x) => { const w = rnd(), s = (w - p) * Math.exp(-x * 90) * 0.045 * v; p = w; add(i, s * 0.8, s * 1.1, 0.1); }); };
const clap = (t, v = 1) => { let lp = 0; each(t, 0.2, (i, x) => { const w = rnd(); lp += 0.35 * (w - lp); const s = (w - lp) * (Math.exp(-x * 30) * 0.6 + ([0, 0.01, 0.021].some((o) => x >= o && x < o + 0.005) ? 0.9 : 0)) * 0.09 * v; add(i, s, s, 0.45); }); };
/** A key or a click: a short knock. */
const tick = (t, v = 1, tone = 1) => each(t, 0.04, (i, x) => { const s = (rnd() * Math.exp(-x * 600) * 0.4 + Math.sin(2 * Math.PI * 1900 * tone * x) * Math.exp(-x * 160)) * 0.05 * v; add(i, s, s, 0.15); });
/** Air rising into a cut, then a bright chord as the band of foil passes. */
const glint = (t, top) => {
  let lp = 0, hp = 0; each(t - 0.35, 0.5, (i, x) => { const k = Math.min(1, x / 0.35) ** 2 * (x > 0.35 ? Math.max(0, 1 - (x - 0.35) / 0.15) : 1); lp += (0.04 + 0.4 * k) * (rnd() - lp); hp += 0.03 * (lp - hp); const s = (lp - hp) * k * 0.16; add(i, s, s, 0.3); });
  [0, 7, 12, 16].forEach((d, k) => pluck(t + 0.2 + k * 0.025, top + d, 0.9, k % 2 ? 0.5 : -0.5, 1.4));
};

const CH = [[40, [64, 68, 71, 75, 78]], [37, [61, 64, 68, 71, 75]], [45, [64, 69, 73, 75, 78]], [47, [63, 66, 68, 71, 75]]]; // E maj9, C#m9, A maj9, B6
/** Sixteenths up and down the chord, `n` beats from beat `b`. */
const run = (b, n, notes, v = 1) => { const up = [...notes, ...notes.slice(1, -1).reverse()]; for (let k = 0; k < n * 4; k++) pluck((b + k / 4) * BEAT, up[k % up.length] + (k % 8 >= 6 ? 12 : 0), (k % 4 ? 0.55 : 0.9) * v, (k % 2 ? 0.35 : -0.35), 0.32); };
const groove = (b, n, root, full = true) => { for (let k = 0; k < n; k++) { const t = (b + k) * BEAT; kick(t, k % 2 ? 0.8 : 1); sub(t, root, 0.4); if (full) { hat(t + 0.25); hat(t + 0.125, 0.4); hat(t + 0.375, 0.5); if ((b + k) % 2) clap(t); } } };

// 0 to 3.5 s: the coin; plucks over a held chord, no drums
pad(0, CH[0][1], 3.6, 1.1); run(0, 7, CH[0][1], 0.7); sub(0, 40, 3.4, 0.5);
// 3.5 s on: one chord per two bars, the beat under all the cards
for (let b = 7; b < 44; b++) { const [root, notes] = CH[Math.floor((b - 7) / 8) % 4]; groove(b, 1, root, b < 43); run(b, 1, notes, 0.8); if ((b - 7) % 8 === 0) pad(b * BEAT, notes, 4.1, 0.8); }
// the maker: a tick for each letter, a knock for each layout
const m = takes.maker;
for (let k = m.type; k < m.typed; k++) tick(MAKER + k / FPS, 0.9, 1 + (k % 3) * 0.08);
for (const k of [m.big, m.badge]) { tick(MAKER + k / FPS, 2, 0.6); kick(MAKER + k / FPS, 0.5); }
CUTS.forEach((t, k) => glint(t, 76 + [0, 2, -1, 4, 5, 7, 0][k]));
// 22 s: the end card, one chord held out
kick(22); sub(22, 40, 2.4, 0.9); pad(22, [...CH[0][1], 83], 3, 1.3); run(22, 4, CH[0][1], 0.55);

/* ---------- a short room on the send ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.55 + lp * 0.45; buf[j] = src[i] + lp * 0.8; j = (j + 1) % n; out[i] += y * 0.25; } }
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
writeFileSync(new URL("lumeo-holo.wav", dir), pcm);
console.log("lumeo-holo.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
