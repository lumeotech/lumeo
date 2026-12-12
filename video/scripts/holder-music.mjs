// An original track for HolderFilm.tsx, synthesized here so it is ours to use. 100 BPM with swung sixteenths: a wooden
// pluck, finger snaps and a rubbery bass. It follows the film's scenes (beats below, the same lengths as LEN there): a
// two-beat cell per scene, and where a scene has a beat left over the band stops and the next cut lands on the silence.
// Run: node scripts/holder-music.mjs  ->  public/audio/lumeo-holders.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.6;
const BEATS = { why: 6, hold: 7, tools: 7, set: 6, ai: 5, pick: 7, free: 4, end: 6 };
const S = {}; let total = 0;
for (const [k, n] of Object.entries(BEATS)) { S[k] = total; total += n; }
const LEN = Math.round(total * BEAT * SR);
const L = new Float32Array(LEN), R = new Float32Array(LEN), wetL = new Float32Array(LEN), wetR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 29;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
/** A sound at `beat`, `dur` seconds long; `f(seconds in)` gives its sample. Positions between sixteenths are swung. */
const play = (beat, dur, f, pan = 0, send = 0.2) => {
  const six = Math.round((beat % 1) * 4), n0 = Math.round((beat + (six % 2 ? 0.045 : 0)) * BEAT * SR), n = Math.round(dur * SR);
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

// D minor ninth to G, C and A minor: root, then the voicing
const DM = [38, [57, 60, 64, 65, 69]], G = [43, [59, 62, 65, 69, 71]], CM = [36, [55, 59, 62, 64, 67]], AM = [45, [55, 60, 64, 67, 71]];
const RIFF = [[0, 2], [0.75, 4], [1, 3], [1.5, 1], [1.75, 2]]; // beat in the cell, note of the voicing
/** Two beats of groove on one chord. `n` is how much of the band plays: 1 pluck and snap, 2 with kick and bass, 3 all. */
const cell = (b, [root, notes], n) => {
  RIFF.forEach(([o, k], i) => pluck(b + o, notes[k] + 12, i ? 0.8 : 1, i % 2 ? 0.35 : -0.35));
  snap(b + 1);
  if (n > 1) { kick(b); kick(b + 1.25, 0.7); bass(b, root, 0.7); bass(b + 0.75, root + 12, 0.25, 0.7); bass(b + 1.5, root + 7, 0.4, 0.85); }
  if (n > 2) { [0.25, 0.5, 0.75, 1.25, 1.5, 1.75].forEach((o) => shake(b + o, o % 0.5 ? 0.6 : 1)); chord(b + 0.5, notes, 0.4); chord(b + 1.75, notes, 0.25, 0.8); }
};

// 1 the question: plucks alone, a hole for the coin's fall (it lands at 0.95 s), then the riff with snaps
pluck(0, 81, 0.9); pluck(0.5, 77, 0.8, 0.3); pluck(0.75, 76, 0.7, -0.3);
[0, 0.5, 1].forEach((o, i) => pluck(S.why + 1.583 + o * 0.667, [69, 76, 81][i], 0.9 - i * 0.2)); // with each bounce
cell(3, DM, 1); pluck(5, 74); pluck(5.25, 76, 0.8); rise(S.hold, 1);
// 2 hold 1M, then the band stops while the key turns
cell(S.hold, DM, 2); cell(S.hold + 2, G, 2); cell(S.hold + 4, CM, 3); kick(S.hold + 6); rise(S.tools, 0.9, 1.3);
// 3 new tools: everyone, with a stab on each flip (beats 3, 4 and 5)
cell(S.tools, AM, 3); cell(S.tools + 2, DM, 3); cell(S.tools + 4, G, 3); [3, 4, 5].forEach((b, i) => chord(S.tools + b, [DM, G, CM][i][1].map((m) => m + 12), 0.5, 1.1)); kick(S.tools + 6); snap(S.tools + 6.5); snap(S.tools + 6.75, 0.7);
// 4 the set
chord(S.set, CM[1], 2, 1.3); cell(S.set, CM, 3); cell(S.set + 2, AM, 3); cell(S.set + 4, DM, 3); rise(S.ai, 1);
// 5 three times the AI: one hit when the coin lands (beat 1), three quick ones when the request becomes three (from 2.25)
cell(S.ai, AM, 1); kick(S.ai + 1, 1.1); bass(S.ai + 1, 45, 0.6); [0, 1, 2].forEach((i) => { chord(S.ai + 2.25 + i * 0.25, AM[1].map((m) => m + i * 5), 0.25, 1.3); pluck(S.ai + 2.25 + i * 0.25, 81 + i * 5, 1, i - 1 && (i - 1) * 0.5); }); kick(S.ai + 2.25, 1.1); cell(S.ai + 3, CM, 3); rise(S.pick, 0.9, 1.1);
// 6 the vote: thinner, so the click is heard (it is at beat 3.9)
cell(S.pick, G, 2); cell(S.pick + 2, CM, 1); chord(S.pick + 4, AM[1], 1.5); cell(S.pick + 4, AM, 2); rise(S.free, 0.9, 1.2);
// 7 free stays free: one hit for each hop, climbing
[[0, G, 79], [1, AM, 81], [2, CM, 83], [3, DM, 86]].forEach(([b, c, m]) => { kick(S.free + b, 1.1); bass(S.free + b, c[0], 0.5); chord(S.free + b, c[1], 0.45, 1.2); pluck(S.free + b, m, 1.1); snap(S.free + b + 0.5, 0.7); });
// 8 the end: the groove once more, then one long chord
cell(S.end, CM, 3); chord(S.end, CM[1], 2, 1.2); cell(S.end + 2, G, 2); kick(S.end + 4); bass(S.end + 4, 36, 2); chord(S.end + 4, [...CM[1], 74], 4, 1.5); [67, 71, 74, 79, 83].forEach((m, i) => pluck(S.end + 4 + i * 0.25, m, 0.9 - i * 0.1, i % 2 ? 0.4 : -0.4));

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
writeFileSync(new URL("lumeo-holders.wav", dir), pcm);
// self-check: no bad samples, and every scene has sound in it
for (const [k, b] of Object.entries(S)) { let e = 0; const a = Math.round(b * BEAT * SR), n = Math.round(BEATS[k] * BEAT * SR); for (let i = a; i < Math.min(LEN, a + n); i++) e += L[i] ** 2; const db = 10 * Math.log10(e / n); if (!(db > -40)) throw new Error(`${k} is silent or broken`); console.log(k, db.toFixed(1), "dB"); }
console.log(`lumeo-holders.wav: ${(LEN / SR).toFixed(1)} s, peak before gain ${peak.toFixed(2)}`);
