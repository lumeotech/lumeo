// An original track for the MCP fun fact films (McpFilm.tsx, 16 bars, and McpFilm2.tsx, 18 bars), synthesized here so it is ours to use. Built like
// hub-music.mjs (120 BPM, one chord per bar, so one bar is 60 frames and every cut lands on a downbeat) with its own
// chords in E minor (Em9, Cmaj7, Am9, Bm7, ending on Cmaj9). Pad and arp for the open, drums from the call (bar 2), only
// the pad, the arp and one kick per bar while the server refuses (bars 5-8), and the full beat with claps when the same
// sentence passes (bar 9 until the end card, three bars before the end).
// Run: node scripts/mcp-music.mjs [bars]  ->  public/audio/lumeo-mcp.wav, or lumeo-mcp-<bars>.wav (16-bit stereo, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100, BPM = 120, BEAT = 60 / BPM, BAR = BEAT * 4, BARS = Number(process.argv[2] ?? 16);
const LEN = Math.round(BARS * BAR * SR); // the video's length
const L = new Float32Array(LEN), R = new Float32Array(LEN);
const sendL = new Float32Array(LEN), sendR = new Float32Array(LEN); // reverb send

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
let seed = 11;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
const at = (t) => Math.round(t * SR);
const add = (i, l, r, send = 0) => { if (i < 0 || i >= LEN) return; L[i] += l; R[i] += r; sendL[i] += l * send; sendR[i] += r * send; };

// one chord per bar: root (for the bass) and voicing (MIDI)
const CHORDS = [
  { root: 40, notes: [55, 59, 62, 64, 66] }, // Em9
  { root: 36, notes: [52, 55, 59, 64, 67] }, // Cmaj7
  { root: 45, notes: [55, 59, 60, 64, 67] }, // Am9
  { root: 47, notes: [54, 57, 59, 62, 66] }, // Bm7
];
const chordAt = (bar) => (bar >= BARS - 1 ? { root: 36, notes: [52, 55, 59, 62, 64, 67] } : CHORDS[bar % 4]); // ends on Cmaj9

/* ---------- pad: detuned saws through a soft low-pass, slow swell per bar ---------- */
for (let bar = 0; bar < BARS; bar++) {
  const c = chordAt(bar), t0 = bar * BAR, dur = bar === BARS - 1 ? 2.6 : BAR + 0.15;
  const n0 = at(t0), n1 = Math.min(LEN, at(t0 + dur));
  c.notes.forEach((m, k) => {
    const f = hz(m), pan = (k / (c.notes.length - 1)) * 0.6 - 0.3;
    const det = [-0.11, 0, 0.12].map((d) => f * Math.pow(2, d / 12));
    const ph = det.map(() => (rnd() + 1) / 2), lp = [0, 0];
    for (let i = n0; i < n1; i++) {
      const t = (i - n0) / SR;
      const env = Math.min(1, t / 0.5) * Math.min(1, (dur - t) / (bar === BARS - 1 ? 2.2 : 0.35));
      let s = 0;
      det.forEach((fd, j) => { ph[j] = (ph[j] + fd / SR) % 1; s += ph[j] * 2 - 1; });
      const cut = 0.035 + 0.02 * Math.sin(t * 1.3 + k); // gentle movement in the filter
      lp[0] += cut * (s - lp[0]); lp[1] += cut * (lp[0] - lp[1]);
      const v = lp[1] * env * 0.055;
      add(i, v * (1 - pan), v * (1 + pan), 0.55);
    }
  });
}

/* ---------- arp: a soft pluck on 8ths, chord tones up and down, with a ping-pong delay ---------- */
const arpL = new Float32Array(LEN), arpR = new Float32Array(LEN);
for (let bar = 0; bar < BARS - 1; bar++) {
  const notes = chordAt(bar).notes.map((m) => m + 12);
  const order = [0, 1, 3, 2, 4, 2, 3, 1];
  for (let s = 0; s < 8; s++) {
    if (bar >= BARS - 2 && s > 3) break;
    const f = hz(notes[order[s] % notes.length]), n0 = at(bar * BAR + s * BEAT / 2), vel = s % 2 ? 0.7 : 1;
    let ph = 0;
    for (let i = n0; i < Math.min(LEN, n0 + at(0.5)); i++) {
      const t = (i - n0) / SR, env = Math.exp(-t * 9) * Math.min(1, t * 400);
      ph += f / SR;
      const v = (Math.sin(2 * Math.PI * ph) + 0.25 * Math.sin(4 * Math.PI * ph)) * env * 0.075 * vel;
      arpL[i] += v; arpR[i] += v;
    }
  }
}
const dly = at(BEAT * 0.75);
for (let i = 0; i < LEN; i++) {
  const l = arpL[i] + (i >= dly ? arpR[i - dly] * 0.38 : 0);
  const r = arpR[i] + (i >= dly ? arpL[i - dly] * 0.38 : 0);
  arpL[i] = l; arpR[i] = r;
  add(i, l * 0.9, r * 0.9, 0.35);
}

