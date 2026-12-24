// Two original 15 s tracks, synthesized here so they are ours, for the Marble drop film (RealMarblesFilm.tsx) and the
// Hidden logo film (RealHiddenFilm.tsx). Run: node scripts/real-marbles-hidden-music.mjs
// "Glass rain", 116 BPM in E major: a kalimba, a round bass and a soft kick; glass marbles click thicker and thicker as they
// pour in shots 2 and 3, thin out as the last ones land, then one bell chord on "It's your logo". Each cut is a door rolling.
// "Two eyes", 96 BPM in A minor: one pulse in the left ear and the same pulse a hair later in the right, as the picture is
// itself and a shifted copy. In the reveal a tone slides until the two agree, then the full chord opens. Each cut is a
// run of nine woodblock ticks, left, right, left.
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, LEN = 15 * SR, sec = (f) => f / 30;
let L, Rr, sL, sR, seed;
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (45 + 95 * Math.exp(-x * 40)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.6) * Math.exp(-x * 11) * 0.3 * v; add(i, s, s); }); };
const hat = (t, v = 1, pan = 0) => { let p = 0; each(t, 0.035, (i, x) => { const w = rnd(), s = (w - p) * Math.exp(-x * 140) * 0.028 * v; p = w; add(i, s * (1 - pan), s * (1 + pan), 0.08); }); };
const bass = (t, m, v = 1, len = 0.3) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.3 * Math.sin(4 * Math.PI * f * x)) * Math.exp((-x * 3) / len) * Math.min(1, x * 300) * Math.min(1, (len - x) * 60) * 0.2 * v; add(i, s, s); }); };
const pluck = (t, m, v = 1, pan = 0, len = 0.8) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.3 * Math.sin(2 * Math.PI * f * 5.4 * x) * Math.exp(-x * 40)) * Math.exp(-x * 6) * Math.min(1, x * 2500) * 0.09 * v; add(i, s * (1 - pan), s * (1 + pan), 0.4); }); };
const bell = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 2.6, (i, x) => { let s = 0; for (const [r, a, d] of [[1, 1, 1.6], [2.76, 0.4, 3], [5.4, 0.22, 6]]) s += a * Math.sin(2 * Math.PI * f * r * x) * Math.exp(-x * d); s *= Math.min(1, x * 3000) * Math.min(1, (2.6 - x) * 5) * 0.05 * v; add(i, s * (1 - pan), s * (1 + pan), 0.6); }); };
/** Glass on glass: two inharmonic partials, gone in a few hundredths of a second. */
const clink = (t, v = 1, pan = 0) => { const f = 2600 + (rnd() + 1) * 1700; each(t, 0.06, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(2 * Math.PI * f * 1.71 * x)) * Math.exp(-x * 95) * Math.min(1, x * 6000) * 0.03 * v; add(i, s * (1 - pan), s * (1 + pan), 0.22); }); };
const pad = (t, notes, len, v = 1, open = 0.05) => notes.forEach((m, k) => { const f = hz(m) * (1 + (k % 2 ? 0.003 : -0.003)); let lp = 0, ph = 0; each(t, len, (i, x) => { ph = (ph + f / SR) % 1; lp += open * (ph * 2 - 1 - lp); const s = lp * Math.min(1, x / 0.3) * Math.min(1, (len - x) / 0.5) * 0.05 * v, pan = (k / Math.max(1, notes.length - 1)) * 0.8 - 0.4; add(i, s * (1 - pan), s * (1 + pan), 0.5); }); });
/** A heavy door on rollers: low filtered noise swelling and stopping with a soft knock. */
const door = (t) => { let lp = 0; each(t, 0.55, (i, x) => { const k = x / 0.55; lp += (0.04 + 0.12 * Math.sin(Math.PI * k)) * (rnd() - lp); const s = lp * Math.sin(Math.PI * k) * 0.55; add(i, s * (1 - 0.6 * (1 - k)), s * (1 - 0.6 * k), 0.2); }); kick(t + 0.52, 0.5); };
const block = (t, m, v, pan) => { const f = hz(m); each(t, 0.07, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(2 * Math.PI * f * 2.6 * x)) * Math.exp(-x * 75) * Math.min(1, x * 4000) * 0.1 * v; add(i, s * (1 - pan), s * (1 + pan), 0.3); }); };

