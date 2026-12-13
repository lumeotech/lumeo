// An original track for HomeFilm.tsx, synthesized here so it is ours to use. 120 BPM in D major, with the instruments of
// design-demo-music.mjs and one of its own: the ball, a wooden note on every landing. The landings are HOPS in the film, in
// seconds here as there, so a change to one is a change to both. The band plays two beats at a time under it.
// Run: node scripts/home-film-music.mjs  ->  public/audio/lumeo-home-film.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.5;
const BEATS = { say: 8, type: 12, checks: 8, kits: 12, wall: 8, proof: 8, foot: 6, end: 8 };
const S = {}; let total = 0;
for (const [k, n] of Object.entries(BEATS)) { S[k] = total; total += n; }
const LEN = Math.round(total * BEAT * SR);
const L = new Float32Array(LEN), R = new Float32Array(LEN), wetL = new Float32Array(LEN), wetR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 41;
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
const TAU = Math.PI * 2, sin = (f, t) => Math.sin(TAU * f * t);

const pluck = (b, m, v = 1, pan = 0) => { const f = hz(m); play(b, 0.7, (t) => (sin(f, t) * Math.exp(-t * 7) + 0.35 * sin(f * 3.93, t) * Math.exp(-t * 26) + 0.12 * sin(f * 9.2, t) * Math.exp(-t * 60)) * Math.min(1, t * 900) * 0.12 * v, pan, 0.4); };
const bass = (b, m, len = 0.5, v = 1) => { const f = hz(m); play(b, len * BEAT, (t) => { const g = f * (1 + 0.5 * Math.exp(-t * 45)); return Math.tanh(sin(g, t) * 1.7 + 0.35 * sin(2 * g, t)) * Math.min(1, t * 300) * Math.exp(-t * 2) * 0.2 * v; }, 0, 0.02); };
const kick = (b, v = 1) => { let ph = 0; play(b, 0.35, (t) => { ph += (48 + 120 * Math.exp(-t * 38)) / SR; return Math.tanh(Math.sin(TAU * ph) * 1.8) * Math.exp(-t * 9) * 0.4 * v; }, 0, 0.02); };
const snap = (b, v = 1) => { let lp = 0, hp = 0; play(b, 0.16, (t) => { const w = rnd(); lp += 0.45 * (w - lp); hp += 0.12 * (lp - hp); return (lp - hp) * (Math.exp(-t * 55) + (t > 0.012 ? 0.7 * Math.exp(-(t - 0.012) * 45) : 0)) * 0.26 * v; }, 0.1, 0.5); };
const shake = (b, v = 1) => { let p = 0; play(b, 0.07, (t) => { const w = rnd(), h = w - p; p = w; return h * Math.min(1, t * 120) * Math.exp(-t * 55) * 0.05 * v; }, -0.25, 0.1); };
const chord = (b, notes, len, v = 1) => notes.forEach((m, k) => { const f = hz(m); let lp = 0, p1 = 0, p2 = 0.4; play(b, len * BEAT, (t) => { p1 = (p1 + f * 1.004 / SR) % 1; p2 = (p2 + f * 0.996 / SR) % 1; lp += (0.05 + 0.16 * Math.exp(-t * 5)) * (p1 + p2 - 1 - lp); return lp * Math.min(1, t * 60) * Math.exp(-t * (len > 3 ? 0.9 : 3.2)) * 0.075 * v; }, (k / (notes.length - 1)) * 0.7 - 0.35, 0.5); });
const rise = (b, len, v = 1) => { let lp = 0; const d = len * BEAT; play(b - len, d, (t) => { const x = t / d; lp += (0.02 + 0.5 * x * x) * (rnd() - lp); return lp * x * x * 0.16 * v; }, 0, 0.4); };

