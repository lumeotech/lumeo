// Original 25 s tracks for the "real feature" films (RealStageFilm.tsx and the others), synthesized here so they are
// ours. One groove engine at 120 BPM (a beat is 15 frames), and per film its own key, lead voice, cut sound and the
// hits for what happens on screen (a scene switched, a link copied, an emote landing). The cut and hit frames are the
// films' own; change them together.
// Run: node scripts/real-films-music.mjs <stage|emotes|qr|check> -> public/audio/lumeo-real-<film>.wav
import { mkdirSync, writeFileSync } from "node:fs";

const FILM = process.argv[2];
const SR = 44100, BEAT = 0.5, LEN = 25 * SR, FPS = 30, sec = (f) => f / FPS;
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 29;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };
const env = (x, len, a = 0.004, rel = 0.06) => Math.min(1, x / a) * Math.min(1, Math.max(0, (len - x) / rel));

/* ---------- voices ---------- */
/** A warm pad: detuned saws through a soft low-pass, slow attack. */
const pad = (t, notes, len, v = 1) => notes.forEach((m, k) => { const f = hz(m); let lp = 0; each(t, len, (i, x) => { const s0 = [0.996, 1, 1.004].reduce((s, d) => s + (((x * f * d) % 1) * 2 - 1), 0) / 3; lp += 0.035 * (s0 - lp); const s = lp * env(x, len, 0.25, 0.4) * 0.05 * v; const p = (k / Math.max(1, notes.length - 1)) * 0.8 - 0.4; add(i, s * (1 - p), s * (1 + p), 0.5); }); });
/** A brassy stab: a filtered saw with a quick filter sweep. */
const stab = (t, notes, v = 1) => notes.forEach((m, k) => { const f = hz(m); let lp = 0; each(t, 0.4, (i, x) => { const s0 = ((x * f) % 1) * 2 - 1; lp += (0.04 + 0.3 * Math.exp(-x * 14)) * (s0 - lp); const s = lp * env(x, 0.4, 0.003, 0.12) * Math.exp(-x * 3) * 0.06 * v; add(i, s * (1 - k * 0.1), s * (0.8 + k * 0.1), 0.35); }); });
const pluck = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 0.5, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(4 * Math.PI * f * x) * Math.exp(-x * 14)) * Math.exp(-x * 7) * env(x, 0.5, 0.001) * 0.08 * v; add(i, s * (1 - pan), s * (1 + pan), 0.4); }); };
const bell = (t, m, v = 1, pan = 0) => { const f = hz(m); each(t, 1.4, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x + 1.2 * Math.exp(-x * 4) * Math.sin(2 * Math.PI * f * 3.5 * x)) * Math.exp(-x * 2.6)) * env(x, 1.4, 0.001, 0.2) * 0.06 * v; add(i, s * (1 - pan), s * (1 + pan), 0.55); }); };
const piano = (t, m, v = 1, pan = 0, len = 1.4) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.4 * Math.sin(4 * Math.PI * f * x) * Math.exp(-x * 5) + 0.15 * Math.sin(6 * Math.PI * f * x) * Math.exp(-x * 9)) * Math.exp(-x * 2.2) * env(x, len, 0.002, 0.1) * 0.06 * v; add(i, s * (1 - pan), s * (1 + pan), 0.45); }); };
const sub = (t, m, len = 0.45, v = 1) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x) + 0.15 * Math.sin(4 * Math.PI * f * x)) * env(x, len, 0.004, 0.05) * 0.22 * v; add(i, s, s); }); };
const kick = (t, v = 1) => { let ph = 0; each(t, 0.32, (i, x) => { ph += (44 + 95 * Math.exp(-x * 36)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.6) * Math.exp(-x * 10) * 0.3 * v; add(i, s, s); }); };
const snare = (t, v = 1) => { let lp = 0, hp = 0; each(t, 0.2, (i, x) => { const w = rnd(); lp += 0.4 * (w - lp); hp += 0.05 * (lp - hp); const s = ((lp - hp) * 1.3 + Math.sin(2 * Math.PI * 200 * x) * 0.3 * Math.exp(-x * 40)) * Math.exp(-x * 20) * 0.09 * v; add(i, s, s, 0.3); }); };
const hat = (t, v = 1) => { let p = 0; each(t, 0.04, (i, x) => { const w = rnd(); const s = (w - p) * Math.exp(-x * 120) * 0.025 * v; p = w; add(i, s, s, 0.1); }); };
const click = (t, v = 1) => each(t, 0.03, (i, x) => { const s = (Math.sin(2 * Math.PI * 2400 * x) * Math.exp(-x * 220) + rnd() * Math.exp(-x * 500) * 0.4) * 0.06 * v; add(i, s, s, 0.15); });
const blip = (t, m, v = 1) => { const f = hz(m); each(t, 0.12, (i, x) => { const s = Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 30) * env(x, 0.12, 0.0005) * 0.06 * v; add(i, s, s, 0.3); }); };
const rise = (t, dur, v = 1) => { let lp = 0, hp = 0; each(t - dur, dur + 0.05, (i, x) => { const k = Math.min(1, x / dur) ** 2; lp += (0.03 + 0.4 * k) * (rnd() - lp); hp += 0.03 * (lp - hp); const s = (lp - hp) * k * 0.14 * v; add(i, s, s, 0.3); }); };
/** Shutter slats: a run of quick wooden ticks. */
const slats = (t, v = 1) => { for (let k = 0; k < 6; k++) each(t + k * 0.022, 0.03, (i, x) => { const s = (Math.sin(2 * Math.PI * (900 - k * 60) * x) * Math.exp(-x * 160) + rnd() * Math.exp(-x * 300) * 0.3) * 0.07 * v; add(i, s * (1 - k * 0.1), s * (0.5 + k * 0.1), 0.2); }); };
const whoosh = (t, v = 1) => { let lp = 0; each(t - 0.25, 0.5, (i, x) => { const k = Math.sin((x / 0.5) * Math.PI); lp += (0.05 + 0.25 * k) * (rnd() - lp); const s = lp * k * 0.12 * v; add(i, s, s, 0.3); }); };

