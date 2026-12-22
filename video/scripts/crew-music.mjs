// "Exposure", an original 25 s track for the crew film (CrewFilm.tsx), synthesized here so it is ours to use.
// 120 BPM, D minor: a soft kick, a rim on two and four, a sub bass and glassy plucks. Every iris cut gets a camera
// shutter, the phone's countdown gets three beeps and a shutter, each picture that turns gets a rising note, and the
// files landing on the wall get a thump. Times come from crew-takes.json the way the film reads them.
// Run: node scripts/crew-music.mjs  ->  public/audio/lumeo-crew.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30;
const { takes } = JSON.parse(readFileSync(new URL("../src/crew-takes.json", import.meta.url), "utf8"));
// as in CrewFilm.tsx
const B = 15, START = { open: 0, lead: 8 * B, join: 15 * B, grade: 28 * B, wall: 36 * B, end: 44 * B }, CUT = 14;
const CLIP = { lead: { from: 30, rate: 1.7 }, join: { from: 18, rate: 1.2 }, wall: { from: 30, rate: 1.6 } };
const mark = (take, m) => (START[take] + Math.round((takes[take][m] - CLIP[take].from) / CLIP[take].rate)) / FPS;

const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 41;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (46 + 100 * Math.exp(-x * 38)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.6) * Math.exp(-x * 10) * 0.42 * v; add(i, s, s); }); };
const rim = (t, v = 1) => each(t, 0.06, (i, x) => { const s = (Math.sin(2 * Math.PI * 1720 * x) * 0.6 + rnd() * 0.4) * Math.exp(-x * 120) * 0.07 * v; add(i, s * 0.8, s * 1.1, 0.3); });
const hat = (t, v = 1) => { let p = 0; each(t, 0.08, (i, x) => { const w = rnd(), s = (w - p) * Math.exp(-x * 70) * 0.04 * v; p = w; add(i, s, s * 0.9, 0.05); }); };
const sub = (t, m, len, v = 1) => { let ph = 0; const f = hz(m); each(t, len, (i, x) => { ph = (ph + f / SR) % 1; const env = Math.min(1, x * 200) * Math.min(1, (len - x) / 0.03); const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.3) * env * 0.2 * v; add(i, s, s); }); };
/** A glassy pluck: a sine with a bright partial that dies first. */
const pluck = (t, m, v = 1, len = 0.9, pan = 0) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 4.5) + 0.45 * Math.sin(2 * Math.PI * f * 3 * x) * Math.exp(-x * 16) + 0.2 * Math.sin(2 * Math.PI * f * 5.02 * x) * Math.exp(-x * 30)) * Math.min(1, x * 800) * 0.055 * v; add(i, s * (1 - pan), s * (1 + pan), 0.45); }); };
/** A camera shutter: the blades closing, a short metal ring, and the blades opening. */
const shutter = (t, v = 1) => [0, 0.075].forEach((o, k) => { let lp = 0; each(t + o, 0.07, (i, x) => { const w = rnd(); lp += 0.5 * (w - lp); const s = ((w - lp) * Math.exp(-x * 160) * 0.9 + Math.sin(2 * Math.PI * (k ? 2900 : 2400) * x) * Math.exp(-x * 140) * 0.35) * 0.16 * v; add(i, s * (k ? 0.8 : 1.2), s * (k ? 1.2 : 0.8), 0.2); }); });
/** The phone's countdown beep. */
const beep = (t, m, v = 1) => each(t, 0.14, (i, x) => { const s = Math.sin(2 * Math.PI * hz(m) * x) * Math.min(1, x * 400) * Math.min(1, (0.14 - x) * 60) * 0.06 * v; add(i, s, s, 0.2); });
/** Air drawn in as the iris closes. */
const draw = (t, v = 1) => { let lp = 0; each(t - 0.3, 0.36, (i, x) => { const k = x / 0.36; lp += (0.02 + 0.3 * k * k) * (rnd() - lp); const s = lp * k * k * 0.12 * v; add(i, s * (1.2 - k * 0.4), s * (0.8 + k * 0.4), 0.3); }); };

