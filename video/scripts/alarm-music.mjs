// An original track for the film in AlarmFilm.tsx, synthesized here so it is ours to use. 120 BPM in D major, with the
// instruments of ecosystem-music.mjs. The band stops for a beat and a half before the real coin is found.
// Run: node scripts/alarm-music.mjs  ->  public/audio/lumeo-alarm.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.5;
const BEATS = { open: 3, five: 4, game: 6, lists: 5, live: 6, call: 5, alarm: 8, end: 8 };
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

/** The ball: a marimba with a little knock in front. `s` is in seconds, as in the film. */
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

// 1 one coin, then five
chord(0, DM[1], 3, 1.1); bass(0, 38, 1.5, 0.8); [[0, 74], [1, 78], [2, 81]].forEach(([b, m]) => pluck(b, m, 0.9)); rise(S.five, 1.5, 1.1);
stab(S.five, GM, 1.1); [0, 1, 2, 3, 4].forEach((i) => ball(S.five * BEAT + i * 0.07, 74, 1, i / 2.5 - 0.8)); cell(S.five, GM, 2); cell(S.five + 2, AM, 3); rise(S.game, 1.5, 1);
// 2 the shell game: a run that keeps changing sides, one turn for each swap
[BM, GM, AM].forEach((c, i) => cell(S.game + i * 2, c, 3));
Array.from({ length: 24 }, (_, i) => pluck(S.game + i * 0.25, 71 + [0, 3, 7, 10, 12, 10, 7, 3][i % 8] + (i > 15 ? 5 : 0), 0.75, i % 2 ? 0.6 : -0.6));
Array.from({ length: 6 }, (_, i) => ball(S.game * BEAT + 0.3 + i * 0.42, [78, 81, 79, 83, 81, 86][i], 1.1, i % 2 ? 0.5 : -0.5));
// 3 the same note under every coin: they all say the same
stab(S.lists, GM, 1); cell(S.lists, GM, 3); cell(S.lists + 2, DM, 3); kick(S.lists + 4); snap(S.lists + 4.5); chord(S.lists + 4, AM[1], 1, 1);
[0, 1, 2, 3, 4].forEach((i) => ball(S.lists * BEAT + 0.4 + i * 0.125, 79, 1, i / 2.5 - 0.8)); rise(S.live, 1, 0.9);
// 4 four times no, a hole, and the one
stab(S.live, BM, 1); bass(S.live + 0.5, 35, 0.8, 0.8); [0, 1, 2, 3].forEach((i) => { const b = S.live + 1.5 + i * 0.5; ball(b * BEAT, 66 - i * 2, 1.2, i / 1.5 - 1); kick(b, 0.6); });
rise(S.live + 4.5, 1.3, 1.5);
stab(S.live + 4.5, DM, 1.3); [74, 78, 81, 86].forEach((m, i) => ball((S.live + 4.5) * BEAT + i * 0.06, m, 1.1, i / 3 - 0.5)); chord(S.live + 4.5, DM[1], 1.5, 1.4);
// 5 the rule, in two lines
stab(S.call, BM, 1.1); cell(S.call, BM, 3); cell(S.call + 2, GM, 3); kick(S.call + 4); snap(S.call + 4.5); chord(S.call + 4, AM[1], 1, 1.1); [0, 1, 2, 3].forEach((i) => ball(S.call * BEAT + 0.5, 62 + [0, 4, 7, 11][i], 0.7)); rise(S.alarm, 1.4, 1.3);
// 6 the alarm: two notes, twice, like a bell that knows your name
stab(S.alarm, DM, 1.2); [DM, BM, GM, AM].forEach((c, i) => cell(S.alarm + i * 2, c, i === 3 ? 2 : 3));
[[2, 81], [2.25, 86], [3.5, 81], [3.75, 86]].forEach(([b, m]) => ball((S.alarm + b) * BEAT, m, 1.4)); [4.5, 5, 5.5, 6, 6.5].forEach((b, i) => pluck(S.alarm + b, [74, 78, 81, 83, 86][i], 0.8, i / 4 - 0.5)); rise(S.end, 1.6, 1.4);
// 7 the name
kick(S.end, 1.1); bass(S.end, 38, 2.5, 1.1); chord(S.end, [...DM[1], 74], 7, 1.6); ball(S.end * BEAT, 81, 1.3); ball(S.end * BEAT + 0.25, 86, 1.3);
[62, 66, 69, 74, 78, 81].forEach((m, i) => pluck(S.end + 1 + i * 0.25, m, 0.7, i % 2 ? 0.5 : -0.5)); ball(S.end * BEAT + 1, 86, 0.8);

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
writeFileSync(new URL("lumeo-alarm.wav", dir), pcm);
// self-check: no bad samples, and every scene has sound in it
for (const [k, b] of Object.entries(S)) { let e = 0; const a = Math.round(b * BEAT * SR), n = Math.round(BEATS[k] * BEAT * SR); for (let i = a; i < Math.min(LEN, a + n); i++) e += L[i] ** 2; const db = 10 * Math.log10(e / n); if (!(db > -40)) throw new Error(`${k} is silent or broken`); console.log(k, db.toFixed(1), "dB"); }
console.log(`lumeo-alarm.wav: ${(LEN / SR).toFixed(1)} s, peak before gain ${peak.toFixed(2)}`);
