import { breakUnits } from "../scripts.ts";
import { isLang, type LangId } from "../translate.ts";
import { spoken } from "../video-assist.ts";
import { frameWordsOf, languageSet } from "./languages.ts";
import type { Doc, FrameNode, Node } from "./model.ts";
import type { TimedScene, VideoPlan } from "./timeline.ts";

/**
 * Captions of a /design video: which words each scene says and when each one is said. Stored in the video plan
 * (`doc.video.captions`) as styles and words only: the font is the kit's display face and the colors are kit roles,
 * picked when they are drawn (caption-look.ts).
 *
 * The words are the scene's own text until someone types a line for it. With a voice-over they are the words it was
 * asked to say. GPU nodes send back audio without word timings, so the words are spread over it by syllables.
 */

export const CAPTION_STYLES = ["pop", "line", "karaoke"] as const;
export type CaptionStyle = (typeof CAPTION_STYLES)[number];
export const CAPTION_STYLE_LABEL: Record<CaptionStyle, string> = { pop: "Pop", line: "Line", karaoke: "Karaoke" };
export const CAPTION_PLACES = ["bottom", "middle", "top"] as const;
export type CaptionPlace = (typeof CAPTION_PLACES)[number];
export const CAPTION_PLACE_LABEL: Record<CaptionPlace, string> = { bottom: "Bottom", middle: "Middle", top: "Top" };

/** A scene's line. No text: it follows the scene. `nudge[k]`: seconds word k, and every word after it, is moved by. */
export type CaptionLine = { text?: string; nudge?: number[] };
export type Captions = {
  v: 1;
  style: CaptionStyle;
  place: CaptionPlace;
  /** A kit-ground panel behind the words (what Auto-fix adds over a material or a picture). */
  panel: boolean;
  /** The language copies (Languages panel) the words are read from; null for the scenes as they are. */
  lang: LangId | null;
  /** By frame: the scene's frame, or its language copy. A sized copy uses its source's line. */
  lines: Record<string, CaptionLine>;
  /** Frames whose captions sit somewhere else, because the plan's place is taken there. */
  places: Record<string, CaptionPlace>;
};

export const newCaptions = (): Captions => ({ v: 1, style: "pop", place: "bottom", panel: false, lang: null, lines: {}, places: {} });

// ---- words -----------------------------------------------------------------------------------------------------

/** A word and whether it follows the one before without a space (Chinese, Japanese, Thai). */
export type Token = { text: string; glue: boolean };
/** A word with its time, in seconds into its scene. */
export type Word = Token & { start: number; end: number };

/** The words of a line. A sign on its own ("+", "×") stays with the word before it. */
export function wordsOf(text: string): Token[] {
  const out: Token[] = [];
  for (const u of breakUnits(text.replace(/\s+/g, " ").trim())) {
    if (!u.t) continue;
    const last = out[out.length - 1];
    if (last && !/[\p{L}\p{N}]/u.test(u.t)) last.text += `${u.space ? " " : ""}${u.t}`;
    else out.push({ text: u.t, glue: !!last && !u.space });
  }
  return out;
}

/**
 * About how many syllables a word takes to say: an estimate, good enough to pace words, not a dictionary. Latin words go by their vowel groups, letters in capitals are read one
 * by one ("GPU"), a figure takes a beat or so a digit, and other scripts go by their letters.
 */
export function syllables(word: string): number {
  const wide = word.match(/[぀-ヿㇰ-ㇿ㐀-䶿一-鿿가-힯]/g)?.length ?? 0;
  const digits = word.match(/\d/g)?.length ?? 0;
  const signs = word.match(/[$€£%+&@]/g)?.length ?? 0;
  const plain = word.normalize("NFD").replace(/\p{M}/gu, "");
  const other = plain.match(/[\p{Script=Thai}\p{Script=Devanagari}\p{Script=Arabic}]/gu)?.length ?? 0;
  let latin = 0;
  for (const part of plain.match(/\p{Script=Latin}+/gu) ?? []) {
    if (part.length < 2 || (part === part.toUpperCase() && (part.length < 4 || !/[AEIOUY]/.test(part)))) { latin += part.length; continue; }
    const p = part.toLowerCase(), groups = p.match(/[aeiouy]+/g)?.length ?? 0;
    latin += Math.max(1, groups - (groups > 1 && /[^aeiouyl]e$/.test(p) ? 1 : 0));
  }
  return Math.max(1, wide + digits * 1.3 + signs + other / 2 + latin);
}

