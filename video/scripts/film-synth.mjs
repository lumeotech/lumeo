// The small synthesizer behind our own 15 s film tracks: a few instruments, a short room, and a WAV writer.
import { mkdirSync, writeFileSync } from "node:fs";

export const SR = 44100;
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);
export function studio(seconds, seed = 11) {
  const LEN = Math.round(seconds * SR), L = new Float32Array(LEN), R = new Float32Array(LEN), sL = new Float32Array(LEN), sR = new Float32Array(LEN);
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
  /** Runs `fn(x)` over a note and adds what it gives, panned (-1 to 1) and sent to the room. */
  const note = (t, dur, fn, { pan = 0, send = 0.2 } = {}) => { const a = Math.round(t * SR), n = Math.round(dur * SR); for (let i = 0; i < n; i++) { const k = a + i; if (k < 0 || k >= LEN) continue; const s = fn(i / SR), l = s * (1 - pan), r = s * (1 + pan); L[k] += l; R[k] += r; sL[k] += l * send; sR[k] += r * send; } };
  const S = Math.sin, E = Math.exp, TAU = 2 * Math.PI;
  const kit = {
    rnd, note,
    /** A felt piano: soft hammer, few partials. */
    felt: (t, m, v = 1, pan = 0) => { const f = hz(m); let lp = 0; note(t, 1.8, (x) => { lp += 0.06 * (rnd() - lp); return (S(TAU * f * x) + 0.35 * S(TAU * 2.001 * f * x) * E(-x * 3) + 0.12 * S(TAU * 3.003 * f * x) * E(-x * 6) + lp * E(-x * 60) * 1.4) * E(-x * 2.6) * Math.min(1, x * 300) * 0.1 * v; }, { pan, send: 0.45 }); },
    /** A glass bell. */
    bell: (t, m, v = 1, pan = 0) => { const f = hz(m); note(t, 1.6, (x) => (S(TAU * f * x + 1.6 * E(-x * 5) * S(TAU * 3.5 * f * x)) * E(-x * 3.4)) * Math.min(1, x * 900) * 0.07 * v, { pan, send: 0.5 }); },
    bass: (t, m, len = 0.3, v = 1) => { const f = hz(m); let lp = 0; note(t, len, (x) => { const w = ((x * f) % 1) * 2 - 1; lp += 0.07 * (w - lp); return (lp + 0.7 * S(TAU * f * x)) * Math.min(1, x * 300) * Math.min(1, (len - x) / 0.04) * 0.17 * v; }, { send: 0.04 }); },
    pad: (t, notes, len, v = 1, bright = 0.05) => notes.forEach((m, k) => { const f = hz(m) * (1 + (k % 2 ? 0.0025 : -0.0025)); let lp = 0; note(t, len, (x) => { const w = ((x * f) % 1) * 2 - 1; lp += bright * (w - lp); return lp * Math.min(1, x / 0.3) * Math.min(1, (len - x) / 0.4) * 0.055 * v; }, { pan: (k / Math.max(1, notes.length - 1)) * 0.8 - 0.4, send: 0.5 }); }),
    kick: (t, v = 1) => { let ph = 0; note(t, 0.3, (x) => { ph += (44 + 105 * E(-x * 42)) / SR; return Math.tanh(S(TAU * ph) * 1.8) * E(-x * 11) * 0.32 * v; }, { send: 0 }); },
    clap: (t, v = 1) => { let lp = 0; note(t, 0.2, (x) => { const w = rnd(); lp += 0.4 * (w - lp); return (w - lp) * (x < 0.03 && Math.floor(x / 0.01) % 2 ? 0.5 : 1) * E(-x * 21) * 0.1 * v; }, { send: 0.4 }); },
    hat: (t, v = 1, pan = 0) => { let p = 0; note(t, 0.05, (x) => { const w = rnd(), s = (w - p) * E(-x * 110) * 0.032 * v; p = w; return s; }, { pan, send: 0.08 }); },
    click: (t, v = 1, pan = 0) => note(t, 0.03, (x) => (rnd() * E(-x * 520) + S(TAU * 2100 * x) * E(-x * 230) * 0.5) * 0.08 * v, { pan, send: 0.12 }),
    thump: (t, v = 1) => { let ph = 0; note(t, 0.5, (x) => { ph += (66 - 28 * Math.min(1, x * 4)) / SR; return S(TAU * ph) * E(-x * 7.5) * 0.32 * v; }, { send: 0.2 }); },
    /** Air moving past: noise whose tone sweeps from `a` to `b` (0 to 1). */
    sweep: (t, dur, a, b, v = 1) => { let lp = 0, hp = 0; note(t, dur, (x) => { const k = x / dur, c = a + (b - a) * k; lp += c * (rnd() - lp); hp += 0.15 * (lp - hp); return (lp - hp) * S(Math.PI * k) * 0.2 * v; }, { send: 0.3 }); },
  };
  /** One comb and two all-passes a side for the room, soft clipping, a level peak, 16-bit stereo. */
  const save = (name) => {
    const verb = (src, tune) => {
      const out = new Float32Array(LEN);
      for (const d of [1557, 1617, 1491, 1422]) { const n = d + tune, buf = new Float32Array(n); let j = 0, lp = 0; for (let i = 0; i < LEN; i++) { const y = buf[j]; lp = y * 0.5 + lp * 0.5; buf[j] = src[i] + lp * 0.82; j = (j + 1) % n; out[i] += y * 0.25; } }
      for (const d of [556, 441]) { const n = d + tune, buf = new Float32Array(n); let j = 0; for (let i = 0; i < LEN; i++) { const b = buf[j], x = out[i]; buf[j] = x + b * 0.5; out[i] = b - x * 0.5; j = (j + 1) % n; } }
      return out;
    };
    const vl = verb(sL, 0), vr = verb(sR, 23);
    let peak = 0, rms = 0;
    for (let i = 0; i < LEN; i++) { const fade = Math.min(1, (LEN - i) / (SR * 0.9), i / (SR * 0.004)); L[i] = Math.tanh((L[i] + vl[i] * 0.45) * 1.5) * fade; R[i] = Math.tanh((R[i] + vr[i] * 0.45) * 1.5) * fade; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
    const g = 0.89 / peak, pcm = Buffer.alloc(44 + LEN * 4);
    pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(LEN * 4, 40);
    for (let i = 0; i < LEN; i++) { const l = L[i] * g, r = R[i] * g; rms += (l * l + r * r) / 2; pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4); }
    const dir = new URL("../public/audio/", import.meta.url);
    mkdirSync(dir, { recursive: true });
    writeFileSync(new URL(name, dir), pcm);
    console.log(`${name}: ${seconds} s, rms ${(10 * Math.log10(rms / LEN)).toFixed(1)} dBFS`);
  };
  return { ...kit, save };
}
