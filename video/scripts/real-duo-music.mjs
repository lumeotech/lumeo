// "Halfday", an original 15 s track for the two-in-one film (RealDuoFilm.tsx), 120 BPM. Day is glass bells and air in
// D major; night is the same tune an octave down on a round bass in D minor with a hard kick. The music changes side
// whenever the chrome line does, and every pass of the line is a sweep of air. Run: node scripts/real-duo-music.mjs
import { studio } from "./film-synth.mjs";

// as in RealDuoFilm.tsx
const CUTS = [84, 236, 350], FLIP = 40, sec = (f) => f / 30;
const s = studio(15, 53), B = 0.5;
const toNight = [sec(CUTS[0] + FLIP + 5), sec(CUTS[1] + 31)], toDay = [sec(CUTS[1] + 9), sec(CUTS[1] + 78)], END = sec(CUTS[2]);
const night = (t) => (t >= toNight[0] && t < toDay[0]) || (t >= toNight[1] && t < toDay[1]);
const TUNE = [74, 78, 81, 85, 83, 81, 78, 81], flat = (m) => ([6, 1, 11].includes(m % 12) ? m - 1 : m); // F#, C#, B fall a half step at night
s.pad(0, [62, 66, 69, 73], 3.2, 0.7, 0.05); s.bass(0.05, 38, 2, 0.6);
for (let k = 0; k * B < END - 0.05; k++) {
  const t = k * B, n = night(t), m = TUNE[k % 8];
  if (t < sec(CUTS[0])) { s.bell(t + 0.05, m, 1, (k % 4) / 4 - 0.3); continue; }
  if (n) { s.kick(t); s.bass(t, flat(m) - 36, 0.24, 1); s.bass(t + B / 2, 26 + 12, 0.18, 0.8); if (k % 2) s.clap(t, 0.8); s.hat(t + B / 2, 1.1, 0.2); s.hat(t + B * 0.75, 0.5, -0.3); s.pad(t, [flat(m) - 12, flat(m) - 5], 0.55, 0.6, 0.03); }
  else { s.bell(t, m, 1.1, 0.25); s.bell(t + B / 2, m + 7 > 90 ? m - 5 : m + 7, 0.55, -0.3); s.hat(t + B / 2, 0.5); if (k % 2 === 0) { s.kick(t, 0.55); s.bass(t, 38, 0.4, 0.6); } s.pad(t, [62, 69, 74], 0.6, 0.4, 0.08); }
}
[...toNight, ...toDay, ...CUTS.map((c) => sec(c + 9))].forEach((t, i) => s.sweep(t - 0.3, 0.6, i < 2 ? 0.9 : 0.15, i < 2 ? 0.08 : 0.9, 1.5));
toNight.forEach((t) => s.thump(t, 1.2)); s.click(sec(CUTS[0] + FLIP), 2);
s.thump(END + 0.35, 1); s.bass(END + 0.35, 38, 2.4, 0.9); s.pad(END + 0.35, [62, 66, 69, 73, 78], 2.9, 1, 0.07); [74, 81, 85, 90].forEach((m, k) => s.bell(END + 0.4 + k * B, m, 1, k / 4 - 0.3));
s.save("lumeo-real-duo.wav");