export const endsSentence = (w: string) => /[.!?。！？…]["'”’)\]」』]*$/.test(w);
export const endsClause = (w: string) => endsSentence(w) || /[,;:،、，：；]$/.test(w);
/** The breath after a word, in syllables. */
const pauseAfter = (w: string) => (endsSentence(w) ? 1.8 : endsClause(w) ? 0.8 : 0);

/** Seconds a syllable takes, for a pace that can be read along (about three words a second). */
const BEAT = 0.21;
const beats = (ws: Token[]) => ws.reduce((s, w, i) => s + syllables(w.text) + (i < ws.length - 1 ? pauseAfter(w.text) : 0), 0);

/** The words spread over `[from, to]` by syllables, with a breath after a comma and a longer one after a sentence. */
export function spread(ws: Token[], from: number, to: number): Word[] {
  const unit = (to - from) / Math.max(1, beats(ws));
  let t = from;
  return ws.map((w) => {
    const start = t, end = t + syllables(w.text) * unit;
    t = end + pauseAfter(w.text) * unit;
    return { ...w, start, end };
  });
}

// ---- the voice-over --------------------------------------------------------------------------------------------

/** When the voice-over starts, seconds into the video. */
export const VOICE_AT = 0.3;

/** The stretches of speech in some audio, `[from, to]` in seconds, parted by its pauses (near silence for 0.13 s or more). */
export type Speech = [number, number][];
const HUSH = 0.13;

export function speechParts(samples: Float32Array, rate: number): Speech {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  if (!peak) return [[0, samples.length / rate]];
  const parts: Speech = [], floor = peak * 0.04, hush = HUSH * rate;
  let from = -1, last = -1;
  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i]) <= floor) continue;
    if (from < 0) from = i;
    else if (i - last > hush) { parts.push([from / rate, (last + 1) / rate]); from = i; }
    last = i;
  }
  return [...parts, [from / rate, (last + 1) / rate]];
}

/**
 * The voice-over's words over the whole video. A voice breathes at commas and full stops, so the audio's longest pauses
 * are matched to them, in order, and each part's words are spread over its own stretch. When they do not match (a pause
 * too few, or a part that would be said far faster than the rest), full stops alone are tried, then one even spread.
 */
export function voiceWords(text: string, speech: Speech | null): Word[] {
  const ws = wordsOf(spoken(text));
  if (!speech?.length) return spread(ws, VOICE_AT, VOICE_AT + beats(ws) * BEAT * 0.9);
  const a = speech[0][0], b = speech[speech.length - 1][1];
  const gaps = speech.slice(1).map((s, i): [number, number] => [speech[i][1], s[0]]).sort((x, y) => y[1] - y[0] - (x[1] - x[0]));
  for (const ends of [endsClause, endsSentence]) {
    const groups: Token[][] = [[]];
    ws.forEach((w, i) => { groups[groups.length - 1].push(w); if (i < ws.length - 1 && ends(w.text)) groups.push([]); });
    const cuts = gaps.slice(0, groups.length - 1).sort((x, y) => x[0] - y[0]);
    if (groups.length < 2 || cuts.length < groups.length - 1) continue;
    const at = groups.map((g, i): [number, number] => [i ? cuts[i - 1][1] : a, i < cuts.length ? cuts[i][0] : b]);
    const pace = at.map(([x, y], i) => (y - x) / beats(groups[i]));
    if (Math.max(...pace) > Math.min(...pace) * 3) continue;
    return groups.flatMap((g, i) => spread(g, VOICE_AT + at[i][0], VOICE_AT + at[i][1]));
  }
  return spread(ws, VOICE_AT + a, VOICE_AT + b);
}

