// "Mezzo", an original 15 s track for the logo-in-sound film (RealScopeFilm.tsx), 112.5 BPM in D minor. The lead, the bass
// and the opening buzz are the logo itself: the loop of the WAV that /scope saved for the film's made-up kit, one trip of
// the beam, played at the pitch of each note. Under it a kick, hats and a pad. Run record-real-scope.mjs first, then:
// node scripts/real-scope-music.mjs
import fs from "node:fs";
import { hz, studio } from "./film-synth.mjs";

// as in RealScopeFilm.tsx
const CUTS = [86, 236, 350].map((f) => f / 30), END = CUTS[2], s = studio(15, 29), B = 60 / 112.5;
const wav = fs.readFileSync(new URL("../public/rec/real/scope-saved.wav", import.meta.url)), { hz: HZ } = JSON.parse(fs.readFileSync(new URL("../src/real-scope-takes.json", import.meta.url), "utf8"));
const N = Math.round(wav.readUInt32LE(24) / HZ), trip = [0, 1].map((c) => Float32Array.from({ length: N }, (_, i) => wav.readInt16LE(44 + (i * 2 + c) * 2) / 32768));
/** The logo's loop at a pitch: left and right each on their own side, through a filter that opens to `bright` and closes again. */
const logo = (t, m, len, v = 1, bright = 0.3, decay = 5) => [0, 1].forEach((c) => {
  let lp = 0, lp2 = 0;
  const f = hz(m), w = trip[c];
  s.note(t, len, (x) => { const p = ((x * f) % 1) * N, i = Math.floor(p), y = w[i] + (w[(i + 1) % N] - w[i]) * (p - i), k = 0.02 + bright * Math.exp(-x * decay); lp += k * (y - lp); lp2 += k * (lp - lp2); return (lp2 * 0.7 + lp * 0.3) * Math.min(1, x * 250) * Math.min(1, (len - x) / 0.05) * 0.2 * v; }, { pan: c ? 0.75 : -0.75, send: 0.22 });
});
// The opening: the plain buzz at its own pitch, D2, then an octave over it.
logo(0, 38, CUTS[0] + 0.1, 0.95, 0.5, 0.15); logo(B * 2, 50, CUTS[0] - B * 2, 0.5, 0.25, 0.8);
const RIFF = [50, 50, 62, 50, 57, 60, 62, 65, 50, 50, 62, 50, 58, 57, 53, 52], ROOT = [38, 38, 34, 36];
for (let k = 0, t = CUTS[0]; t < END - 0.05; k++, t = CUTS[0] + (k * B) / 2) {
  logo(t, RIFF[k % 16] + (k >= 18 ? 12 : 0), B * 0.45, 1, 0.42, 9);
  if (k % 2 === 0) { s.kick(t, 1); logo(t, ROOT[Math.floor(k / 4) % 4] - 0, B * 0.8, 0.9, 0.14, 3); } else s.hat(t, 1.3, 0.25);
  if (k % 4 === 2) s.clap(t, 0.8);
  s.hat(t + B / 4, 0.6, -0.3);
  if (k % 8 === 0) s.pad(t, [62, 65, 69], B * 4, 0.7, 0.05);
}
CUTS.forEach((t) => { s.sweep(t - 0.1, 0.7, 0.9, 0.12, 1.7); s.thump(t + 0.5, 0.8); });
// The end: the buzz again, closing slowly, with the chord over it.
logo(END + 0.5, 38, 2.5, 1.1, 0.5, 1.2); s.pad(END + 0.5, [62, 65, 69, 76], 2.6, 1, 0.06); [74, 81, 86].forEach((m, k) => logo(END + 0.5 + k * B * 0.5, m, 1.2, 0.35, 0.4, 3)); s.thump(END + 0.5, 1.2);
s.save("lumeo-real-scope.wav");
