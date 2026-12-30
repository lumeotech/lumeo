import type { Knock } from "@/lib/claw";

/** The machine's sounds, made from plain waves. The same code plays live and writes the video's sound track. */
export function knock(ctx: BaseAudioContext, out: AudioNode, k: Knock, at = ctx.currentTime) {
  const tone = (from: number, f: number, long: number, level: number, type: OscillatorType = "sine", to = f) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, from); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), from + long * 0.6);
    g.gain.setValueAtTime(level, from); g.gain.exponentialRampToValueAtTime(0.0001, from + long);
    o.connect(g).connect(out); o.start(from); o.stop(from + long + 0.02);
  };
  const hard = Math.min(1, k.hard), body = 1 + (k.toy % 7) * 0.06;
  if (k.kind === "won") [72, 76, 79, 84].forEach((m, i) => { const f = 440 * 2 ** ((m - 69) / 12); tone(at + 0.12 + i * 0.09, f, 0.5, 0.13, "triangle"); tone(at + 0.12 + i * 0.09, f * 2, 0.25, 0.04); });
  else if (k.kind === "grab") { tone(at, 190, 0.09, 0.2, "triangle", 90); tone(at, 1900, 0.05, 0.05); }
  else if (k.kind === "let go") { tone(at, 260, 0.08, 0.16, "triangle", 420); tone(at, 2300, 0.04, 0.05); }
  else if (k.kind === "claw") { tone(at, 1350 * body, 0.07, 0.07 * hard); tone(at, 240, 0.06, 0.12 * hard, "sine", 120); }
  else { tone(at, (k.kind === "toy" ? 330 : 210) * body, 0.075, 0.2 * hard, "sine", 110); tone(at, 940 * body, 0.03, 0.05 * hard, "triangle"); }
}