function marbles() {
  const B = 60 / 116, CUTS = [92, 222, 358].map(sec), CH = [[40, [64, 68, 71, 75]], [37, [64, 68, 73, 76]], [45, [64, 69, 73, 76]], [35, [63, 66, 71, 78]]];
  pad(0, CH[0][1], 3.4, 0.8, 0.03); [0, 1, 2, 3, 4, 5].forEach((k) => pluck(k * B, CH[0][1][k % 4] + 12, 0.7, k % 2 ? 0.3 : -0.3)); [0, 2, 4].forEach((k) => bass(k * B, 40, 0.7, 0.6));
  for (let b = 6; b < Math.floor(CUTS[2] / B); b++) {
    const t = b * B, [root, n] = CH[Math.floor((b - 6) / 4) % 4];
    kick(t, b % 2 ? 0.6 : 1); hat(t + B / 2, 0.9, 0.2); bass(t, root, 0.9, 0.34); if (b % 4 === 3) bass(t + B / 2, root + 12, 0.6, 0.2);
    pluck(t, n[b % 4] + 12, 0.8, -0.3); pluck(t + B / 2, n[(b * 3 + 1) % 4] + 12, 0.55, 0.3); if ((b - 6) % 4 === 0) pad(t, n, B * 4.2, 0.6);
  }
  // The pour in shot 2 starts at the take's "pour" mark; in shot 3 the saved video runs from 4.4 s and settles by 8.4 s.
  const pour = CUTS[0] + 0.9;
  for (let t = pour; t < CUTS[1]; t += 0.012 + 0.05 * Math.exp(-(t - pour) * 1.1) * (1.2 + rnd())) clink(t, 0.45 + 0.35 * Math.abs(rnd()), rnd() * 0.7);
  for (let t = CUTS[1]; t < CUTS[1] + 3.2; t += 0.014 + 0.09 * Math.max(0, (t - CUTS[1] - 1.6) / 1.6) ** 2 * (1.2 + rnd())) clink(t, 0.7 * (1 - 0.18 * (t - CUTS[1])), rnd() * 0.7);
  [76, 80, 83, 88].forEach((m, k) => bell(CUTS[1] + sec(84) + k * 0.03, m, 0.9, k / 2 - 0.75));
  CUTS.forEach((t) => door(t));
  const e = CUTS[2] + 0.55; bass(e, 40, 1, 2.2); pad(e, [64, 68, 71, 75, 80], 2.5, 0.9, 0.07); [76, 83, 80, 88].forEach((m, k) => bell(e + k * B, m, 0.7, k % 2 ? 0.4 : -0.4));
}
function hidden() {
  const B = 60 / 96, H = B / 2, CUTS = [96, 210, 360].map(sec), CH = [[45, [57, 60, 64, 67]], [41, [57, 60, 65, 69]], [38, [57, 62, 65, 69]], [40, [56, 59, 64, 68]]], END = CUTS[2];
  const found = CUTS[1] + sec(100);
  for (let k = 0; k * H < END; k++) {
    const t = k * H, [root, n] = CH[Math.floor(t / (B * 4)) % 4], m = n[[0, 2, 1, 3, 2, 1, 3, 2][k % 8]] + 12;
    // the picture and its copy: the gap between the ears closes when the page has found the logo
    const gap = t < CUTS[1] ? 0.075 : 0.075 * Math.max(0, 1 - (t - CUTS[1]) / (found - CUTS[1]));
    pluck(t, m, 0.95, -0.85, 0.5); pluck(t + gap, m, 0.95, 0.85, 0.5);
    if (t >= CUTS[0]) { if (k % 2 === 0) kick(t, k % 4 ? 0.65 : 1); hat(t + H / 2, 0.6, k % 2 ? 0.5 : -0.5); }
    if (k % 2 === 0) bass(t, root, t < CUTS[0] ? 0.6 : 0.95, 0.42);
    if (k % 8 === 0) pad(t, n, B * 4.1, 0.7, 0.03 + 0.03 * (t / END));
  }
  // the copy sliding over: one tone gliding up a fifth onto the chord
  { let ph = 0; const a = CUTS[1] + 0.8, d = found - a; each(a, d, (i, x) => { ph += hz(57 + 12 * (x / d) ** 1.5) / SR; const s = Math.sin(2 * Math.PI * ph) * Math.min(1, x / 0.2) * Math.min(1, (d - x) / 0.08) * 0.055; add(i, s * (1 - x / d / 2), s * (0.5 + x / d / 2), 0.4); }); }
  [69, 72, 76, 81, 84].forEach((m, k) => bell(found + k * 0.02, m, 1, k / 2.5 - 0.8));
  CUTS.forEach((t) => { for (let r = 0; r < 9; r++) block(t + 0.08 + r * 0.045, 76 + (r % 3) * 5, 0.9, r % 2 ? 0.8 : -0.8); });
  const e = END + 0.5; kick(e, 1); bass(e, 45, 1, 2.2); pad(e, [57, 60, 64, 67, 72], 2.5, 1, 0.07); [81, 84, 88].forEach((m, k) => bell(e + k * B, m, 0.7, k - 1 ? 0.5 : -0.5));
}
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.5 + lp * 0.5; buf[j] = src[i] + lp * 0.8; j = (j + 1) % n; out[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
  return out;
};
for (const [name, play] of [["marbles", marbles], ["hidden", hidden]]) {
  [L, Rr, sL, sR] = Array.from({ length: 4 }, () => new Float32Array(LEN)); seed = 73;
  play();
  const vl = verb(sL, 0), vr = verb(sR, 23), pcm = Buffer.alloc(44 + LEN * 4);
  let peak = 0, rms = 0;
  for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / at(1), i / at(0.004)); L[i] = Math.tanh((L[i] + vl[i] * 0.45) * 1.5) * fade; Rr[i] = Math.tanh((Rr[i] + vr[i] * 0.45) * 1.5) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); }
  pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
  for (let i = 0; i < LEN; i++) { const l = (L[i] * 0.89) / peak, r = (Rr[i] * 0.89) / peak; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
  const dir = new URL("../public/audio/", import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(`lumeo-real-${name}.wav`, dir), pcm);
  console.log(`lumeo-real-${name}.wav: 15.0 s, rms`, (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
}
