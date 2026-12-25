// "Gumball", our own 15 s track for IdeaReplyFilm.tsx, synthesized here: a rubbery bass, a marimba and off-beat stabs at
// 120 BPM, a whole tone higher in every tray. The glass clicks are the marbles: they come when the baked drops say
// marbles land (public/idea-reply/drops.json). Every cut is a latch, a rush of glass and a thud on the beat.
// Run after the bake: node scripts/idea-reply-music.mjs
import { readFileSync } from "node:fs";
import { hz, studio } from "./film-synth.mjs";

const drops = JSON.parse(readFileSync(new URL("../public/idea-reply/drops.json", import.meta.url), "utf8")), film = readFileSync(new URL("../src/IdeaReplyFilm.tsx", import.meta.url), "utf8");
const nums = (name) => JSON.parse(film.match(new RegExp(`${name} = (\\[[^\\]]+\\])`))[1]), SNAP = nums("SNAP"), REST = nums("REST");
const s = studio(15, 23), { note, rnd } = s, S = Math.sin, E = Math.exp, TAU = Math.PI * 2, B = 0.5;
const wood = (t, m, v = 1, pan = 0) => { const f = hz(m); note(t, 0.6, (x) => (S(TAU * f * x) * E(-x * 9) + 0.35 * S(TAU * 3.93 * f * x) * E(-x * 34) + rnd() * E(-x * 400) * 0.25) * Math.min(1, x * 1500) * 0.15 * v, { pan, send: 0.22 }); };
const rubber = (t, m, len = 0.22, v = 1) => { let ph = 0, lp = 0; note(t, len, (x) => { ph += (hz(m) * (1 + 0.5 * E(-x * 45))) / 44100; const w = Math.tanh(S(TAU * ph) * 2.2 + 0.4 * S(TAU * ph * 2)); lp += (0.05 + 0.3 * E(-x * 16)) * (w - lp); return lp * Math.min(1, x * 400) * Math.min(1, (len - x) * 40) * 0.27 * v; }, { send: 0.03 }); };
const glass = (t, v, pan) => { const f = 2300 + 2600 * Math.abs(rnd()); note(t, 0.05, (x) => (S(TAU * f * x) * E(-x * 150) + 0.5 * S(TAU * f * 1.52 * x) * E(-x * 260) + rnd() * E(-x * 900) * 0.4) * 0.05 * v, { pan, send: 0.18 }); };
const stab = (t, notes, v = 1) => notes.forEach((m, k) => { const f = hz(m); let lp = 0; note(t, 0.13, (x) => { lp += 0.25 * E(-x * 9) * (((x * f) % 1) * 2 - 1 - lp); return lp * Math.min(1, x * 600) * Math.min(1, (0.13 - x) * 60) * 0.05 * v; }, { pan: k * 0.4 - 0.4, send: 0.25 }); });

// the film's clock turned round: when it shows a frame of the engine (IdeaReplyFilm.tsx, clock)
const ease = (u) => u * u * (3 - 2 * u), clock = (w, f, rest) => { if (w === 0) return rest * (0.62 + 0.38 * Math.min(1, f / REST[0])); const a = SNAP[w - 1] + 4, u = Math.min(1, Math.max(0, (f - a) / (REST[w] - a))); return 30 + (rest - 30) * (w === 2 ? u * 0.72 + 0.28 * ease(u) : 1 - (1 - u) ** 1.45); };
["b", "w", "o"].forEach((name, w) => {
  const { land, rest } = drops[name], from = w ? SNAP[w - 1] + 15 : 0;
  for (let f = from; f < REST[w]; f += 0.5) {
    let n = 0; for (let k = Math.floor(clock(w, f, rest) / 4); k < Math.floor(clock(w, f + 0.5, rest) / 4); k++) n += land[k] ?? 0;
    for (let k = 0; k < Math.min(3, Math.ceil(n / 9)); k++) glass((f + Math.abs(rnd()) * 0.5) / 30, 0.45 + Math.min(0.5, n / 60), rnd() * 0.8);
  }
});
const KEYS = [41, 43, 45, 41]; // F, G, A, and home
const HOOK = [[0, 12], [0.75, 16], [1.5, 19], [2, 21], [2.75, 19], [3.5, 16], [4, 14], [4.75, 17], [5.5, 21], [6, 24], [6.5, 21]]; // beats, steps over the root
for (let c = 0; c < 4; c++) {
  const t0 = c * 4, k = KEYS[c], end = c === 3;
  if (!end) for (const [b, m] of HOOK) { wood(t0 + b * B, k + 12 + m, 1, (b % 2) * 0.3 - 0.2); wood(t0 + b * B, k + m, 0.45, 0.2); }
  for (let b = 0; b < (end ? 4 : 7); b++) {
    const t = t0 + b * B, root = k - 5 * (b >= 4 && b < 6 ? 1 : 0) + (b >= 6 ? 2 : 0);
    s.kick(t, 1); if (b % 2) s.clap(t, 0.9);
    rubber(t, root, 0.2); rubber(t + B * 0.5, root + 12, 0.12, 0.7); if (b % 2) rubber(t + B * 0.75, root + 7, 0.1, 0.8);
    stab(t + B * 0.5, [k + 24, k + 28, k + 31].map((m) => m + (b >= 4 && b < 6 ? -2 : 0)), 1);
    [0.25, 0.5, 0.75].forEach((q) => s.hat(t + q * B, q === 0.5 ? 1 : 0.45, q - 0.5));
  }
}
// each logo complete: three bells
REST.forEach((f, c) => [36, 40, 43].forEach((m, i) => s.bell(f / 30 + i * 0.07, KEYS[c] + m, 1.1, i * 0.4 - 0.4)));
// the floor: a latch, the leaves, a rush of glass sinking in pitch, a thud on the first beat of the next tray
SNAP.forEach((f) => {
  const t = f / 30;
  s.click(t - 0.03, 2.6); note(t, 0.25, (x) => (rnd() * E(-x * 90) * 0.5 + S(TAU * 190 * x) * E(-x * 24) + 0.3 * S(TAU * 1310 * x) * E(-x * 30)) * 0.26, { send: 0.3 });
  s.sweep(t, 0.55, 0.6, 0.08, 1.1);
  for (let i = 0; i < 70; i++) glass(t + 0.04 + (i / 70) ** 0.8 * 0.46, 0.75, rnd() * 0.9);
  s.thump(t + 0.5, 0.9);
});
// the end: the hook's answer, left open like a question, and the few marbles that still drop
[[0, 24], [0.5, 28], [1, 31], [1.75, 29], [2.5, 31], [3, 36]].forEach(([b, m]) => { wood(12 + b * B, KEYS[3] + m, 1.05); wood(12 + b * B, KEYS[3] + m - 12, 0.5); });
[13.5, 13.75, 14.25].forEach((t, i) => { wood(t, KEYS[3] + [31, 33, 38][i], 0.9 - i * 0.15); }); rubber(14, KEYS[3], 0.7, 0.8); s.pad(14, [53, 60, 64, 67], 1, 0.8);
for (let i = 0; i < 22; i++) glass(12.5 + i * 0.1 + Math.abs(rnd()) * 0.08, 0.7, rnd() * 0.7);
s.save("../idea-reply/lumeo-idea-reply.wav");
