import { z } from "zod";
import { figuresOf } from "./caption.ts";

/**
 * One visual in several languages (update 24): the languages Lumeo offers and the guard on AI translations. The rule
 * is the captions' rule, turned around: a translation must carry every figure of the original, character for
 * character, and no figure of its own. Only Latin-script languages: the kit fonts are loaded with their Latin glyphs,
 * so a script they cannot draw would fall back to another font on the visual.
 */

export const LANGS = [
  { id: "en", name: "English" },
  { id: "id", name: "Indonesian" },
  { id: "es", name: "Spanish" },
  { id: "pt", name: "Portuguese" },
  { id: "fr", name: "French" },
  { id: "de", name: "German" },
] as const;
export type LangId = (typeof LANGS)[number]["id"];
export const isLang = (v: unknown): v is LangId => LANGS.some((l) => l.id === v);
export const langName = (id: LangId) => LANGS.find((l) => l.id === id)!.name;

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

/** Why a translation cannot be used, or null when it can. */
export function translationProblem(source: Words, t: Words, maxChars: number): string | null {
  const h = t.headline.replace(/\s+/g, " ").trim(), s = t.support?.replace(/\s+/g, " ").trim() || null;
  if (!h) return "the headline is empty";
  if (h.length > maxChars) return `the headline is ${h.length}/${maxChars} characters`;
  if ((s?.length ?? 0) > 200) return "the supporting line is too long";
  if (!!source.support !== !!s) return source.support ? "the supporting line is missing" : "it adds a supporting line";
  if (EMOJI.test(h) || (s && EMOJI.test(s))) return "it adds an emoji";
  const src = figuresOf([source.headline, source.support].filter(Boolean).join(" "));
  if (!sameFigures(src, figuresOf([h, s].filter(Boolean).join(" ")))) return "a figure was changed, dropped or added";
  return null;
}

/** The AI's translations that can be used: one per language asked for, figures exact, within the limit. */
export function acceptTranslations(source: Words, asked: LangId[], answer: TranslateAnswer["translations"], maxChars: number): { lang: LangId; headline: string; support: string | null }[] {
  const out: { lang: LangId; headline: string; support: string | null }[] = [];
  for (const t of answer.slice(0, 12)) {
    const lang = t.lang.trim().toLowerCase();
    if (!isLang(lang) || !asked.includes(lang) || out.some((x) => x.lang === lang)) continue;
    const w = { headline: t.headline.replace(/\s+/g, " ").trim(), support: t.support?.replace(/\s+/g, " ").trim() || null };
    if (!translationProblem(source, w, maxChars)) out.push({ lang, ...w });
  }
  return out;
}