/* ---------- drums ---------- */
const kick = (t, v = 1) => {
  const n0 = at(t); let ph = 0;
  for (let i = n0; i < Math.min(LEN, n0 + at(0.42)); i++) {
    const x = (i - n0) / SR, f = 46 + 95 * Math.exp(-x * 32);
    ph += f / SR;
    const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.6) * Math.exp(-x * 7.5) * 0.36 * v + (x < 0.004 ? rnd() * 0.05 : 0);
    add(i, s, s);
  }
};
const hat = (t, v = 1) => {
  const n0 = at(t); let prev = 0;
  for (let i = n0; i < Math.min(LEN, n0 + at(0.06)); i++) {
    const x = (i - n0) / SR, w = rnd(), h = w - prev; prev = w;
    const s = h * Math.exp(-x * 70) * 0.045 * v;
    add(i, s * 0.8, s * 1.1, 0.1);
  }
};
const clap = (t) => {
  const n0 = at(t); let bp = 0, lp = 0;
  for (let i = n0; i < Math.min(LEN, n0 + at(0.25)); i++) {
    const x = (i - n0) / SR, burst = [0, 0.011, 0.022].some((o) => x >= o && x < o + 0.008) ? 1 : 0;
    const w = rnd(); lp += 0.25 * (w - lp); bp = w - lp;
    const s = bp * (burst * 0.9 + Math.exp(-(Math.max(0, x - 0.022)) * 26) * 0.6) * 0.09;
    add(i, s, s, 0.5);
  }
};
const bass = (t, m, len) => {
  const n0 = at(t), f = hz(m); let ph = 0;
  for (let i = n0; i < Math.min(LEN, n0 + at(len)); i++) {
    const x = (i - n0) / SR, env = Math.min(1, x * 200) * Math.min(1, (len - x) / 0.03);
    ph += f / SR;
    const s = Math.tanh(Math.sin(2 * Math.PI * ph) * 1.4 + 0.3 * Math.sin(4 * Math.PI * ph)) * env * 0.12;
    add(i, s, s);
  }
};
for (let bar = 2; bar < BARS - 1; bar++) {
  const t0 = bar * BAR, full = bar < BARS - 3 && (bar < 5 || bar > 8);
  for (let b = 0; b < 4; b++) {
    if (full || b === 0) kick(t0 + b * BEAT, full ? 1 : 0.8);
    if (full) hat(t0 + b * BEAT + BEAT / 2, 1);
    if (full && bar >= 9) hat(t0 + b * BEAT + BEAT * 0.75, 0.45);
    if (bar >= 9 && bar < BARS - 3 && (b === 1 || b === 3)) clap(t0 + b * BEAT);
  }
  if (full) {
    const r = chordAt(bar).root;
    bass(t0, r, BEAT * 0.9); bass(t0 + BEAT * 1.5, r, BEAT * 0.45); bass(t0 + BEAT * 2.5, r + 12, BEAT * 0.4); bass(t0 + BEAT * 3, r, BEAT * 0.8);
  }
}

/* ---------- swells into the cuts: filtered noise rising for a beat, and for a bar before the pass ---------- */
const swell = (end, len, v) => {
  const n0 = at(end - len), n1 = at(end); let lp = 0;
  for (let i = n0; i < n1; i++) {
    const x = (i - n0) / (n1 - n0); lp += (0.02 + 0.5 * x * x) * (rnd() - lp);
    const s = lp * x * x * v;
    add(i, s, s, 0.4);
  }
};
swell(2 * BAR, BEAT, 0.12);
swell(9 * BAR, BAR, 0.2);
swell((BARS - 3) * BAR, BEAT, 0.12);

/* ---------- reverb: four combs and two all-passes per side (Schroeder) on the send ---------- */
const verb = (src, tune) => {
  const out = new Float32Array(LEN);
  [1557, 1617, 1491, 1422].forEach((d0) => {
    const d = d0 + tune, buf = new Float32Array(d); let j = 0, lp = 0;
    for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.7 + lp * 0.3; buf[j] = src[i] + lp * 0.84; j = (j + 1) % d; out[i] += y * 0.25; }
  });
  [556, 441].forEach((d0) => {
    const d = d0 + tune, buf = new Float32Array(d); let j = 0;
    for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % d; }
  });
  return out;
};
const vl = verb(sendL, 0), vr = verb(sendR, 23);

/* ---------- master: reverb in, a soft clip, a short fade at the end, normalized to -1 dBFS ---------- */
let peak = 0;
for (let i = 0; i < LEN; i++) {
  const fade = Math.min(1, (LEN - i) / at(1.2), i / at(0.05));
  L[i] = Math.tanh((L[i] + vl[i] * 0.32) * 1.3) * fade;
  R[i] = Math.tanh((R[i] + vr[i] * 0.32) * 1.3) * fade;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const gain = 0.89 / peak;
const pcm = Buffer.alloc(44 + LEN * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVE", 8); pcm.write("fmt ", 12);
pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24);
pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
for (let i = 0; i < LEN; i++) {
  pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * gain)) * 32767), 44 + i * 4);
  pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * gain)) * 32767), 46 + i * 4);
}
const FILE = BARS === 16 ? "lumeo-mcp.wav" : `lumeo-mcp-${BARS}.wav`;
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL(FILE, dir), pcm);
console.log(`${FILE}: ${(LEN / SR).toFixed(1)} s, peak gain ${gain.toFixed(2)}`);
