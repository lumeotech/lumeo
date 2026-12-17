import { keepsSourceFigures } from "./brand-series.ts";
import type { BvFormatId, BvTemplate } from "./brand-video.ts";
import { MAX_TEXT } from "./parse.ts";

/**
 * What GPU nodes do for a brand video, beside the template that places and moves everything: a scene under the
 * video (an image job, filed through /api/generate), a voice-over (a voice job) and, only when asked, a shorter
 * sentence (a small text job). The logo, the words and the figures are never drawn or changed by a model: a shorter
 * sentence is offered, never applied, and refused when a figure was added, dropped or changed.
 */

/** The studio format whose scene suits a video format (/api/generate takes studio formats). */
export const SCENE_FORMAT: Record<BvFormatId, string> = { "16x9": "post-16x9", square: "square", story: "story" };

/** The voices offered (Kokoro-82M's), by name. */
export const VOICES = [
  { id: "af_heart", label: "Heart" },
  { id: "am_michael", label: "Michael" },
  { id: "bf_emma", label: "Emma" },
  { id: "bm_george", label: "George" },
] as const;
export type VoiceId = (typeof VOICES)[number]["id"];
export const isVoice = (v: unknown): v is VoiceId => VOICES.some((x) => x.id === v);

/** A little faster than speech, so a sentence fits the video's 9 seconds more often. */
export const VOICE_SPEED = 1.1;
/** Kokoro reads Latin text; the sentence is at most MAX_TEXT characters anyway. */
const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]+$/u;

export type VoiceJob = { kind: "voice"; params: { model: "kokoro-82m"; text: string; voice: VoiceId; speed: number; seed: number } };
export type TextJob = { kind: "text"; params: { model: "qwen2.5-3b"; system: string; prompt: string; maxTokens: number } };

/** What the voice says: the sentence as written, with "×" read as "and" and links left out. */
export function spoken(sentence: string) {
  return sentence.replace(/https?:\/\/\S+/g, "").replace(/\s*×\s*/g, " and ").replace(/\s+/g, " ").trim();
}

export function voiceJob(sentence: string, voice: VoiceId, seed: number): VoiceJob | { error: string } {
  const text = spoken(sentence);
  if (!text) return { error: "Write the sentence first." };
  if (text.length > MAX_TEXT) return { error: `The sentence is over ${MAX_TEXT} characters.` };
  if (!LATIN.test(text)) return { error: "The voice reads Latin letters only." };
  return { kind: "voice", params: { model: "kokoro-82m", text, voice, speed: VOICE_SPEED, seed: seed >>> 0 } };
}

/** How long a shorter sentence may be, per template: what reads well as two big lines. */
export const SHORT_MAX: Record<BvTemplate, number> = { announcement: 70, stat: 70, update: 100, collab: 80 };
const SHAPE: Record<BvTemplate, string> = {
  announcement: "",
  stat: " Keep the main number.",
  update: ' Keep the form "Title: item, item".',
  collab: ' Keep the form "Name × Name" at the start.',
};

export function shorterJob(template: BvTemplate, sentence: string): TextJob | { error: string } {
  const s = sentence.trim();
  if (!s) return { error: "Write the sentence first." };
  if (s.length > MAX_TEXT) return { error: `The sentence is over ${MAX_TEXT} characters.` };
  const max = SHORT_MAX[template];
  const system = `You shorten one sentence for a short brand video. Keep every number, name, ticker and link exactly as written. Add nothing that is not in the sentence. Answer with the new sentence only, at most ${max} characters, no quotes.${SHAPE[template]}`;
  return { kind: "text", params: { model: "qwen2.5-3b", system, prompt: s, maxTokens: 64 } };
}

/**
 * The model's answer as an offer, or why it is refused. It must be one line, shorter than the sentence and within the
 * template's length, and carry exactly the sentence's figures: none added, none dropped.
 */
export function acceptShorter(template: BvTemplate, sentence: string, answer: string | null | undefined): { text: string } | { refused: string } {
  const line = (answer ?? "").trim().split(/\r?\n/).find((l) => l.trim())?.trim() ?? "";
  const text = line.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  const src = sentence.trim();
  if (!text) return { refused: "The GPU node gave no sentence back." };
  if (text.length > SHORT_MAX[template]) return { refused: `Its sentence was still over ${SHORT_MAX[template]} characters.` };
  if (text.length >= src.length) return { refused: "Its sentence was not shorter than yours." };
  if (!keepsSourceFigures(src, text) || !keepsSourceFigures(text, src)) return { refused: "Its sentence changed a figure, so it was not used." };
  return { text };
}

/**
 * The collab bonus (off-chain half, DRAFT: no contract, nothing is paid): a node owner who ran a Lumeo job gets
 * $LUMEO worth half the $IDLEX the network drew for that job, by token count. Only Lumeo's own jobs count. When the
 * total is over the day's cap, every amount is scaled down evenly. Amounts are whole tokens, rounded down.
 */
export type Draw = { jobId: string; owner: string; amount: bigint };
export function nodeBonus(draws: readonly Draw[], lumeoJobs: ReadonlySet<string>, cap: bigint): { owner: string; amount: bigint; jobs: number }[] {
  const per = new Map<string, { amount: bigint; jobs: number }>();
  for (const d of draws) {
    if (!lumeoJobs.has(d.jobId.toLowerCase()) || d.amount <= 0n) continue;
    const k = d.owner.toLowerCase(), o = per.get(k) ?? { amount: 0n, jobs: 0 };
    per.set(k, { amount: o.amount + d.amount / 2n, jobs: o.jobs + 1 });
  }
  const total = [...per.values()].reduce((s, o) => s + o.amount, 0n);
  const scale = (a: bigint) => (total > cap && total > 0n ? (a * cap) / total : a);
  return [...per].map(([owner, o]) => ({ owner, amount: scale(o.amount), jobs: o.jobs })).filter((r) => r.amount > 0n).sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0));
}
