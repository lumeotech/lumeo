// "Seam", an original 25 s track for the rebrand film (RebrandFilm.tsx), synthesized here so it is ours to use.
// 120 BPM, D major: a soft kick, a plucked bass, glassy chords and a metal "shing" each time the chrome seam crosses the
// picture. The opening is a held chord with the coin's flip on beat 6; the groove comes in with the page (4 s), the Fix
// and Apply presses get a click and a rising pair of notes, the picture's seam stops for a bar, and the end resolves.
// Run: node scripts/rebrand-music.mjs  ->  public/audio/lumeo-rebrand.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const START = { kits: 4, grid: 6, fix: 9.5, apply: 11.5, picture: 14, card: 18, end: 20.5 }; // as in RebrandFilm.tsx
const LEAD = { fix: 14, apply: 12 };
const SR = 44100, BEAT = 0.5, LEN = 25 * SR;
const { takes } = JSON.parse(readFileSync(new URL("../src/rebrand-takes.json", import.meta.url), "utf8"));
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 41;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

const kick = (t, v = 1) => { let ph = 0; each(t, 0.3, (i, x) => { ph += (46 + 100 * Math.exp(-x * 40)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.6) * Math.exp(-x * 10) * 0.42 * v; add(i, s, s); }); };
const hat = (t, v = 1, long = 70) => { let p = 0; each(t, 0.12, (i, x) => { const w = rnd(), s = (w - p) * Math.exp(-x * long) * 0.045 * v; p = w; add(i, s * 0.8, s * 1.1, 0.1); }); };
const clap = (t, v = 1) => { let lp = 0; each(t, 0.25, (i, x) => { const w = rnd(); lp += 0.35 * (w - lp); const s = (w - lp) * (Math.exp(-x * 24) * 0.6 + ([0, 0.01, 0.021].some((o) => x >= o && x < o + 0.005) ? 0.7 : 0)) * 0.09 * v; add(i, s, s, 0.45); }); };
/** A plucked bass: a sine with a short bright attack. */
const bass = (t, m, len, v = 1) => { let ph = 0, lp = 0; const f = hz(m); each(t, len, (i, x) => { ph = (ph + f / SR) % 1; const env = Math.min(1, x * 400) * Math.min(1, (len - x) / 0.02) * (0.6 + 0.4 * Math.exp(-x * 8)); lp += (0.04 + 0.3 * Math.exp(-x * 12)) * (ph * 2 - 1 - lp); const s = Math.tanh(Math.sin(2 * Math.PI * ph) + lp * 0.7) * env * 0.17 * v; add(i, s, s); }); };
/** Glass: each note a sine with a soft bell partial, spread across the stereo field. */
const glass = (t, notes, len = 0.5, v = 1, attack = 0.004) => notes.forEach((m, k) => { const f = hz(m), pan = (k / (notes.length - 1 || 1)) * 0.8 - 0.4; each(t, len + 0.6, (i, x) => { const env = Math.min(1, x / attack) * (x < len ? Math.exp(-x * 1.2) : Math.exp(-len * 1.2 - (x - len) * 7)); const s = (Math.sin(2 * Math.PI * f * x) + 0.22 * Math.sin(2 * Math.PI * f * 2.76 * x) * Math.exp(-x * 5) + 0.12 * Math.sin(2 * Math.PI * f * 2 * x)) * env * 0.034 * v; add(i, s * (1 - pan), s * (1 + pan), 0.35); }); });
const bell = (t, m, v = 1, len = 1.6) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x + 1.2 * Math.exp(-x * 6) * Math.sin(2 * Math.PI * f * 3.01 * x)) * Math.exp(-x * 3) + 0.25 * Math.sin(2 * Math.PI * f * 4 * x) * Math.exp(-x * 9)) * Math.min(1, x * 900) * 0.09 * v; add(i, s, s, 0.5); }); };
/** The seam crossing: noise swept up through a band, with two metal partials gliding down across the stereo field. */
const shing = (t, v = 1, dur = 0.5) => { let lp = 0, hp = 0; each(t - 0.12, dur, (i, x) => { const k = x / dur, env = Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 2; lp += (0.05 + 0.45 * k) * (rnd() - lp); hp += 0.08 * (lp - hp); const ring = (Math.sin(2 * Math.PI * (5200 - 2200 * k) * x) + 0.6 * Math.sin(2 * Math.PI * (7900 - 3100 * k) * x)) * 0.18; const s = ((lp - hp) * 0.9 + ring) * env * 0.17 * v; add(i, s * (0.4 + k * 1.2), s * (1.6 - k * 1.2), 0.3); }); };
const click = (t, v = 1) => each(t, 0.03, (i, x) => { const s = (rnd() * 0.5 + Math.sin(2 * Math.PI * 1900 * x)) * Math.exp(-x * 260) * 0.16 * v; add(i, s, s, 0.15); });