const CH = { dm: [38, [62, 65, 69, 72]], bb: [34, [62, 65, 70, 74]], f: [41, [60, 65, 69, 72]], c: [36, [60, 64, 67, 72]], gm: [43, [62, 65, 70, 74]] };
/** `n` beats of the groove from beat `b`, a chord's notes picked across the bar. */
const groove = (b, n, [root, notes], { drums = true, pick = true } = {}) => {
  for (let k = 0; k < n; k++) {
    const t = (b + k) * BEAT;
    if (drums) { kick(t, k % 2 ? 0.8 : 1); hat(t + 0.25); if ((b + k) % 2) rim(t); }
    sub(t, root, 0.42, 0.9);
    if (pick) { pluck(t + 0.25, notes[(b + k) % 4], 0.8, 0.7, (k % 2 ? 0.3 : -0.3)); if (k % 2) pluck(t + 0.375, notes[(b + k + 2) % 4] + 12, 0.4, 0.4, 0.2); }
  }
};

// 0 to 4 s: five selfies drop in, one pluck each; no drums yet
groove(0, 8, CH.dm, { drums: false });
[0, 1, 2, 3, 4].forEach((i) => pluck((6 + i * 6) / FPS, [62, 65, 69, 72, 74][i], 1.1, 1.2, i * 0.15 - 0.3));
// 4 s on: the groove
const PLAN = [CH.dm, CH.bb, CH.f, CH.c];
for (let bar = 2; bar < 11; bar++) groove(bar * 4, 4, PLAN[bar % 4]);
groove(44, 6, CH.dm, { drums: false });
// the cuts
for (const k of ["lead", "join", "grade", "wall", "end"]) { draw(START[k] / FPS + 0.2); shutter(START[k] / FPS + 0.18, 1.1); }
// the phone counts down and takes the picture
const count = mark("join", "count"), taken = mark("join", "taken");
[0, 1, 2].forEach((k) => beep(count + (k * 30) / CLIP.join.rate / FPS, 81));
beep(taken - 0.02, 86, 1.2); shutter(taken, 1.5);
// five pictures turn, a rising note for each
[0, 1, 2, 3, 4].forEach((i) => { const t = (START.grade + B + i * 10 + 7) / FPS; pluck(t, [69, 72, 74, 77, 81][i], 1.2, 1.1, i * 0.15 - 0.3); hat(t, 1.4); });
// files land on the wall, then the square and wide layouts
for (const m of ["rest", "square", "wide"]) { const t = mark("wall", m); kick(t, 0.7); pluck(t, 74, 0.9); }
// the end card: header, URL, CA
kick(22); pluck(22, 62, 1.2, 2); pluck(22 + 16 / FPS, 69, 1, 1.6); pluck(22 + 26 / FPS, 74, 1, 2.2); pluck(23, 77, 0.8, 1.8);

/* ---------- a short room on the send ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.6 + lp * 0.4; buf[j] = src[i] + lp * 0.78; j = (j + 1) % n; out[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
  return out;
};
const vl = verb(sL, 0), vr = verb(sR, 23);
let peak = 0;
for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / at(0.9), i / at(0.004)); L[i] = Math.tanh((L[i] + vl[i] * 0.4) * 1.5) * fade; Rr[i] = Math.tanh((Rr[i] + vr[i] * 0.4) * 1.5) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); }
const gain = 0.89 / peak, pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
let rms = 0;
for (let i = 0; i < LEN; i++) { const l = L[i] * gain, r = Rr[i] * gain; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("lumeo-crew.wav", dir), pcm);
console.log("lumeo-crew.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS", { count: count.toFixed(2), taken: taken.toFixed(2) });