// ---- a scene's line --------------------------------------------------------------------------------------------

const LEAD = 0.35, TAIL = 0.4, SHORTEST = 0.08;
export const captionsOf = (p: VideoPlan | undefined): Captions | null => p?.captions ?? null;

/** The frame whose words a scene's captions use: a sized copy's source, and its copy in the picked language. */
export function lineKey(d: Doc, c: Captions, frame: string): { key: string; translated: boolean } {
  const of = (d.nodes[frame] as FrameNode | undefined)?.size?.of, src = of && d.nodes[of] ? of : frame;
  const copy = c.lang ? languageSet(d, src).find((x) => x.lang === c.lang)?.id : null;
  return copy ? { key: copy, translated: copy !== src } : { key: src, translated: false };
}

/** The words written in a frame, as one line: the headline, then the supporting line. */
export function sceneText(d: Doc, frame: string): string {
  const w = frameWordsOf(d, frame);
  return w ? [w.headline, w.support].filter(Boolean).join(/[.!?:,。！？]$/.test(w.headline) ? " " : ". ") : "";
}

/** The languages the scenes have copies in (made in the Languages panel). */
export const captionLangs = (d: Doc, scenes: { frame: string }[]): LangId[] =>
  [...new Set(scenes.flatMap((s) => languageSet(d, (d.nodes[s.frame] as FrameNode).size?.of ?? s.frame).flatMap((x) => (x.lang ? [x.lang] : []))))];

/** How long a scene needs to be for its captions to read at an easy pace (0 without captions; a voice sets its own). */
export function captionSeconds(d: Doc, plan: VideoPlan | undefined, frame: string): number {
  const c = captionsOf(plan);
  if (!c || plan?.voice) return 0;
  const { key } = lineKey(d, c, frame), ws = wordsOf(c.lines[key]?.text ?? sceneText(d, key));
  return ws.length ? LEAD + beats(ws) * BEAT + TAIL : 0;
}

/** Moves the words by their nudges, keeping them in order, at least SHORTEST seconds apart and inside the scene. */
function nudged(ws: Word[], nudge: number[] | undefined, seconds: number): Word[] {
  let by = 0, floor = 0;
  const out = ws.map((w, k) => {
    by += nudge?.[k] ?? 0;
    const start = Math.min(Math.max(w.start + by, floor), seconds - SHORTEST * (ws.length - k));
    floor = start + SHORTEST;
    return { ...w, start, end: Math.min(seconds, Math.max(start + SHORTEST, w.end + by)) };
  });
  return out.map((w, k) => (out[k + 1] ? { ...w, end: Math.min(w.end, out[k + 1].start) } : w));
}

export type SceneCaption = { key: string; text: string; words: Word[]; own: boolean };

/**
 * Every scene's caption: its text and its timed words. With a voice-over, a scene shows the words said while it plays;
 * a typed line or a translation takes the time of the words it stands for.
 */
export function captionTrack(d: Doc, plan: VideoPlan | undefined, scenes: TimedScene[], speech: Speech | null = null): SceneCaption[] {
  const c = captionsOf(plan);
  if (!c) return [];
  const said = plan?.voice ? voiceWords(plan.voice.text, speech) : null;
  return scenes.map((s, i) => {
    const { key, translated } = lineKey(d, c, s.frame), line = c.lines[key];
    const heard = (said ?? []).filter((w) => (i === 0 || w.start >= s.start) && w.start < s.start + s.seconds - SHORTEST).map((w) => ({ ...w, start: w.start - s.start, end: Math.min(w.end - s.start, s.seconds) }));
    const follows = !!said && !translated && line?.text === undefined;
    const text = follows ? heard.reduce((t, w) => t + (t && !w.glue ? " " : "") + w.text, "") : line?.text ?? sceneText(d, key);
    const ws = follows ? heard : wordsOf(text);
    let words: Word[];
    if (follows) words = heard;
    else if (heard.length === ws.length) words = ws.map((w, k) => ({ ...w, start: heard[k].start, end: heard[k].end }));
    else if (heard.length) words = spread(ws, heard[0].start, heard[heard.length - 1].end);
    else words = spread(ws, LEAD, LEAD + Math.min(beats(ws) * BEAT, s.seconds - LEAD - TAIL));
    return { key, text, words: nudged(words, line?.nudge, s.seconds), own: line?.text !== undefined };
  });
}

