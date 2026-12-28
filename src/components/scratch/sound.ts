"use client";

/** The card's sounds, made on the spot: grit under a coin whose tone follows the hand, and the foil letting go. Works on a live context and on the saved video's. */
export function openSound(ctx: BaseAudioContext) {
  const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0), out = ctx.createGain(), grit = ctx.createBufferSource(), band = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), hand = ctx.createGain();
  // Noise broken up by small catches, as an edge skips over latex.
  for (let i = 0, catching = 1; i < n; i++) { if (i % 90 === 0) catching = 0.25 + Math.random() ** 3 * 1.6; d[i] = (Math.random() * 2 - 1) * catching; }
  grit.buffer = buf; grit.loop = true; band.type = "bandpass"; band.Q.value = 0.8; band.frequency.value = 2200; high.type = "highpass"; high.frequency.value = 900; hand.gain.value = 0; out.gain.value = 0.9;
  grit.connect(band).connect(high).connect(hand).connect(out).connect(ctx.destination); grit.start();
  const hiss = (at: number, long: number) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; s.loop = true; f.type = "bandpass"; f.Q.value = 1.4; f.frequency.setValueAtTime(900, at); f.frequency.exponentialRampToValueAtTime(5200, at + long);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.32, at + long * 0.5); g.gain.linearRampToValueAtTime(0, at + long);
    s.connect(f).connect(g).connect(out); s.start(at); s.stop(at + long);
  };
  const bell = (at: number, hz: number, loud: number) => {
    const o = ctx.createOscillator(), up = ctx.createOscillator(), g = ctx.createGain(), h = ctx.createGain();
    o.frequency.value = hz; up.frequency.value = hz * 2.76; h.gain.value = 0.25; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.5);
    o.connect(g); up.connect(h).connect(g); g.connect(out); for (const x of [o, up]) { x.start(at); x.stop(at + 1.6); }
  };
  return {
    /** `speed`: card heights a second; 0 lifts the hand. */
    move(speed: number, at = ctx.currentTime) { const v = Math.min(1, speed / 5); hand.gain.setTargetAtTime(speed > 0.05 ? 0.12 + v * 0.45 : 0, at, 0.018); band.frequency.setTargetAtTime(1500 + v * 2600, at, 0.03); },
    reveal(at = ctx.currentTime) { hand.gain.setTargetAtTime(0, at, 0.02); hiss(at, 1.15); [784, 988, 1175, 1568].forEach((f, i) => bell(at + 1.15 + i * 0.07, f, 0.16)); },
    loud(v: number) { out.gain.setTargetAtTime(v, ctx.currentTime, 0.02); },
  };
}
export type Sound = ReturnType<typeof openSound>;