const CH = { D: [38, [62, 66, 69, 73]], Bm: [35, [62, 66, 69, 74]], G: [43, [62, 67, 71, 74]], A: [45, [61, 64, 69, 73]], Em: [40, [62, 67, 71, 76]] };
/** `n` beats of groove from beat `b`. */
const groove = (b, n, [root, notes], { chords = true, light = false } = {}) => {
  for (let k = 0; k < n; k++) {
    const t = (b + k) * BEAT;
    kick(t, light ? 0.7 : 1); hat(t + 0.25, 1, 40); hat(t + 0.125, 0.35); hat(t + 0.375, 0.45);
    if (!light && (b + k) % 2 === 1) clap(t);
    bass(t, root, 0.18); bass(t + 0.375, root + 12, 0.1, 0.8);
    if (chords && k % 2 === 0) glass(t + 0.25, notes, 0.18, 0.8);
  }
};

// 0 to 4 s: a held chord, the coin's slow turn, its flip on beats 6 to 7
glass(0, [50, ...CH.D[1]], 2.6, 1.2, 0.08); bass(0, 38, 1.8, 0.7);
[2, 4, 6].forEach((b) => kick(b * BEAT, 0.55)); hat(1.75, 0.6); hat(2.75, 0.6);
glass(2, CH.Bm[1], 1.4, 0.9, 0.05);
{ let ph = 0; each(2.5, 1.0, (i, x) => { const k = x; ph = (ph + hz(74 + 12 * k * k) / SR) % 1; const s = Math.sin(2 * Math.PI * ph) * Math.sin(Math.PI * k) * 0.05; add(i, s * (1 - k), s * (1 + k), 0.5); }); }
bell(3.5, 81, 0.6);
// 4 s on: the page
groove(8, 4, CH.D); groove(12, 4, CH.Bm);
groove(16, 3, CH.G); groove(19, 4, CH.A);
// Fix: the press, then the check passing
const fix = (f) => START.fix + (f - takes.fix.press + LEAD.fix) / 30;
click(fix(takes.fix.press), 1.4); bell(fix(takes.fix.fixed), 78, 0.8); bell(fix(takes.fix.fixed) + 0.12, 85, 0.7);
// Apply: the press and the six designs landing
const apply = (f) => START.apply + (f - takes.apply.press + LEAD.apply) / 30;
groove(23, 2, CH.Em); groove(25, 3, CH.G);
click(apply(takes.apply.press), 1.6); kick(apply(takes.apply.press), 0.8);
[74, 76, 78, 81, 83, 86].forEach((m, i) => bell(apply(takes.apply.done) + i * 0.07, m, 0.55, 1.1));
// 14 to 18 s: the picture; the seam stops for a bar (15.5 to 16.5 s), then goes on
groove(28, 3, CH.D); glass(14, CH.D[1], 1.2, 1.1);
glass(15.5, [...CH.Bm[1], 78], 1.0, 1.0, 0.03); bass(15.5, 35, 0.9, 0.8); kick(15.5, 0.6);
groove(33, 3, CH.A);
bell(14 + 94 / 30, 81, 0.7);
// 18 to 20.5 s: the card
groove(36, 5, CH.G, { light: true });
// 20.5 s: the end, out on D
kick(20.5); bass(20.5, 38, 0.6); glass(20.5, [50, ...CH.D[1], 78], 2.4, 1.3, 0.01); clap(21);
groove(42, 4, CH.D, { chords: false, light: true });
bell(20.5 + 22 / 30, 81, 0.8); bell(20.5 + 30 / 30, 86, 0.6);
kick(23); bass(23, 38, 1.4, 0.8); glass(23, [...CH.D[1], 81], 1.6, 0.9, 0.02);
Object.values(START).forEach((t) => shing(t, 1));
shing(14 + 17 / 30 + 0.4, 0.7, 0.6); shing(14 + 75 / 30 + 0.25, 0.8);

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
writeFileSync(new URL("lumeo-rebrand.wav", dir), pcm);
console.log("lumeo-rebrand.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
