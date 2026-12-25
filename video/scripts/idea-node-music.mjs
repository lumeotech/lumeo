// "Off the press" (IdeaNodeFilm.tsx): our own 15 s track, synthesized here. 120 BPM in E minor, low and driving: a press
// thumping four to the bar over a growling bass. Every cut is a ticket tear, the thirty steps are thirty rising ticks
// that end on a hit, and the rubber stamp is the biggest sound in it. Run: node scripts/idea-node-music.mjs
import { SR, studio } from "./film-synth.mjs";

const k = studio(15, 83), sec = (f) => f / 30, B = 0.5, CUTS = [75, 150, 225, 315, 375].map(sec), S = Math.sin, E = Math.exp, TAU = 2 * Math.PI;
const STEPS = sec(150 + 8), STEP = sec(2), DONE = STEPS + 29 * STEP, STAMP = sec(225 + 45), END = CUTS[4];
/** Perforated paper: a row of small snaps getting faster under a rip of noise. */
const tear = (t) => { let lp = 0, n = 0; k.note(t - 0.04, 0.5, (x) => { lp += 0.55 * (k.rnd() - lp); n = Math.floor(x * 74) !== Math.floor((x - 1 / SR) * 74) ? 1 : n * 0.994; return (k.rnd() - lp) * (0.25 + n) * Math.min(1, x * 40) * E(-Math.max(0, x - 0.2) * 14) * 0.13; }, { send: 0.18 }); k.thump(t, 1.05); };
/** A growling low string, the engine of the track. */
const growl = (t, m, len, v = 1) => { const f = 440 * 2 ** ((m - 69) / 12); let lp = 0; k.note(t, len, (x) => { const w = ((x * f) % 1) * 2 - 1 + (((x * f * 1.007) % 1) * 2 - 1); lp += (0.05 + 0.2 * E(-x * 14)) * (w - lp); return Math.tanh((lp + 0.8 * S(TAU * f * x)) * 1.5) * Math.min(1, x * 400) * Math.min(1, (len - x) / 0.03) * 0.17 * v; }, { send: 0.05 }); };
const hit = (t, v = 1) => { k.thump(t, 1.2 * v); k.kick(t, 1.1 * v); k.clap(t, 0.9 * v); growl(t, 28, 0.9, 1.1 * v); };

hit(0, 0.9);
const LINE = [28, 28, 40, 28, 31, 28, 35, 33], ROOT = [0, 0, -4, -2]; // E, E, C, D over an eighth-note figure
for (let b = 0; b < 25; b++) {
  const t = b * B, r = ROOT[Math.floor(b / 4) % 4];
  if (t > STAMP - 0.3 && t < STAMP) continue; // a breath before the stamp
  k.kick(t, b ? 1 : 0.6); if (b % 2) k.clap(t, 0.75);
  for (let q = 0; q < 2; q++) growl(t + (q * B) / 2, LINE[(b * 2 + q) % 8] + r, 0.2, q ? 0.75 : 1);
  for (let q = 0; q < 4; q++) k.hat(t + (q * B) / 4, q === 2 ? 1 : 0.4, q % 2 ? 0.3 : -0.3);
  if (b % 4 === 0) k.pad(t, [40, 47, 52, 55].map((m) => m + r), B * 4.1, 0.7, 0.035);
}
hit(1, 0.6); // the job ticket slides in
for (let i = 0; i < 24; i++) k.click(CUTS[0] + 0.2 + i * 0.05, 0.75, i % 2 ? 0.3 : -0.3); // the prompt's 24 words
for (let i = 0; i < 30; i++) { k.click(STEPS + i * STEP, 1, S(i) * 0.5); if (i % 2 === 0) k.bell(STEPS + i * STEP, 52 + [0, 3, 7, 10, 12][(i / 2) % 5] + 12 * Math.floor(i / 10), 0.5 + i * 0.015, S(i) * 0.4); }
k.sweep(STEPS, DONE - STEPS, 0.02, 0.5, 0.8); hit(DONE, 0.8); [64, 71, 76, 79].forEach((m) => k.bell(DONE, m, 0.9));
k.sweep(STAMP - 0.34, 0.34, 0.05, 0.6, 1);
hit(STAMP, 1.5); k.thump(STAMP + 0.01, 1.6); k.note(STAMP, 0.4, (x) => (S(TAU * 92 * x) * E(-x * 16) + k.rnd() * E(-x * 90) * 0.7) * 0.4, { send: 0.45 });
[4, 8].forEach((f) => k.thump(CUTS[3] + sec(f), 0.8));
CUTS.forEach(tear);
hit(END + 0.02, 1.1); k.pad(END, [40, 47, 52, 55, 59], 2.5, 1.1, 0.06); [64, 67, 71, 76, 79].forEach((m, i) => k.bell(END + 0.25 + i * 0.125, m, 0.8, i / 2 - 1 > 0 ? 0.3 : -0.3)); hit(END + 0.5, 0.7);
k.save("../idea-node/music.wav");