/** The ball: a marimba with a little knock in front. `s` is in seconds, as in HOPS. */
const ball = (s, m, v = 1, pan = 0) => { const f = hz(m); let p = 0; play(s / BEAT, 0.6, (t) => { const w = rnd(), k = (w - p) * Math.exp(-t * 220) * 0.5; p = w; return (sin(f, t) * Math.exp(-t * 9) + 0.5 * sin(f * 4, t) * Math.exp(-t * 34) + 0.16 * sin(f * 10, t) * Math.exp(-t * 80) + k) * Math.min(1, t * 1400) * 0.2 * v; }, pan, 0.45); };

// D, B minor, G and A: root, then the voicing
const DM = [38, [57, 62, 64, 66, 69]], BM = [35, [57, 59, 62, 66, 69]], GM = [43, [55, 59, 62, 66, 69]], AM = [33, [57, 61, 64, 66, 71]];
/** Two beats of groove on one chord. `n` is how much of the band plays: 1 snap and chord, 2 with kick and bass, 3 all. */
const cell = (b, [root, notes], n) => {
  snap(b + 1); chord(b + 0.5, notes, 0.3, 0.9);
  if (n > 1) { kick(b); kick(b + 1, 0.55); bass(b, root, 0.45); bass(b + 0.5, root + 12, 0.22, 0.7); bass(b + 1, root, 0.3, 0.8); bass(b + 1.5, root + 7, 0.35, 0.85); }
  if (n > 2) { [0.25, 0.5, 0.75, 1.25, 1.5, 1.75].forEach((o) => shake(b + o, o % 0.5 ? 0.6 : 1.1)); chord(b + 1.25, notes, 0.2, 0.7); }
};
const stab = (b, [root, notes], v = 1) => { kick(b, v); bass(b, root, 0.5, v); chord(b, notes.map((m) => m + 12), 0.45, 1.1 * v); };

// 1 don't read it: one held chord and two small bounces; everything stops, then the hit
chord(0, DM[1], 2.2, 1); pluck(0, 81, 0.7); ball(1.25, 74); rise(S.say + 4, 1.4, 1.2);
stab(S.say + 4, BM, 1.1); ball(2, 69, 1.2); bass(S.say + 5, 35, 0.8, 0.8); [66, 69, 74].forEach((m, i) => pluck(S.say + 5 + i * 0.33, m, 0.8, i % 2 ? 0.4 : -0.4));
stab(S.say + 6, DM, 1.1); ball(3, 81, 1.2); ball(3.5, 78); rise(S.type, 1);
// 2 a note for each word: up the first line, up again and higher on the second, home on "it"
[[4, 74], [4.5, 76], [5, 78], [5.5, 81], [5.75, 83], [6.5, 78], [6.75, 81], [7, 83], [7.25, 85], [7.5, 86]].forEach(([s, m], i) => ball(s, m, 1.1, i % 2 ? 0.2 : -0.2));
ball(8, 81, 0.8); ball(8.5, 74); ball(9.25, 78);
cell(S.type, DM, 2); cell(S.type + 2, BM, 2); cell(S.type + 4, GM, 3); cell(S.type + 6, AM, 3); cell(S.type + 8, BM, 2); kick(S.type + 10); rise(S.checks, 1.3, 1.2);
// 3 six checks: left low, right high, like a ball between two walls
[74, 81, 76, 83, 78, 85].forEach((m, i) => ball(10 + i * 0.5, m, 1.15, i % 2 ? 0.55 : -0.55)); ball(13, 86, 1.2); ball(13.5, 81);
cell(S.checks, GM, 3); cell(S.checks + 2, AM, 3); cell(S.checks + 4, BM, 3); stab(S.checks + 6, DM); snap(S.checks + 7); rise(S.kits, 0.8);
// 4 five kits: a new chord on each
[[DM, 74], [BM, 78], [GM, 79], [AM, 81], [DM, 86]].forEach(([c, m], i) => { const b = S.kits + i * 2; stab(b, c, 0.7); cell(b, c, 3); ball(14 + i, m, 1.2, (i - 2) * 0.2); ball(14.5 + i, m - 5, 0.8, (i - 2) * 0.2); });
kick(S.kits + 10); snap(S.kits + 11); rise(S.wall, 1.8, 1.4);
// 5 the wall: the whole band, a stab for each kit
[[20, GM, 79], [21.5, AM, 81], [22.5, BM, 83]].forEach(([s, c, m]) => { stab(s / BEAT, c, 1); ball(s, m, 1.2); }); ball(20.75, 74); ball(23.25, 78, 0.8);
cell(S.wall, GM, 3); cell(S.wall + 2, AM, 2); cell(S.wall + 4, BM, 3); cell(S.wall + 6, AM, 3); rise(S.proof, 0.8);
// 6 the proof: the band steps back, and one long note when the figure is there
[[24, 74], [24.5, 69], [25, 78], [26, 81], [26.5, 78]].forEach(([s, m]) => ball(s, m, 1.1)); stab(S.proof, DM, 0.9); cell(S.proof, DM, 1); cell(S.proof + 2, GM, 2); stab(S.proof + 4, BM, 1); cell(S.proof + 4, BM, 1); cell(S.proof + 6, AM, 2); rise(S.foot, 0.9);
// 7 the footer: five quick steps up
[74, 76, 78, 81, 83].forEach((m, i) => { ball(28 + i * 0.5, m, 1.1, (i - 2) * 0.2); snap(S.foot + i + 0.5, 0.4); }); ball(30.4, 78, 0.7); cell(S.foot, GM, 3); cell(S.foot + 2, AM, 3); kick(S.foot + 4); rise(S.end, 1.2, 1.2);
// 8 the ball lands on the grid, jumps once more and is the logo: a run of twelve notes, one for a ray, and a long chord
ball(31, 69, 1.1); bass(S.end, 33, 1.2, 0.8); rise(S.end + 1.5, 1, 1);
kick(S.end + 1.5, 1.1); bass(S.end + 1.5, 38, 2.5, 1.1); chord(S.end + 1.5, [...DM[1], 74], 5.5, 1.6);
[62, 66, 69, 74, 76, 78, 81, 86, 88, 90, 93, 98].forEach((m, i) => pluck(S.end + 1.5 + i * 0.125, m, 0.85 - i * 0.04, i % 2 ? 0.5 : -0.5));
[[4, 81], [4.5, 78], [5, 86]].forEach(([b, m]) => pluck(S.end + b, m, 0.6));

