// An original track for BrandGameFilm.tsx, synthesized here so it is ours to use. 120 BPM in E minor, square-wave arcade
// lead over a dry drum kit. It is written round the picture: every wall that breaks in the film (brand-game-beats.json)
// gets a crash and one note, each a step higher than the last while the streak holds; the one miss drops the band out.
// Run: node scripts/brand-game-music.mjs  ->  public/audio/lumeo-brand-game.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const { total, breaks, thuds, miss, walls, ticks, land } = JSON.parse(readFileSync(new URL("../src/brand-game-beats.json", import.meta.url), "utf8"));
const SR = 44100, BEAT = 0.5, LEN = Math.round(total * BEAT * SR);
const L = new Float32Array(LEN), R = new Float32Array(LEN), wetL = new Float32Array(LEN), wetR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), TAU = Math.PI * 2, sin = (f, t) => Math.sin(TAU * f * t);
let seed = 77;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
/** A sound at `beat`, `dur` seconds long; `f(seconds in)` gives its sample. */
const play = (beat, dur, f, pan = 0, send = 0.2) => {
  const n0 = Math.round(beat * BEAT * SR), n = Math.round(dur * SR);
  for (let i = 0; i < n && n0 + i < LEN; i++) {
    if (n0 + i < 0) continue;
    const v = f(i / SR) * Math.min(1, (n - i) / 200), l = v * (1 - pan), r = v * (1 + pan);
    L[n0 + i] += l; R[n0 + i] += r; wetL[n0 + i] += l * send; wetR[n0 + i] += r * send;
  }
};

const kick = (b, v = 1) => { let ph = 0; play(b, 0.3, (t) => { ph += (46 + 150 * Math.exp(-t * 42)) / SR; return Math.tanh(Math.sin(TAU * ph) * 2.2) * Math.exp(-t * 10) * 0.42 * v; }, 0, 0.02); };
const clap = (b, v = 1) => { let lp = 0, hp = 0; play(b, 0.18, (t) => { const w = rnd(); lp += 0.5 * (w - lp); hp += 0.16 * (lp - hp); return (lp - hp) * (Math.exp(-t * 60) + (t > 0.011 ? 0.8 * Math.exp(-(t - 0.011) * 38) : 0)) * 0.24 * v; }, 0, 0.35); };
const hat = (b, v = 1) => { let p = 0; play(b, 0.05, (t) => { const w = rnd(), h = w - p; p = w; return h * Math.exp(-t * 90) * 0.055 * v; }, 0.25, 0.05); };
const bass = (b, m, len = 0.4, v = 1) => { const f = hz(m); let lp = 0; play(b, len * BEAT, (t) => { const s = (f * t) % 1; lp += (0.03 + 0.22 * Math.exp(-t * 16)) * (2 * s - 1 - lp); return Math.tanh(lp * 1.8 + sin(f, t) * 0.7) * Math.min(1, t * 500) * 0.17 * v; }, 0, 0.02); };
/** A square wave with a softened edge: the arcade voice. */
const chip = (b, m, len = 0.4, v = 1, pan = 0) => { const f = hz(m); let lp = 0; play(b, len * BEAT, (t) => { const s = (f * t) % 1 < 0.25 + 0.12 * Math.sin(t * 9) ? 1 : -1; lp += 0.32 * (s - lp); return lp * Math.min(1, t * 700) * Math.exp(-t * 5) * 0.06 * v; }, pan, 0.4); };
const bell = (b, m, v = 1, pan = 0) => { const f = hz(m); play(b, 1.1, (t) => (sin(f, t) * Math.exp(-t * 4.5) + 0.5 * sin(f * 2.01, t) * Math.exp(-t * 9) + 0.25 * sin(f * 5.4, t) * Math.exp(-t * 30)) * Math.min(1, t * 1500) * 0.17 * v, pan, 0.5); };
/** The wall: a low thump, a hard crack, and pieces that rain down after it. */
const crash = (b, v = 1) => {
  let lp = 0, lo = 0; play(b, 0.9, (t) => { const w = rnd(); lp += (0.08 + 0.6 * Math.exp(-t * 14)) * (w - lp); lo += 0.05 * (lp - lo); return (lp - lo) * Math.exp(-t * 7) * 0.62 * v; }, 0, 0.35);
  kick(b, 1.15 * v); play(b, 0.5, (t) => sin(38 + 30 * Math.exp(-t * 20), t) * Math.exp(-t * 7) * 0.3 * v, 0, 0);
  for (let i = 0; i < 16; i++) { const at = 0.05 + 0.42 * Math.abs(rnd()), f = 1700 + 3200 * Math.abs(rnd()), p = rnd() * 0.7; play(b + at / BEAT, 0.09, (t) => sin(f, t) * Math.exp(-t * 70) * 0.05 * v * (1 - at), p, 0.4); }
};
const thud = (b, v = 1) => { let lp = 0; play(b, 0.4, (t) => { lp += 0.12 * (rnd() - lp); return (sin(62 + 40 * Math.exp(-t * 30), t) * Math.exp(-t * 11) * 0.5 + lp * Math.exp(-t * 24) * 0.5) * v; }, 0, 0.25); };
const rise = (b, len, v = 1) => { let lp = 0; const d = len * BEAT; play(b - len, d, (t) => { const x = t / d; lp += (0.03 + 0.5 * x * x) * (rnd() - lp); return lp * x * x * 0.2 * v; }, 0, 0.4); };
const click = (b, v = 1) => play(b, 0.03, (t) => sin(2100, t) * Math.exp(-t * 160) * 0.22 * v, 0.1, 0.15);

