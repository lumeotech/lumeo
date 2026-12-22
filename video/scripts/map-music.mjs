// "Night plots", an original 25 s track for the map film (MapFilm.tsx), synthesized here so it is ours to use.
// 120 BPM in D major: a warm pad, a plucked arpeggio, a soft kick and clap, a round bass. The opening is the pad and a
// tick for each open plot, then a rising pluck for each tower that goes up (1.75 to 3.3 s); the groove comes in with the
// page (4.5 s), each tower the pointer stops on gets a bell, the search gets a click per key and a rush as the camera
// flies, the picture lands on a thud, and the end card's squares fill in on a run of plucks before the last chord.
// Run: node scripts/map-music.mjs  ->  public/audio/lumeo-map.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const B = 15, FPS = 30, OPEN = 9 * B, CITY = 8 * B, HOVER = 9 * B, SEARCH = 9 * B, PICTURE = 6 * B; // as in MapFilm.tsx
const S_CITY = OPEN, S_HOVER = S_CITY + CITY, S_SEARCH = S_HOVER + HOVER, S_PICTURE = S_SEARCH + SEARCH, S_END = S_PICTURE + PICTURE;
const sec = (frame) => frame / FPS;
const { takes } = JSON.parse(readFileSync(new URL("../src/map-takes.json", import.meta.url), "utf8"));
const SEARCH_FROM = Math.max(0, takes.search.type - 10); // as in MapFilm.tsx

const SR = 44100, BEAT = 0.5, LEN = 25 * SR;
const L = new Float32Array(LEN), Rr = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
const hz = (m) => 440 * 2 ** ((m - 69) / 12), at = (t) => Math.round(t * SR);
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; Rr[i] += r; sL[i] += l * send; sR[i] += r * send; };
const each = (t, dur, fn) => { const n0 = at(t), n = at(dur); for (let i = 0; i < n; i++) fn(n0 + i, i / SR); };

