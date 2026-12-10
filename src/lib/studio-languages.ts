import type { Format } from "./formats.ts";
import type { Kit } from "./kit.ts";
import { planLayouts, VARIANT_LABEL, type Layout, type Variant } from "./layout.ts";
import type { Parsed } from "./parse.ts";
import { rank } from "./ranker.ts";
import { translationProblem, type LangId, type Words } from "./translate.ts";

/**
 * Languages in Studio (update 34): the post picked in Studio, planned again with each language's words. Same guard as
 * Design (figures exact, within the format's limit, in the language's own script) and the engine's own checks: the
 * words are fitted from the layout's start size down to the readable minimum and no lower, and only a layout that
 * passes every check is kept. The chain's proof line and QR go on every language exactly as on the original.
 */

export type StudioLang = { lang: LangId; layout: Layout | null; same: boolean; note: string };

export function studioLanguages(kit: Kit, format: Format, source: Parsed, variant: Variant, seed: number, opts: { proof?: string | null; qr?: string | null }, items: { lang: LangId; words: Words }[]): StudioLang[] {
  return items.map(({ lang, words }) => {
    const problem = translationProblem(source, words, format.maxChars, lang);
    if (problem) return { lang, layout: null, same: false, note: `not used: ${problem}` };
    const p: Parsed = { headline: words.headline.replace(/\s+/g, " ").trim(), support: words.support?.replace(/\s+/g, " ").trim() || null, figures: source.figures };
    const ls = rank(planLayouts(kit, format, p, seed, opts));
    const same = ls.find((l) => l.variant === variant && l.pass) ?? null;
    const pick = same ?? ls.find((l) => l.pass) ?? null;
    if (!pick) return { lang, layout: null, same: false, note: "no layout passes its checks in this format: shorten the words" };
    return { lang, layout: pick, same: !!same, note: same ? "same layout, all checks pass" : `the ${VARIANT_LABEL[variant]} layout did not fit: ${VARIANT_LABEL[pick.variant]} instead, all checks pass` };
  });
}
