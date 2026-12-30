"use client";

import type { Hit } from "@/lib/pinball";

/** The machine's sounds, made from plain waves. The same code plays live and writes the video's sound track. */
const CHIME = [76, 79, 83, 88, 91, 95];
export function ring(ctx: BaseAudioContext, out: AudioNode, h: Hit, at = ctx.currentTime) {
  const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
  const tone = (from: number, f: number, long: number, level: number, type: OscillatorType = "sine", to = f) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, from); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), from + long * 0.5);
    g.gain.setValueAtTime(level, from); g.gain.exponentialRampToValueAtTime(0.0001, from + long);
    o.connect(g).connect(out); o.start(from); o.stop(from + long + 0.02);
  };
  const thud = (level: number, f = 190) => tone(at, f, 0.11, level, "sine", 55), chime = (m: number, level: number) => { tone(at, hz(m), 0.6, level); tone(at, hz(m) * 2.76, 0.28, level * 0.45); };
  if (h.kind === "part") { chime(CHIME[(h.at ?? 0) % CHIME.length], 0.2); thud(0.28); }
  else if (h.kind === "sling") { chime(71, 0.09); thud(0.34, 240); }
  else if (h.kind === "flip") thud(0.4, 150);
  else if (h.kind === "launch") { thud(0.5, 130); tone(at, 180, 0.4, 0.05, "triangle", 900); }
  else if (h.kind === "full") [64, 68, 71, 76, 80, 83, 88].forEach((m, i) => tone(at + i * 0.06, hz(m + 12), 0.4, 0.1, "triangle"));
  else if (h.kind === "drain") tone(at, 220, 0.6, 0.16, "triangle", 60);
  else if (h.kind === "over") [76, 71, 68, 64].forEach((m, i) => tone(at + 0.25 + i * 0.14, hz(m), 0.6, 0.1, "triangle"));
  else tone(at, h.kind === "post" ? 900 : 1500, 0.04, 0.1 * h.hard, "triangle");
}