const kick = (t, v = 1) => { let ph = 0; each(t, 0.36, (i, x) => { ph += (44 + 110 * Math.exp(-x * 36)) / SR; const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.6) * Math.exp(-x * 8) * 0.42 * v; add(i, s, s); }); };
const hat = (t, v = 1, long = 70) => { let p = 0; each(t, 0.12, (i, x) => { const w = rnd(), s = (w - p) * Math.exp(-x * long) * 0.045 * v; p = w; add(i, s * 0.8, s * 1.1, 0.1); }); };
const clap = (t, v = 1) => { let lp = 0; each(t, 0.3, (i, x) => { const w = rnd(); lp += 0.35 * (w - lp); const s = (w - lp) * (Math.exp(-x * 22) * 0.55 + ([0, 0.011, 0.022].some((o) => x >= o && x < o + 0.005) ? 0.8 : 0)) * 0.09 * v; add(i, s, s, 0.5); }); };
const bass = (t, m, len, v = 1) => { let ph = 0; const f = hz(m); each(t, len, (i, x) => { ph = (ph + f / SR) % 1; const env = Math.min(1, x * 250) * Math.min(1, (len - x) / 0.03); const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.2 + Math.sin(4 * Math.PI * ph) * 0.2) * env * 0.2 * v; add(i, s, s); }); };
/** A plucked string (Karplus-Strong), bright to dark. */
const pluck = (t, m, v = 1, pan = 0, len = 1.2) => {
  const n = Math.max(2, Math.round(SR / hz(m))), buf = new Float32Array(n);
  for (let k = 0; k < n; k++) buf[k] = rnd();
  let j = 0;
  each(t, len, (i, x) => { const a = buf[j], b = buf[(j + 1) % n]; buf[j] = (a + b) * 0.4985; j = (j + 1) % n; const s = a * 0.11 * v * Math.min(1, x * 2000) * Math.min(1, (len - x) / 0.05); add(i, s * (1 - pan), s * (1 + pan), 0.35); });
};
const bell = (t, m, v = 1, len = 1.6) => { const f = hz(m); each(t, len, (i, x) => { const s = (Math.sin(2 * Math.PI * f * x + 1.2 * Math.exp(-x * 6) * Math.sin(2 * Math.PI * f * 3.5 * x)) * Math.exp(-x * 3) + 0.25 * Math.sin(2 * Math.PI * f * 2 * x) * Math.exp(-x * 6)) * Math.min(1, x * 900) * 0.09 * v; add(i, s, s, 0.55); }); };
/** A pad: detuned saws through a slow low-pass, for `len` seconds. */
const pad = (t, notes, len, v = 1, open = 0.3) => notes.forEach((m, k) => [-0.07, 0.07].forEach((d, q) => { const f = hz(m + d); let ph = rnd() * 0.5 + 0.5, lp = 0; const pan = (k / (notes.length - 1 || 1) - 0.5) * 0.8 * (q ? 1 : -1); each(t, len, (i, x) => { ph = (ph + f / SR) % 1; const env = Math.min(1, x / 0.35) * Math.min(1, (len - x) / 0.5); lp += (0.015 + open * 0.05) * (ph * 2 - 1 - lp); const s = lp * env * 0.03 * v; add(i, s * (1 - pan), s * (1 + pan), 0.45); }); }));
const tick = (t, v = 1, pan = 0) => each(t, 0.03, (i, x) => { const s = Math.sin(2 * Math.PI * 1900 * x) * Math.exp(-x * 220) * 0.06 * v; add(i, s * (1 - pan), s * (1 + pan), 0.3); });
const key = (t, v = 1) => each(t, 0.05, (i, x) => { const s = (rnd() * Math.exp(-x * 500) * 0.6 + Math.sin(2 * Math.PI * 3100 * x) * Math.exp(-x * 160) * 0.4) * 0.08 * v; add(i, s, s, 0.15); });
/** Air rising into a cut. */
const rush = (t, v = 1) => { let lp = 0, hp = 0; each(t - 0.4, 0.7, (i, x) => { const k = x < 0.4 ? x / 0.4 : Math.max(0, 1 - (x - 0.4) / 0.3); lp += (0.03 + 0.35 * k * k) * (rnd() - lp); hp += 0.02 * (lp - hp); const s = (lp - hp) * k * k * 0.18 * v; add(i, s * (0.7 + k * 0.3), s * (1.3 - k * 0.3), 0.25); }); };
const thud = (t, v = 1) => { kick(t, 1.1 * v); let lp = 0; each(t, 0.25, (i, x) => { lp += 0.08 * (rnd() - lp); const s = lp * Math.exp(-x * 18) * 0.5 * v; add(i, s, s, 0.2); }); };

// D major: I, vi, IV, V
const CH = { D: [38, [62, 66, 69, 73]], Bm: [35, [62, 66, 69, 71]], G: [31, [62, 67, 71, 74]], A: [33, [61, 64, 69, 73]] };
const ARP = [0, 1, 2, 3, 2, 1, 3, 2];
/** Bars of groove from beat `b`: kick on the beat, clap on 2 and 4, a pluck run in eighths. */
const groove = (b, n, [root, notes], { claps = true, arp = true, v = 1 } = {}) => {
  for (let k = 0; k < n; k++) {
    const t = (b + k) * BEAT;
    kick(t, 0.9 * v); hat(t + 0.25, v); if (k % 2) hat(t + 0.125, 0.5 * v);
    if (claps && (b + k) % 2 === 1) clap(t, v);
    bass(t, root, 0.22, v); bass(t + 0.25, root + 12, 0.12, 0.7 * v);
    if (arp) [0, 0.25].forEach((o, q) => pluck(t + o, notes[ARP[(k * 2 + q) % 8]] + 12, 0.55 * v, q ? 0.3 : -0.3, 0.6));
  }
};

