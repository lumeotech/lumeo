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
