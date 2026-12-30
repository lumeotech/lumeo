"use client";

import type { Shell } from "@/lib/fireworks";

/** How much later than the light the sound arrives, in seconds: a burst some 120 m away. */
const LATE = 0.35;

/**
 * The show's sounds from second `from` on, made on the spot: the mortar's push, the boom a moment after its light, and
 * the crackle. Works on a live context and on the saved video's. Gives a function that stops it all.
 */
export function playSound(ctx: BaseAudioContext, shells: Shell[], from = 0, start = ctx.currentTime): { stop: () => void; loud: (v: number) => void } {
  const n = ctx.sampleRate * 2, noise = ctx.createBuffer(1, n, ctx.sampleRate), snaps = ctx.createBuffer(1, n, ctx.sampleRate), d = noise.getChannelData(0), c = snaps.getChannelData(0), out = ctx.createGain(), limit = ctx.createDynamicsCompressor();
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  for (let i = 0; i < 260; i++) { const at = Math.floor(Math.random() * (n - 400)), v = 0.3 + Math.random() * 0.7; for (let j = 0; j < 400; j++) c[at + j] += (Math.random() * 2 - 1) * v * Math.exp(-j / 45); }
  out.gain.value = 0.9; out.connect(limit).connect(ctx.destination);
  const made: AudioScheduledSourceNode[] = [];
  const burst = (at: number, long: number, buf: AudioBuffer, hz: [number, number], loud: number, x: number, type: BiquadFilterType = "lowpass") => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    s.buffer = buf; s.loop = true; f.type = type; f.frequency.setValueAtTime(hz[0], at); f.frequency.exponentialRampToValueAtTime(hz[1], at + long); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, at + long); p.pan.value = Math.max(-0.8, Math.min(0.8, x));
    s.connect(f).connect(g).connect(p).connect(out); s.start(at, Math.random()); s.stop(at + long); made.push(s);
  };
  const drop = (at: number, a: number, b: number, long: number, loud: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(a, at); o.frequency.exponentialRampToValueAtTime(b, at + long * 0.5); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0008, at + long);
    o.connect(g).connect(out); o.start(at); o.stop(at + long); made.push(o);
  };
  for (const s of shells) {
    const up = start + s.at - from, boom = up + s.rise + LATE, x = s.burst[0], big = Math.min(1, 0.45 + s.size * 0.35), last = Math.max(0, ...s.stars.map((a) => a.life));
    if (up >= start) { drop(up, 130, 44, 0.24, 0.3); burst(up, 0.18, noise, [900, 160], 0.25, x); }
    if (boom >= start) { drop(boom, 96, 34, 0.9, 0.6 * big); burst(boom, 1.5, noise, [2600, 90], 0.75 * big, x); }
    const rattle = s.stars.some((a) => a.crackle) ? boom + last * 0.85 : s.kind === "willow" ? boom + 0.9 : 0;
    if (rattle > start) burst(rattle, s.kind === "willow" ? 1.6 : 0.8, snaps, [5200, 3000], s.kind === "willow" ? 0.18 : 0.4, x, "bandpass");
  }
  return { stop() { for (const s of made) try { s.stop(); } catch { /* it had already ended */ } out.disconnect(); }, loud(v) { out.gain.setTargetAtTime(v, ctx.currentTime, 0.03); } };
}
