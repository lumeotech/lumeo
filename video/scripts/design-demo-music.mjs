// An original track for DesignDemo.tsx, synthesized here so it is ours to use. 100 BPM, with the Holder film's instruments
// (holder-music.mjs) and a song of its own in E minor. It follows the film's scenes (beats below, the same as LEN there):
// plucks run down while "again and again" is deleted and step up with "once.", sixteenths patter while the sentence is
// typed, each layout and each kit gets a stab, and the band stops when the post breaks and comes back on the click.
// Run: node scripts/design-demo-music.mjs  ->  public/audio/lumeo-design-demo.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.6;
const BEATS = { say: 6, type: 9, seven: 7, kits: 5, fix: 9, langs: 7, sizes: 5, end: 6 };
const S = {}; let total = 0;
for (const [k, n] of Object.entries(BEATS)) { S[k] = total; total += n; }
const LEN = Math.round(total * BEAT * SR);
const L = new Float32Array(LEN), R = new Float32Array(LEN), wetL = new Float32Array(LEN), wetR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 41;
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

// E minor ninth, C, G and D: root, then the voicing
const EM = [40, [55, 59, 62, 66, 67]], CM = [36, [55, 59, 62, 64, 67]], GM = [43, [55, 59, 62, 66, 69]], DM = [38, [57, 59, 62, 66, 69]];
const RIFF = [[0, 0], [0.5, 3], [0.75, 2], [1.25, 4], [1.5, 3], [1.75, 1]]; // beat in the cell, note of the voicing
/** Two beats of groove on one chord. `n` is how much of the band plays: 1 pluck and snap, 2 with kick and bass, 3 all. */
const cell = (b, [root, notes], n) => {
  RIFF.forEach(([o, k], i) => pluck(b + o, notes[k] + 12, i ? 0.75 : 1, i % 2 ? 0.35 : -0.35));
  snap(b + 1);
  if (n > 1) { kick(b); kick(b + 0.75, 0.6); kick(b + 1.5, 0.75); bass(b, root, 0.6); bass(b + 0.75, root, 0.3, 0.7); bass(b + 1.25, root + 12, 0.25, 0.7); bass(b + 1.5, root + 7, 0.4, 0.85); }
  if (n > 2) { [0.25, 0.5, 0.75, 1.25, 1.5, 1.75].forEach((o) => shake(b + o, o % 0.5 ? 0.6 : 1)); chord(b + 0.5, notes, 0.35); chord(b + 1.25, notes, 0.25, 0.8); }
};
const stab = (b, [root, notes], v = 1) => { kick(b, v); bass(b, root, 0.5, v); chord(b, notes.map((m) => m + 12), 0.45, 1.2 * v); };

// 1 say it: a held chord, a run down while the letters go, then one step up for each letter of "once."
chord(0, EM[1], 2, 1.1); pluck(0, 79, 0.9); pluck(0.5, 76, 0.7, 0.3); pluck(1, 74, 0.7, -0.3);
[83, 81, 79, 78, 76, 74, 71].forEach((m, i) => pluck(S.say + 1.5 + i * 0.17, m, 0.75, i % 2 ? 0.4 : -0.4));
[71, 74, 76, 79, 83].forEach((m, i) => { pluck(S.say + 3 + i * 0.25, m, 1); snap(S.say + 3 + i * 0.25, 0.35); }); stab(S.say + 4, EM); rise(S.type, 1.2);
// 2 typing: sixteenths under a band that builds, then a breath before the push in
cell(S.type, EM, 1); for (let b = 1; b < 6; b += 0.25) shake(S.type + b, b % 0.5 ? 0.8 : 1.2); cell(S.type + 2, CM, 2); cell(S.type + 4, GM, 2); cell(S.type + 6, DM, 3); kick(S.type + 8); rise(S.seven, 1, 1.4);
// 3 seven layouts: the whole band, with a stab on every turn (beats 1 to 6)
cell(S.seven, EM, 3); cell(S.seven + 2, CM, 3); cell(S.seven + 4, GM, 3); [EM, CM, CM, GM, GM, DM].forEach((c, i) => stab(S.seven + i + 1, c, 0.75)); snap(S.seven + 6.5); snap(S.seven + 6.75, 0.7); rise(S.kits, 0.6);
// 4 your kit: a stab for every card, on the half beats from beat 1
cell(S.kits, CM, 2); [GM, DM, EM, CM, DM].forEach((c, i) => { chord(S.kits + 1 + i * 0.5, c[1].map((m) => m + 12), 0.3, 1.1); pluck(S.kits + 1 + i * 0.5, c[1][4] + 12, 1, i % 2 ? 0.4 : -0.4); }); cell(S.kits + 2, EM, 2); kick(S.kits + 4); rise(S.fix, 0.9);
// 5 break it: the band until the headline lands on the logo (beat 3.1), low notes alone, then everyone on the click (beat 5)
cell(S.fix, EM, 2); kick(S.fix + 2); bass(S.fix + 2, 40, 0.6); [78, 77, 76, 75].forEach((m, i) => pluck(S.fix + 2 + i * 0.25, m, 0.8)); bass(S.fix + 3.1, 34, 1.6, 1.1); chord(S.fix + 3.1, [58, 61, 64], 1.2, 0.9); rise(S.fix + 5, 0.9, 1.2);
stab(S.fix + 5, GM, 1.1); [67, 71, 74, 79, 83, 86].forEach((m, i) => pluck(S.fix + 5.25 + i * 0.125, m, 0.9, i % 2 ? 0.4 : -0.4)); cell(S.fix + 6, CM, 3); kick(S.fix + 8); snap(S.fix + 8.5); rise(S.langs, 0.8);
// 6 languages
cell(S.langs, GM, 3); cell(S.langs + 2, DM, 3); cell(S.langs + 4, EM, 3); kick(S.langs + 6); snap(S.langs + 6.5); rise(S.sizes, 0.8);
// 7 sizes: one hit when the post becomes five (beat 0.75), and the groove
stab(S.sizes + 0.75, CM, 1.1); cell(S.sizes + 1, CM, 3); cell(S.sizes + 3, DM, 2); rise(S.end, 1, 1.3);
// 8 the rays gather, the logo lands at beat 1.5, one long chord
[62, 66, 67, 71, 74, 78].forEach((m, i) => pluck(S.end + i * 0.25, m + 12, 0.8, i % 2 ? 0.5 : -0.5));
kick(S.end + 1.5, 1.1); bass(S.end + 1.5, 43, 2.5, 1.1); chord(S.end + 1.5, [...GM[1], 74], 4.4, 1.6); [67, 71, 74, 79, 83, 86].forEach((m, i) => pluck(S.end + 1.75 + i * 0.25, m, 0.85 - i * 0.1, i % 2 ? 0.4 : -0.4));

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
writeFileSync(new URL("lumeo-design-demo.wav", dir), pcm);
// self-check: no bad samples, and every scene has sound in it
for (const [k, b] of Object.entries(S)) { let e = 0; const a = Math.round(b * BEAT * SR), n = Math.round(BEATS[k] * BEAT * SR); for (let i = a; i < Math.min(LEN, a + n); i++) e += L[i] ** 2; const db = 10 * Math.log10(e / n); if (!(db > -40)) throw new Error(`${k} is silent or broken`); console.log(k, db.toFixed(1), "dB"); }
console.log(`lumeo-design-demo.wav: ${(LEN / SR).toFixed(1)} s, peak before gain ${peak.toFixed(2)}`);
