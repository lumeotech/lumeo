import { z } from "zod";
import { figuresOf } from "./caption.ts";
import { scriptsOf, type Script } from "./scripts.ts";

/**
 * One visual in several languages (update 24, widened in update 34): the languages Lumeo offers and the guard on AI
 * translations. The rule is the captions' rule, turned around: a translation must carry every figure of the original,
 * character for character, and no figure of its own. Update 34 adds languages in other scripts: each is drawn by the
 * kit face for its Latin letters and figures and by a Noto family for its own script (see scripts.ts), so no letter
 * falls back to a random system font.
 */

export const LANGS = [
  { id: "en", name: "English", script: "latin" },
  { id: "id", name: "Indonesian", script: "latin" },
  { id: "es", name: "Spanish", script: "latin" },
  { id: "pt", name: "Portuguese", script: "latin" },
  { id: "fr", name: "French", script: "latin" },
  { id: "de", name: "German", script: "latin" },
  { id: "tr", name: "Turkish", script: "latin" },
  { id: "vi", name: "Vietnamese", script: "latin" },
  { id: "ja", name: "Japanese", script: "japanese" },
  { id: "ko", name: "Korean", script: "korean" },
  { id: "zh", name: "Chinese (Simplified)", script: "chinese" },
  { id: "hi", name: "Hindi", script: "devanagari" },
  { id: "th", name: "Thai", script: "thai" },
  { id: "ar", name: "Arabic", script: "arabic", rtl: true },
] as const satisfies readonly { id: string; name: string; script: Script; rtl?: boolean }[];
export type LangId = (typeof LANGS)[number]["id"];
export const isLang = (v: unknown): v is LangId => LANGS.some((l) => l.id === v);
export const langName = (id: LangId) => LANGS.find((l) => l.id === id)!.name;
export const langScript = (id: LangId): Script => LANGS.find((l) => l.id === id)!.script;
export const langRtl = (id: LangId) => id === "ar";
/** At most this many languages per translation (one AI call, one set of frames). */
export const MAX_LANGS = 8;

export type Words = { headline: string; support: string | null };

export const TranslateSchema = z.object({
  translations: z.array(z.object({
    lang: z.string().describe("The language code asked for, e.g. 'id'"),
    headline: z.string().describe("The headline in that language, within the character limit, every figure copied exactly"),
    support: z.string().nullable().describe("The supporting line in that language, or null when the original has none"),
  })),
});
export type TranslateAnswer = z.infer<typeof TranslateSchema>;

const sameFigures = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join("\u0000") === [...b].sort().join("\u0000");
const EMOJI = /\p{Extended_Pictographic}/u;
/** Digits of other scripts (Eastern Arabic, Devanagari, full width), which the figure check does not see. */
const OTHER_DIGITS = /(?![0-9])\p{Nd}/u;

/** True when the words are written in the language's own script (a Japanese headline in kana or kanji, and so on). */
export function inScript(lang: LangId, text: string): boolean {
  const want = langScript(lang), got = scriptsOf(text);
  if (want === "latin") return !got.some((s) => s !== "vietnamese");
  if (want === "japanese") return got.includes("japanese") || got.includes("chinese");
  return got.includes(want);
}

/** Why a translation cannot be used, or null when it can. With `lang`, it must also be written in that language's script. */
export function translationProblem(source: Words, t: Words, maxChars: number, lang?: LangId): string | null {
  const h = t.headline.replace(/\s+/g, " ").trim(), s = t.support?.replace(/\s+/g, " ").trim() || null;
  if (!h) return "the headline is empty";
  if (h.length > maxChars) return `the headline is ${h.length}/${maxChars} characters`;
  if ((s?.length ?? 0) > 200) return "the supporting line is too long";
  if (!!source.support !== !!s) return source.support ? "the supporting line is missing" : "it adds a supporting line";
  if (EMOJI.test(h) || (s && EMOJI.test(s))) return "it adds an emoji";
  if (OTHER_DIGITS.test(`${h}${s ?? ""}`)) return "a figure is not in Western digits";
  if (lang && !inScript(lang, [h, s].filter(Boolean).join(" "))) return `it is not written in ${langName(lang)}`;
  const src = figuresOf([source.headline, source.support].filter(Boolean).join(" "));
  if (!sameFigures(src, figuresOf([h, s].filter(Boolean).join(" ")))) return "a figure was changed, dropped or added";
  return null;
}