// room: four combs and two all-passes a side
const room = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const d = d0 + tune, buf = new Float32Array(d); let lp = 0; for (let i = 0, j = 0; i < LEN; i++, j = (j + 1) % d) { const y = buf[j]; lp = y * 0.6 + lp * 0.4; buf[j] = src[i] + lp * 0.78; out[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const d = d0 + tune, buf = new Float32Array(d); for (let i = 0, j = 0; i < LEN; i++, j = (j + 1) % d) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; } }
  return out;
};
const rl = room(wetL, 0), rr = room(wetR, 23);
let peak = 0;
for (let i = 0; i < LEN; i++) {
  const fade = Math.min(1, (LEN - i) / (0.5 * SR));
  L[i] = Math.tanh((L[i] + rl[i] * 0.4) * 1.5) * fade; R[i] = Math.tanh((R[i] + rr[i] * 0.4) * 1.5) * fade;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22);
pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
for (let i = 0; i < LEN; i++) { pcm.writeInt16LE(Math.round(L[i] * 0.89 / peak * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(R[i] * 0.89 / peak * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("lumeo-home-film.wav", dir), pcm);
// self-check: no bad samples, and every scene has sound in it
for (const [k, b] of Object.entries(S)) { let e = 0; const a = Math.round(b * BEAT * SR), n = Math.round(BEATS[k] * BEAT * SR); for (let i = a; i < Math.min(LEN, a + n); i++) e += L[i] ** 2; const db = 10 * Math.log10(e / n); if (!(db > -40)) throw new Error(`${k} is silent or broken`); console.log(k, db.toFixed(1), "dB"); }
console.log(`lumeo-home-film.wav: ${(LEN / SR).toFixed(1)} s, peak before gain ${peak.toFixed(2)}`);
