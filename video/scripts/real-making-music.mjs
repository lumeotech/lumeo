// "Splice", an original 15 s track for the Making-of film (RealMakingFilm.tsx): 104 BPM in A minor, a felt piano over a
// soft kick and an upright-like bass, with the tick of a film advance. Each cut is the snap of a tape splicer. Every step
// the saved video plays in the gate is a piano note climbing the scale. Run: node scripts/real-making-music.mjs
import { readFileSync } from "node:fs";
import { studio } from "./film-synth.mjs";

const T = JSON.parse(readFileSync(new URL("../src/real-making-takes.json", import.meta.url), "utf8"));
// as in RealMakingFilm.tsx
const CUTS = [92, 232, 350], PLAY_AT = 44, GATE_FROM = 27, GATE_RATE = 2.4, sec = (f) => f / 30;
const s = studio(15, 31), B = 60 / 104, A = [57, 60, 64, 67, 71], CH = [[33, A], [29, [57, 60, 65, 67, 72]], [36, [55, 60, 64, 67, 74]], [31, [55, 59, 62, 67, 71]]];
s.pad(0, A, 3.4, 0.8, 0.03); [0, 1, 2, 3, 4].forEach((k) => s.felt(0.1 + k * B, A[k] + (k % 2 ? 12 : 0), 1, k / 5 - 0.4)); s.bass(0.05, 33, 2.2, 0.7);
const G0 = Math.ceil(sec(CUTS[0]) / B), END = sec(CUTS[2]);
for (let b = G0; b * B < END - 0.1; b++) {
  const t = b * B, [root, notes] = CH[Math.floor((b - G0) / 4) % 4];
  s.kick(t, b % 2 ? 0.7 : 1); if ((b - G0) % 2) s.clap(t, 0.55);
  s.bass(t, root, 0.32, 0.9); s.bass(t + B * 0.75, root + 12, 0.14, 0.5);
  s.hat(t + B / 2, 0.9, 0.2); s.hat(t + B / 4, 0.35, -0.3); s.hat(t + B * 0.75, 0.4, -0.2);
  if ((b - G0) % 4 === 0) s.pad(t, notes, B * 4.2, 0.6, 0.04);
  if (t < sec(CUTS[1])) s.felt(t + B / 2, notes[(b * 3) % 5] + 12, 0.7, 0.25);
}
// the splicer: a clack, the tape pressed down
CUTS.forEach((c) => { const t = sec(c); s.sweep(t - 0.05, 0.5, 0.5, 0.1, 0.8); s.click(t + 0.42, 2.6); s.thump(t + 0.43, 0.8); });
s.click(sec(CUTS[0] + 24), 1.8); // the click on the page
for (let t = sec(CUTS[0] + PLAY_AT); t < sec(CUTS[1]) - 0.1; t += 1 / 12) s.click(t, 0.22, -0.4); // the film advance
const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];
T.steps.forEach((st, i) => { const t = sec(CUTS[1]) + (st.at * 30 - GATE_FROM) / GATE_RATE / 30; if (t > sec(CUTS[1] + 14) && t < END - 0.15) s.felt(t, SCALE[Math.floor((i / T.steps.length) * SCALE.length)] + 12, 0.8, (i % 5) / 5 - 0.4); });
s.kick(END + 0.45); s.bass(END + 0.45, 33, 2.4, 0.9); s.pad(END + 0.45, [57, 60, 64, 71, 76], 2.8, 1, 0.05); [69, 76, 83, 88].forEach((m, k) => s.felt(END + 0.5 + k * B, m, 0.9, k / 4 - 0.3));
s.save("lumeo-real-making.wav");