/* ---------- the films ---------- */
const FILMS = {
  // E minor, brassy stabs over a pad; slats on the cuts; a click per scene switch, a bright pair for the copy, a tally
  // tone when the stage goes on air, a stab per scene on the live link.
  stage: {
    cuts: [105, 240, 360, 450, 540, 630], root: 40, chords: [[40, [64, 67, 71, 74]], [36, [60, 64, 67, 71]], [43, [62, 67, 71, 74]], [38, [62, 66, 69, 74]]],
    lead: (t, m, k) => stab(t, [m, m + 7], 0.7), cut: (t) => { slats(t - 0.13, 1.1); rise(t, 0.3, 0.5); },
    hits: () => {
      [245, 283, 322].forEach((f) => click(sec(f), 1.2)); click(sec(380)); blip(sec(382), 83); blip(sec(387), 88);
      blip(sec(452), 81, 1.2); blip(sec(458), 81, 1.2);
      [487, 547, 602].forEach((f, k) => stab(sec(f), [64 + k * 2, 71 + k * 2, 76 + k * 2], 1.1));
    },
  },
  // F major, bouncy plucks and a bell; each tile cut is a run of bright pops; the pack click, its "made" chord and the
  // download land on their frames.
  emotes: {
    cuts: [105, 225, 345, 435, 525, 630], root: 41, chords: [[41, [65, 69, 72, 76]], [38, [62, 65, 69, 72]], [34, [62, 65, 70, 74]], [36, [64, 67, 70, 72]]],
    lead: (t, m, k) => pluck(t, m, 0.8, k % 2 ? 0.35 : -0.35), cut: (t) => { for (let k = 0; k < 7; k++) blip(t - 0.27 + k * 0.045, 84 + [0, 4, 7, 12, 7, 4, 12][k], 0.8); rise(t, 0.3, 0.4); },
    hits: () => {
      [240, 270, 300, 330].forEach((f, k) => bell(sec(f), [77, 81, 84, 89][k], 0.7, k % 2 ? 0.3 : -0.3));
      click(sec(446), 1.2); [450, 465, 480, 495, 510].forEach((f, k) => blip(sec(f), 72 + k * 2, 0.6));
      bell(sec(532), 84, 1.1); bell(sec(532), 88, 0.8); click(sec(581), 1.2); blip(sec(584), 89, 1);
    },
  },
  // A minor, glassy bells over a soft pad; every cut a scanner sweep (rising air and a high glide); a blip when a code
  // passes, a pluck per click, two bright notes for the saves.
  qr: {
    cuts: [105, 225, 330, 415, 520, 625], root: 45, chords: [[45, [69, 72, 76, 79]], [41, [65, 69, 72, 76]], [43, [67, 71, 74, 79]], [40, [64, 67, 71, 76]]],
    lead: (t, m, k) => bell(t, m, 0.55, k % 2 ? 0.4 : -0.4), cut: (t) => { whoosh(t, 0.9); each(t - 0.3, 0.35, (i, x) => { const s = Math.sin(2 * Math.PI * (1800 + 2400 * (x / 0.35)) * x) * Math.sin((x / 0.35) * Math.PI) * 0.018; add(i, s, s, 0.3); }); },
    hits: () => {
      for (let k = 0; k < 14; k++) click(sec(113 + k * 4), 0.5);
      [150, 262, 360, 500].forEach((f) => { blip(sec(f), 88, 1); blip(sec(f + 4), 93, 0.9); });
      [231, 334, 425, 485].forEach((f) => pluck(sec(f), 81, 0.9));
      click(sec(551), 1.2); bell(sec(553), 88, 1); click(sec(602), 1.2); bell(sec(604), 91, 1);
    },
  },
  // Check: C minor on a muted piano, a loupe on each cut (a soft thunk and a glass ring), keys while the handles are typed,
  // a low unsure pair for the look-alike and a bright chord for the real account.
  check: {
    cuts: [105, 180, 295, 360, 480, 625], root: 36, chords: [[36, [60, 63, 67, 70]], [32, [56, 60, 63, 67]], [39, [58, 63, 67, 70]], [34, [58, 62, 65, 70]]],
    lead: (t, m, k) => piano(t, m, 0.6, k % 2 ? 0.35 : -0.35, 1.1), cut: (t) => { rise(t, 0.22, 0.6); sub(t, 36, 0.18, 0.7); bell(t + 0.02, 96, 0.45, 0.2); },
    hits: () => {
      for (let k = 0; k < 16; k++) click(sec(120 + k * 2.1), 0.45);
      click(sec(172), 1.2); piano(sec(205), 63, 0.9, -0.2); piano(sec(211), 62, 0.8, 0.2);
      for (let k = 0; k < 16; k++) click(sec(306 + k * 2.1), 0.45);
      click(sec(358), 1.2); [72, 75, 79, 84].forEach((m, k) => bell(sec(373 + k * 2), m, 0.8, k * 0.2 - 0.3));
      [490, 640].forEach((f) => pluck(sec(f), 79, 0.8));
    },
  },
};

