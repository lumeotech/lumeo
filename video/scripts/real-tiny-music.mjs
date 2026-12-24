// "Letterpress", an original 15 s track for the logo-in-a-tweet film (RealTinyFilm.tsx), 104 BPM in G. The beat is the
// workshop: a click for every sort that lands, a press that thumps on one and three, paper on two and four, with a felt
// piano and a round bass over it, and a roller of air at each cut. Run: node scripts/real-tiny-music.mjs
import { studio } from "./film-synth.mjs";

// as in RealTinyFilm.tsx
const CUTS = [88, 206, 350].map((f) => f / 30), END = CUTS[2], LETTERS = 62, lands = (i) => Math.round(i * 1.25 - 26) / 30, PASTE = (206 + 42) / 30;
const s = studio(15, 71), B = 60 / 104;
for (let i = 0; i < LETTERS; i++) { if (lands(i) >= 0) s.click(lands(i) + 0.08, 0.9 + (i % 5) * 0.12, ((i % 31) / 31) * 1.2 - 0.6); if (lands(i) >= 0) s.click(END + lands(i) + 0.08, 0.7, ((i % 62) / 62) * 1.2 - 0.6); }
const TUNE = [79, 83, 86, 83, 78, 81, 86, 81, 76, 79, 83, 79, 74, 78, 81, 84], BASS = [43, 42, 40, 38], CHORD = [[67, 71, 74], [66, 69, 74], [64, 67, 71], [62, 66, 72]];
for (let k = 0; k * (B / 2) < END - 0.05; k++) {
  const t = k * (B / 2), bar = Math.floor(k / 8) % 4, soft = t < CUTS[0] ? 0.8 : 1;
  if (k % 2 === 0) s.felt(t + 0.01, TUNE[(k / 2) % 16], 1.25 * soft, 0.25);
  else if (t > CUTS[0]) s.felt(t, CHORD[bar][k % 3], 0.6, -0.35);
  if (k % 8 === 0) { CHORD[bar].forEach((m, j) => s.felt(t + 0.02, m, 0.7, j / 2 - 0.5)); s.pad(t, CHORD[bar], B * 4, 0.45, 0.03); }
  if (k % 4 === 0) { s.thump(t, 1.1 * soft); s.kick(t, 0.8 * soft); s.bass(t, BASS[bar], B * 0.9, 1); }
  if (k % 4 === 2) { s.clap(t, 0.7 * soft); s.bass(t + B / 2, BASS[bar] + 7, B * 0.4, 0.7); }
  if (t > CUTS[0]) { s.hat(t + B / 4, 0.9, -0.3); s.click(t, 0.6, 0.4); }
}
CUTS.forEach((t) => { s.sweep(t - 0.05, 0.75, 0.12, 0.6, 1.8); s.thump(t + 0.62, 1.1); });
[79, 83, 86, 91].forEach((m, i) => s.bell(PASTE + i * 0.07, m, 0.9, i / 3 - 0.5));
s.thump(END + 0.62, 1.2); s.bass(END + 0.62, 43, 2.3, 1); s.pad(END + 0.6, [67, 71, 74, 78], 2.6, 0.9, 0.04); [67, 71, 74, 79, 83, 91].forEach((m, k) => s.felt(END + 0.62 + k * 0.13, m, 1.3, k / 5 - 0.5));
s.save("lumeo-real-tiny.wav");
