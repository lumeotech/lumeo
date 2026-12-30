"use client";

import type { Stereo } from "@/lib/brand-sound-render";
import { RATE, type Side } from "@/lib/vinyl";
import { DECK, type DeckMessage } from "@/lib/vinyl-deck";

export type Player = { /** Where the needle is and how fast it runs, 1 being the record's own speed. */ now: () => { pos: number; rate: number }; send: (m: DeckMessage) => void; close: () => void };

/** Only from a tap or a key: browsers keep a page silent until then. */
export async function openPlayer(side: Side, sounds: (Stereo | null)[]): Promise<Player> {
  const ctx = new AudioContext({ sampleRate: RATE }), url = URL.createObjectURL(new Blob([DECK], { type: "text/javascript" }));
  try {
    void ctx.resume();
    await ctx.audioWorklet.addModule(url);
    const node = new AudioWorkletNode(ctx, "deck", { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { segs: side.segs, loops: side.loops, total: side.total } });
    let last = { pos: 0, rate: 0, at: performance.now() };
    node.port.onmessage = ({ data: [pos, rate] }: MessageEvent<[number, number]>) => { last = { pos, rate, at: performance.now() }; };
    const send = (m: DeckMessage) => { if (m.pos !== undefined) last = { pos: m.pos, rate: last.rate, at: performance.now() }; node.port.postMessage(m); };
    sounds.forEach((sound, track) => { if (sound) send({ put: { track, sound } }); });
    node.connect(ctx.destination);
    return {
      // Between two reports from the sound thread the needle keeps its speed.
      now: () => ({ rate: last.rate, pos: Math.max(0, Math.min(side.total, last.pos + last.rate * RATE * Math.min(0.1, (performance.now() - last.at) / 1000))) }),
      send, close() { send({ close: true }); node.disconnect(); void ctx.close(); },
    };
  } catch (e) { void ctx.close(); throw e; } finally { URL.revokeObjectURL(url); }
}