/** The AI's translations that can be used: one per language asked for, figures exact, within the limit, in its script. */
export function acceptTranslations(source: Words, asked: LangId[], answer: TranslateAnswer["translations"], maxChars: number): { lang: LangId; headline: string; support: string | null }[] {
  const out: { lang: LangId; headline: string; support: string | null }[] = [];
  for (const t of answer.slice(0, 16)) {
    const lang = t.lang.trim().toLowerCase();
    if (!isLang(lang) || !asked.includes(lang) || out.some((x) => x.lang === lang)) continue;
    const w = { headline: t.headline.replace(/\s+/g, " ").trim(), support: t.support?.replace(/\s+/g, " ").trim() || null };
    if (!translationProblem(source, w, maxChars, lang)) out.push({ lang, ...w });
  }
  return out;
}

// ---- the words of a card ---------------------------------------------------------------------------------------

/** One translated card: its texts in the order they were given. */
export const PartsSchema = z.object({
  translations: z.array(z.object({
    lang: z.string().describe("The language code asked for, e.g. 'id'"),
    parts: z.array(z.string()).describe("Every text in that language, as many as were given and in the same order"),
  })),
});
export type PartsAnswer = z.infer<typeof PartsSchema>;

/** At most this many texts on a card, and this many characters in one. */
export const MAX_PARTS = 10, MAX_PART = 120;

const MONTH = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const WEEKDAY = "(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,? )?", DAY = String.raw`\d{1,2}(?:st|nd|rd|th)?`;
/**
 * What a translation copies letter for letter: dates and times, links and handles, and tickers or names written in
 * capitals (ETH, stETH, DeFi, Q4, v2). A month on its own is a word. Capitals are never read as shouted words, so a
 * text typed all in capitals stays as it is.
 */
const HELD = new RegExp([
  String.raw`${WEEKDAY}${DAY} ${MONTH}\b(?:,? \d{4}\b)?`,
  String.raw`${WEEKDAY}${MONTH} (?:${DAY}\b(?:,? \d{4}\b)?|\d{4}\b)`,
  String.raw`\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{1,2}/\d{1,2}`,
  String.raw`\d{1,2}(?::\d{2}){1,2}(?: ?[AaPp][Mm]\b)?|\d{1,2} ?[AaPp][Mm]\b`,
  String.raw`@\w+|(?:https?://)?(?:[\w-]+\.)+[a-z]{2,}(?:/\S*)?`,
  String.raw`\$?\b[A-Za-z0-9]*[A-Z][A-Za-z0-9]*[A-Z][A-Za-z0-9]*\b|\b[A-Za-z]+\d[A-Za-z0-9]*\b`,
].join("|"), "g");

/** True when `word` is in the text as a word of its own: "ETH" is not in "ETHER", and "Orbit" is not in "Orbits". */
const standsIn = (text: string, word: string) => new RegExp(`(?<![A-Za-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9])`).test(text);

/** The pieces of a text that must come back unchanged: the names given, and what HELD finds. */
export const heldIn = (text: string, names: string[]): string[] => [...new Set([...names.filter((n) => n && standsIn(text, n)), ...(text.match(HELD) ?? [])])];

/** True when words are left to translate once the names, dates, tickers and figures are taken out. */
export const hasWords = (text: string, names: string[]) =>
  /\p{L}/u.test([...heldIn(text, names), ...figuresOf(text)].sort((a, b) => b.length - a.length).reduce((t, h) => t.replaceAll(h, " "), text));

/** Why a card's translated texts cannot be used, or null when they can: the guard above on each text, and nothing held back may change. */
export function partsProblem(source: string[], t: string[], names: string[], lang: LangId): string | null {
  if (t.length !== source.length) return "a text is missing or was added";
  for (const [i, text] of source.entries()) {
    if (!t[i].trim()) return `“${text}” has no translation`;
    const p = translationProblem({ headline: text, support: null }, { headline: t[i], support: null }, MAX_PART);
    if (p) return `in “${text}”, ${p.replace("the headline", "the text")}`;
    const lost = heldIn(text, names).find((h) => !standsIn(t[i], h));
    if (lost) return `“${lost}” must stay exactly as written`;
  }
  return inScript(lang, t.join(" ")) ? null : `it is not written in ${langName(lang)}`;
}

/** The AI's translations of a card that can be used, one per language asked for. */
export function acceptParts(source: string[], names: string[], asked: LangId[], answer: PartsAnswer["translations"]): { lang: LangId; parts: string[] }[] {
  const out: { lang: LangId; parts: string[] }[] = [];
  for (const t of answer.slice(0, 16)) {
    const lang = t.lang.trim().toLowerCase();
    if (!isLang(lang) || !asked.includes(lang) || out.some((x) => x.lang === lang)) continue;
    const parts = t.parts.map((p) => p.replace(/\s+/g, " ").trim());
    if (!partsProblem(source, parts, names, lang)) out.push({ lang, parts });
  }
  return out;
}
