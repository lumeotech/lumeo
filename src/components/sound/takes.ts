"use client";

import { compose, MOODS, moodOf, readTraits, type MoodId, type Score, type Traits } from "@/lib/brand-sound";
import type { Stereo } from "@/lib/brand-sound-render";
import type { Kit } from "@/lib/kit";
import { readMark } from "./stage";

/** The take a person settled on for each kit, kept in this browser, so the video timeline plays the loop they heard on /sound. */
export type Take = { mood: MoodId; seed: number };
const KEY = "lumeo.sound.v1";
const all = (): Record<string, Take> => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}; } catch { return {}; } };

export function savedTake(t: Traits): Take {
  const k = all()[t.id], ok = k && MOODS.some((m) => m.id === k.mood) && Number.isInteger(k.seed) && k.seed > 0;
  return ok ? { mood: k.mood, seed: k.seed } : { mood: "bright", seed: 1 };
}
export function saveTake(t: Traits, take: Take) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...all(), [t.id]: take })); } catch { /* storage is off: the take lasts as long as the page */ }
}

/** Plays scores in a worker, one answer after another. Call what it returns to stop early. */
export function perform(scores: Score[], done: (score: Score, sound: Stereo) => void, fail: () => void): () => void {
  const worker = new Worker(new URL("./sound.worker.ts", import.meta.url), { type: "module" });
  let next = 0;
  worker.onmessage = ({ data }: MessageEvent<Stereo>) => { done(scores[next++], data); if (next === scores.length) worker.terminate(); };
  worker.onerror = () => { worker.terminate(); fail(); };
  for (const s of scores) worker.postMessage(s);
  return () => worker.terminate();
}

let kept: { key: string; loop: Promise<Stereo> } | null = null;
/** The kit's own loop, for the video timeline. The last one is kept. */
export async function brandLoop(kit: Kit): Promise<Stereo> {
  const traits = readTraits(kit, await readMark(kit.logo.src)), take = savedTake(traits), key = JSON.stringify([traits, take]);
  if (kept?.key !== key) {
    const mine = { key, loop: new Promise<Stereo>((ok, no) => perform([compose(traits, moodOf(take.mood), "loop", take.seed)], (_, s) => ok(s), () => no(new Error("The brand sound could not be made")))) };
    kept = mine;
    mine.loop.catch(() => { if (kept === mine) kept = null; });
  }
  return kept.loop;
}