// ---- edits -----------------------------------------------------------------------------------------------------

/** Word `k` of a line dragged by `dt` seconds: it and the words after it move together. Returns the new nudges. */
export function nudgeWord(words: Word[], nudge: number[] | undefined, k: number, dt: number, seconds: number): number[] {
  const lo = (k ? words[k - 1].start + SHORTEST : 0) - words[k].start, hi = seconds - SHORTEST * 2 - words[words.length - 1].start;
  const by = Math.max(lo, Math.min(Math.max(hi, 0), dt));
  return words.map((_, i) => Math.round(((nudge?.[i] ?? 0) + (i === k ? by : 0)) * 1000) / 1000);
}

/** A line with new words: the words that stay at its start and its end keep their nudges. */
export function retext(line: CaptionLine | undefined, was: string, text: string): CaptionLine {
  if (!line?.nudge?.some(Boolean)) return { text };
  const a = wordsOf(was), b = wordsOf(text);
  let head = 0, tail = 0;
  while (head < a.length && head < b.length && a[head].text === b[head].text) head++;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail].text === b[b.length - 1 - tail].text) tail++;
  // A word changed in place (same count) keeps its nudge too.
  return { text, nudge: b.map((_, i) => (a.length === b.length || i < head ? line.nudge![i] : i >= b.length - tail ? line.nudge![i - b.length + a.length] : 0) ?? 0) };
}

// ---- files -----------------------------------------------------------------------------------------------------

/**
 * Stored captions, checked field by field. Version 1; a design from before captions has none and opens without them,
 * an unknown version is left out, and an older Lumeo leaves the field out when it opens a newer file.
 */
export function cleanCaptions(v: unknown, nodes: Record<string, Node>): Captions | null {
  const c = v as Record<string, unknown>;
  if (!c || typeof c !== "object" || c.v !== 1) return null;
  const pick = <T extends string>(list: readonly T[], x: unknown): T => (list.includes(x as T) ? (x as T) : list[0]);
  const entries = (x: unknown) => (x && typeof x === "object" ? Object.entries(x as Record<string, unknown>).filter(([id]) => nodes[id]?.type === "frame").slice(0, 500) : []);
  const lines: Record<string, CaptionLine> = {};
  for (const [id, x] of entries(c.lines)) {
    const l = x as CaptionLine | null;
    if (!l || typeof l !== "object") continue;
    const nudge = Array.isArray(l.nudge) ? l.nudge.slice(0, 200).map((n) => (typeof n === "number" && Number.isFinite(n) ? Math.max(-30, Math.min(30, n)) : 0)) : null;
    const line = { ...(typeof l.text === "string" ? { text: l.text.slice(0, MAX_CAPTION) } : {}), ...(nudge ? { nudge } : {}) };
    if (Object.keys(line).length) lines[id] = line;
  }
  return {
    v: 1, style: pick(CAPTION_STYLES, c.style), place: pick(CAPTION_PLACES, c.place), panel: c.panel === true, lang: isLang(c.lang) ? c.lang : null, lines,
    places: Object.fromEntries(entries(c.places).filter((e): e is [string, CaptionPlace] => CAPTION_PLACES.includes(e[1] as CaptionPlace))),
  };
}
export const MAX_CAPTION = 400;