// 0 to 4.5 s: the coin alone; a tick for each open plot, then a pluck for each tower going up
pad(0, CH.D[1], 4.6, 1, 0.15); bass(0, 38, 2.0, 0.6); bell(0.05, 74, 0.8, 2.4);
for (let n = 0; n < 24; n++) tick(sec(6 + n * 0.6), 0.8, n % 2 ? 0.4 : -0.4);
const PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86];
for (let n = 0; n < 24; n++) pluck(sec(3.5 * B + n * 2), PENTA[Math.min(PENTA.length - 1, Math.floor(n / 2.4))], 0.75, n % 2 ? 0.35 : -0.35, 0.8);
kick(3 * BEAT, 0.5); kick(5 * BEAT, 0.6); kick(7 * BEAT, 0.7); kick(8 * BEAT, 0.8); clap(8 * BEAT, 0.6);
// 4.5 to 8.5 s: the city comes down; the groove starts
pad(4.5, CH.D[1], 4, 0.8, 0.3); groove(9, 4, CH.D); groove(13, 4, CH.Bm);
// 8.5 to 13 s: a bell for each tower the pointer stops on
pad(8.5, CH.G[1], 4.6, 0.8, 0.35); groove(17, 5, CH.G); groove(22, 4, CH.A);
const h = takes.hover, hfrom = Math.max(0, h.on0 - 22);
[[h.on0, 81], [h.on1, 85], [h.on2, 88]].forEach(([f, m]) => { const t = sec(S_HOVER + f - hfrom); bell(t, m, 0.9, 1.4); tick(t, 1.2); });
// 13 to 17.5 s: four keys, then the camera flies to the tower and its card opens
pad(13, CH.Bm[1], 4.6, 0.8, 0.4); groove(26, 4, CH.Bm, { arp: false }); groove(30, 5, CH.G);
const sch = takes.search;
for (let i = 0; i < 4; i++) key(sec(S_SEARCH + sch.type - SEARCH_FROM + i * 4.5), 1.1);
{ const t = sec(S_SEARCH + sch.enter - SEARCH_FROM); key(t, 1.6); rush(t + 0.45, 1.2); bell(t + 0.5, 86, 0.8, 1.6); bell(t + 0.62, 90, 0.6, 1.4); }
// 17.5 to 20.5 s: the picture lands
pad(17.5, CH.A[1], 3.1, 0.9, 0.45); thud(sec(S_PICTURE + 5)); groove(36, 5, CH.A, { v: 0.9 });
// 20.5 to 25 s: the squares fill in ring by ring, the link pops, and out on D
pad(20.5, [...CH.D[1], 78], 4.5, 1, 0.5);
for (let r = 0; r <= 7; r++) pluck(sec(S_END + 2 + r * 2.2), PENTA[Math.min(PENTA.length - 1, 3 + r)], 0.85, r % 2 ? 0.3 : -0.3, 1);
kick(sec(S_END), 1); bass(sec(S_END), 38, 1.2, 0.9);
{ const t = sec(S_END + 18); kick(t, 1); clap(t, 0.9); bass(t, 38, 0.9); bell(t, 86, 1, 2.2); }
kick(23, 0.8); bass(23, 38, 1.4, 0.8); bell(23.02, 74, 0.7, 2); kick(24, 0.5);
[S_CITY, S_HOVER, S_SEARCH, S_PICTURE, S_END].forEach((f) => rush(sec(f), 1));

/* ---------- a short room on the send ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  for (const d0 of [1557, 1617, 1491, 1422]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.55 + lp * 0.45; buf[j] = src[i] + lp * 0.8; j = (j + 1) % n; out[i] += y * 0.25; } }
  for (const d0 of [556, 441]) { const n = d0 + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
  return out;
};
const vl = verb(sL, 0), vr = verb(sR, 23);
let peak = 0;
for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / at(1.0), i / at(0.004)); L[i] = Math.tanh((L[i] + vl[i] * 0.45) * 1.4) * fade; Rr[i] = Math.tanh((Rr[i] + vr[i] * 0.45) * 1.4) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); }
const gain = 0.89 / peak, pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
let rms = 0;
for (let i = 0; i < LEN; i++) { const l = L[i] * gain, r = Rr[i] * gain; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("lumeo-map.wav", dir), pcm);
console.log("lumeo-map.wav: 25.0 s, rms", (10 * Math.log10(rms / LEN)).toFixed(1), "dBFS");
