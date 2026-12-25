// "Struck", an original 15 s track in D major at 100 BPM for IdeaHoldersFilm.tsx, synthesized here so it is ours: a deep
// warm pad, one metal ting for each of the first studs (EARLY in the film), a rush of small ones
// as the rest arrive, and the full chord when the wall is complete. Every cut is a coin press: air, a blow, a ringing blank.
// Run: node scripts/idea-holders-music.mjs
import { hz, studio } from "./film-synth.mjs";

const early = [117, 122, 126, 131, 135, 140, 144];
const s = studio(15, 73), sec = (f) => f / 30, B = 0.6, TAU = 2 * Math.PI;
const CUTS = [72, 306, 378].map(sec), FULL = sec(252);
/** A small struck blank: the partials of a free round plate, the high ones gone first. */
const ting = (t, m, v = 1, pan = 0, long = 1) => { const f = hz(m); s.note(t, 1.5 * long, (x) => (Math.sin(TAU * f * x) * Math.exp((-x * 3.4) / long) + 0.5 * Math.sin(TAU * f * 1.73 * x) * Math.exp((-x * 6) / long) + 0.42 * Math.sin(TAU * f * 2.33 * x) * Math.exp((-x * 9) / long) + 0.2 * Math.sin(TAU * f * 3.91 * x) * Math.exp(-x * 24) + s.rnd() * 0.5 * Math.exp(-x * 700)) * Math.min(1, x * 3000) * 0.075 * v, { pan, send: 0.5 }); };
/** The press: air as it comes down, the blow, and the big blank ringing. */
const press = (t, m) => {
  s.sweep(t - 0.3, 0.32, 0.05, 0.6, 0.8);
  s.kick(t, 1.5); s.thump(t, 1.2);
  s.note(t, 0.12, (x) => s.rnd() * Math.exp(-x * 90) * 0.22, { send: 0.4 });
  ting(t, m, 1.5, 0, 1.7); ting(t + 0.006, m - 12, 1.3, 0, 1.4);
};
/** A deep round note under everything. */
const deep = (t, m, len, v = 1) => { const f = hz(m); s.note(t, len, (x) => Math.tanh(1.5 * (Math.sin(TAU * f * x) + 0.35 * Math.sin(TAU * 2 * f * x) + 0.12 * Math.sin(TAU * 3 * f * x))) * Math.min(1, x * 14) * Math.min(1, (len - x) / 0.35) * 0.15 * v, { send: 0.08 }); };

// the opening: the chord at once, a slow pulse
s.pad(0, [50, 57, 62, 66, 69], 2.7, 1.5, 0.07); deep(0, 38, 2.4); s.kick(0, 0.9); [74, 78, 81, 86].forEach((m, k) => ting(0.02 + k * 0.05, m, 0.9, k * 0.3 - 0.45));
[1, 2, 3].forEach((b) => { s.kick(b * B, 0.6); ting(b * B, [81, 78, 74][b - 1], 0.45, 0.3); });
// one wallet: almost nothing, a low held note
press(CUTS[0], 74); deep(CUTS[0] + 0.1, 38, 2.6, 0.9); s.pad(CUTS[0] + 0.2, [50, 57], 3.2, 1, 0.03);
// one ting per early stud, climbing the scale
const UP = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95, 98, 102];
early.forEach((f, k) => ting(sec(f), UP[k % 12] - (k % 3 === 2 ? 12 : 0), 0.85 + k * 0.02, k % 2 ? 0.4 : -0.4));
for (let b = 8; b < 14; b++) { const v = (b - 7) / 7; s.kick(b * B, 0.45 + v * 0.45); if (b > 10) s.kick((b + 0.5) * B, 0.3 + v * 0.3); }
deep(sec(144), 43, 1.75, 0.9); deep(sec(198), 45, 1.75, 1);
s.pad(sec(144), [55, 59, 62, 66], 2, 1, 0.04); s.pad(sec(198), [57, 61, 64, 69], 1.95, 1.3, 0.07);
// the rush: small tings, more of them every moment
for (let i = 0; i < 130; i++) { const u = (i / 130) ** 0.8; ting(sec(146) + u * (FULL - sec(146)), [86, 90, 93, 95, 98, 102, 105][Math.floor((s.rnd() * 0.5 + 0.5) * 6.99)], 0.12 + 0.2 * u, s.rnd() * 0.7, 0.5); }
s.sweep(FULL - 0.9, 0.95, 0.02, 0.5, 0.9);
// everyone: the full chord, and the wall keeps time
const groove = (t0, t1, roots) => { for (let t = t0, b = 0; t < t1 - 0.05; t += B, b++) { s.kick(t, b % 2 ? 0.7 : 1); if (b % 2) s.clap(t, 0.6); s.hat(t + B / 2, 0.9, 0.25); s.hat(t + B / 4, 0.4, -0.25); s.bass(t + B / 2, roots[Math.floor(b / 2) % roots.length] , 0.26, 0.7); } };
s.kick(FULL, 1.3); deep(FULL, 38, 1.9, 1.1); s.pad(FULL, [50, 57, 62, 66, 69, 74, 78], 2.0, 2, 0.12); [62, 69, 74, 78, 81, 86, 90, 93].forEach((m, k) => ting(FULL + k * 0.012, m, 0.8, k / 3.5 - 1, 1.5));
groove(FULL, CUTS[1], [38, 45]);
press(CUTS[1], 71); deep(CUTS[1] + 0.05, 43, 2.3); s.pad(CUTS[1], [55, 59, 62, 66, 71], 2.5, 1.5, 0.08); groove(CUTS[1] + B, CUTS[2], [43, 47]);
press(CUTS[2], 74); deep(CUTS[2] + 0.05, 38, 2.3, 1.1); s.pad(CUTS[2], [50, 57, 62, 66, 69, 74], 2.4, 1.9, 0.1); [74, 78, 81, 86, 93].forEach((m, k) => ting(CUTS[2] + B * (0.5 + k * 0.5), m, 0.8, k % 2 ? 0.35 : -0.35, 1.3));
s.save("lumeo-idea-holders.wav");