// Em, C, G, D: two beats each
const CH = [[28, [64, 67, 71, 76]], [24, [64, 67, 72, 76]], [31, [62, 67, 71, 74]], [26, [62, 66, 69, 74]]];
const NOTES = [76, 78, 79, 83, 86, 88, 90, 91, 95, 98, 100];
/** Where the band is silent: from the miss until the wall after it breaks. A wall with a headline leaves it bass and hats. */
const quiet = (b) => (b >= miss[0] && b < miss[1]) || b < walls[0][1] || b >= land, bare = (b) => walls.some(([a, z]) => b >= a && b < z) || (b >= ticks[0] && b < ticks[1]);
for (let b = 0; b < total; b += 0.5) {
  const [root, notes] = CH[Math.floor(b / 2) % 4], whole = b % 1 === 0;
  if (quiet(b)) continue;
  hat(b, whole ? 0.6 : 1); hat(b + 0.25, 0.4);
  bass(b, root + (whole ? 0 : 12), 0.38, whole ? 1 : 0.7);
  if (bare(b)) { if (whole) click(b, 0.5); continue; }
  if (whole) kick(b, b % 2 ? 0.7 : 1); if (b % 2 === 1) clap(b);
  for (const o of [0, 0.25]) { const i = Math.round((b + o) * 4); chip(b + o, notes[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]] + 12, 0.22, o ? 0.55 : 0.8, i % 2 ? 0.4 : -0.4); }
}
// the opening: a pulse, and the coin against a wall that does not open
for (let b = 0; b < walls[0][1]; b++) { bass(b, 28, 0.6, 0.8); hat(b + 0.5, 0.7); }
bell(0, 76, 0.5, -0.2); bell(1, 71, 0.4, 0.2);
for (const t of thuds) thud(t, 1);
for (const [, z] of walls) rise(z, 1.6, 1.3);
let up = 0;
for (const b of breaks) {
  if (b >= miss[1] && b - miss[1] < 0.01) up = 0; // the streak starts again
  crash(b); const n = NOTES[Math.min(NOTES.length - 1, up++)]; bell(b, n, 1.05); bell(b + 0.25, n + 7, 0.6, 0.35); bell(b + 0.5, n + 12, 0.4, -0.35);
}
thud(miss[0], 1.5); [0, 0.25, 0.5].forEach((o, i) => chip(miss[0] + o, 64 - i * 4, 0.3, 2.2)); for (let b = Math.ceil(miss[0]) + 1; b < miss[1]; b++) click(b, 0.8); rise(miss[1], 1.5, 1);
// the end: the coin drops into its own opening
thud(land, 1.1); kick(land, 1.2); [64, 71, 76, 79, 83, 88].forEach((m, i) => bell(land + i * 0.125, m, 0.8, i % 2 ? 0.4 : -0.4)); bass(land, 28, 5, 1); [52, 59, 64, 67, 71].forEach((m, i) => play(land, 2.6, (t) => sin(hz(m) * (1 + i * 0.0007), t) * Math.min(1, t * 30) * Math.exp(-t * 1.3) * 0.05, i * 0.2 - 0.4, 0.5));

// room: four combs and two all-passes a side
const room = (src, tune) => {
  const o = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const d = d0 + tune, buf = new Float32Array(d); let lp = 0; for (let i = 0, j = 0; i < LEN; i++, j = (j + 1) % d) { const y = buf[j]; lp = y * 0.6 + lp * 0.4; buf[j] = src[i] + lp * 0.74; o[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const d = d0 + tune, buf = new Float32Array(d); for (let i = 0, j = 0; i < LEN; i++, j = (j + 1) % d) { const b = buf[j], x = o[i]; buf[j] = x + b * 0.5; o[i] = b - x * 0.5; } }
  return o;
};
const rl = room(wetL, 0), rr = room(wetR, 23); let peak = 0;
for (let i = 0; i < LEN; i++) {
  const fade = Math.min(1, (LEN - i) / (0.6 * SR));
  L[i] = Math.tanh((L[i] + rl[i] * 0.35) * 1.35) * fade; R[i] = Math.tanh((R[i] + rr[i] * 0.35) * 1.35) * fade;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22);
pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
for (let i = 0; i < LEN; i++) { pcm.writeInt16LE(Math.round(L[i] * 0.89 / peak * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(R[i] * 0.89 / peak * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true }); writeFileSync(new URL("lumeo-brand-game.wav", dir), pcm);
// self-check: the 40 ms after every break are louder than the 40 ms before it
const level = (a) => { let e = 0; const n = Math.round(0.04 * SR), s = Math.round(a * SR); for (let i = Math.max(0, s); i < s + n; i++) e += L[i] ** 2; return 10 * Math.log10(e / n + 1e-9); };
for (const b of breaks) { const up = level(b * BEAT) - level(b * BEAT - 0.045); if (up < 2) throw new Error(`the break at beat ${b} does not stand out: ${up.toFixed(1)} dB`); }
console.log(`lumeo-brand-game.wav: ${(LEN / SR).toFixed(1)} s, ${breaks.length} breaks, peak before gain ${peak.toFixed(2)}`);