const film = FILMS[FILM];
if (!film) { console.error("film: one of", Object.keys(FILMS).join(", ")); process.exit(1); }
const CUTS = film.cuts.map(sec), END = CUTS[CUTS.length - 1];
// The opening: the pad alone with the lead answering, then the groove at the first cut.
pad(0, film.chords[0][1], CUTS[0] + 0.3, 1); sub(0, film.root, CUTS[0], 0.5);
[1, 3, 5].forEach((b, k) => film.lead(b * BEAT, film.chords[0][1][k % 4] + 12, k));
for (let b = Math.round(CUTS[0] / BEAT); b < Math.round(END / BEAT); b++) {
  const t = b * BEAT, c = Math.floor(b / 4) % film.chords.length, [root, notes] = film.chords[c];
  kick(t, b % 2 ? 0.65 : 1); sub(t, root, 0.45); if (b % 2) snare(t, 0.8); hat(t + 0.25, 0.8); hat(t + 0.375, 0.4);
  if (b % 4 === 0) pad(t, notes, 2.1, 0.7);
  if (b % 2 === 0) film.lead(t + 0.25, notes[(b / 2) % notes.length] + 12, b);
}
CUTS.forEach((t) => film.cut(t));
film.hits();
// The end card: one chord held out.
kick(END); sub(END, film.root, 3.6, 0.9); pad(END, [...film.chords[0][1], film.chords[0][1][0] + 12], 3.8, 1.1); film.lead(END + 0.5, film.chords[0][1][1] + 12, 0);

/* ---------- a short room on the send ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.5 + lp * 0.5; buf[j] = src[i] + lp * 0.8; j = (j + 1) % n; out[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
  return out;
};
const vl = verb(sL, 0), vr = verb(sR, 23);
let peak = 0;
for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / at(1.2), i / at(0.004)); L[i] = Math.tanh((L[i] + vl[i] * 0.45) * 1.5) * fade; Rr[i] = Math.tanh((Rr[i] + vr[i] * 0.45) * 1.5) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); }
const gain = 0.89 / peak, pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
let rms = 0;
for (let i = 0; i < LEN; i++) { const l = L[i] * gain, r = Rr[i] * gain; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL(`lumeo-real-${FILM}.wav`, dir), pcm);
console.log(`lumeo-real-${FILM}.wav: 25.0 s, rms`, (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
