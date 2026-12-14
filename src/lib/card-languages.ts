import { planCard, type CardSpec, type CardStyle, type CardType } from "./cards.ts";
import type { Format } from "./formats.ts";
import type { Kit } from "./kit.ts";
import type { Layout, Variant } from "./layout.ts";
import { hasWords, partsProblem, type LangId } from "./translate.ts";

/**
 * Languages for the cards that are mostly words: Countdown, Partnership, Recap and Milestone. Only words leave the card:
 * what kind of card it is, its title, the line under it, the tile labels and the footer. The project names before the
 * kind, the tile values (dates, times, figures) and the speakers are put back from the original by this code, and the
 * figures, dates, names and tickers inside a sentence are checked by partsProblem. The Self-reported badge is never
 * translated by the AI or typed: each language has its own words for it here, so it cannot go missing or say less.
 */

export const LANGUAGE_CARDS: readonly CardType[] = ["countdown", "partnership", "recap", "milestone"];

/** The Self-reported badge and its line. Short enough for the narrowest card; the part after the colon may drop off. */
export const BADGE: Record<LangId, { label: string; line: string }> = {
  en: { label: "Self-reported", line: "Not checked onchain: typed by its maker" },
  id: { label: "Dilaporkan sendiri", line: "Tidak dicek onchain: diketik pembuatnya" },
  es: { label: "Autodeclarado", line: "Sin verificar onchain: escrito por su autor" },
  pt: { label: "Autodeclarado", line: "Não verificado onchain: digitado pelo autor" },
  fr: { label: "Autodéclaré", line: "Non vérifié onchain : saisi par son auteur" },
  de: { label: "Selbst gemeldet", line: "Nicht onchain geprüft: vom Ersteller eingegeben" },
  tr: { label: "Kendi beyanı", line: "Zincirde doğrulanmadı: hazırlayan yazdı" },
  vi: { label: "Tự khai báo", line: "Chưa kiểm tra onchain: do người tạo nhập" },
  ja: { label: "自己申告", line: "オンチェーン未確認：作成者が入力" },
  ko: { label: "자체 보고", line: "온체인 미확인: 작성자가 직접 입력" },
  zh: { label: "自行申报", line: "未经链上核验：由制作者填写" },
  hi: { label: "स्व-घोषित", line: "ऑनचेन जाँच नहीं हुई: बनाने वाले ने लिखा" },
  th: { label: "รายงานเอง", line: "ยังไม่ได้ตรวจสอบบนเชน: ผู้สร้างกรอกเอง" },
  ar: { label: "بيانات ذاتية", line: "لم يتم التحقق منها على السلسلة: أدخلها صاحبها" },
};

/** The kicker is "names · kind": the names stay, the kind is a word. */
const kindAt = (s: CardSpec) => s.kicker.lastIndexOf(" · ") + 3;

/** The project names on a card, which no translation may touch. */
export const cardNames = (s: CardSpec): string[] => s.kicker.slice(0, kindAt(s) - 3).split(" × ").filter(Boolean);

type Slot = { name: string; text: string; put: (s: CardSpec, t: string) => CardSpec };
const slots = (s: CardSpec): Slot[] => ([
  { name: "Kind of card", text: s.kicker.slice(kindAt(s)), put: (x, t) => ({ ...x, kicker: s.kicker.slice(0, kindAt(s)) + t }) },
  { name: "Title", text: s.hero, put: (x, t) => ({ ...x, hero: t }) },
  { name: "Line", text: s.sub ?? "", put: (x, t) => ({ ...x, sub: t }) },
  ...(s.tiles ?? []).map((tile, i): Slot => ({ name: `Label ${i + 1}`, text: tile.label, put: (x, t) => ({ ...x, tiles: x.tiles!.map((y, j) => (j === i ? { ...y, label: t } : y)) }) })),
  { name: "Footer", text: s.footer ?? "", put: (x, t) => ({ ...x, footer: t }) },
] satisfies Slot[]).filter((p) => hasWords(p.text, cardNames(s)));

/** The texts of a card that can be translated, in order; a text that is only figures, dates, names or tickers is left out. */
export const cardParts = (s: CardSpec): { name: string; text: string }[] => slots(s).map(({ name, text }) => ({ name, text }));

/** Turkish has its own capital of i (İ); the planner sets kinds and labels in capitals. Words kept from the original keep theirs. */
const capitals = (t: string, from: string, lang: LangId) => (lang === "tr" ? t.replace(/\S+/g, (w) => (from.includes(w) ? w : w.toLocaleUpperCase("tr"))) : t);

/** The card in another language, or why these words cannot be used. */
export function cardIn(s: CardSpec, words: string[], lang: LangId): CardSpec | { error: string } {
  const parts = slots(s), t = words.map((w) => w.replace(/\s+/g, " ").trim());
  const error = partsProblem(parts.map((p) => p.text), t, cardNames(s), lang);
  if (error) return { error };
  const badge = { ...BADGE[lang], label: capitals(BADGE[lang].label, "", lang) };
  return parts.reduce<CardSpec>((x, p, i) => p.put(x, /^(Kind|Label)/.test(p.name) ? capitals(t[i], p.text, lang) : t[i]), { ...s, badge });
}

export type CardLang = { lang: LangId; spec: CardSpec | null; layout: Layout | null; note: string };

/** One card in several languages, each planned again: the layout on screen when it fits, else another that passes every check, else the reason. */
export function cardLanguages(kit: Kit, f: Format, source: CardSpec, variant: Variant, seed: number, style: Partial<CardStyle>, items: { lang: LangId; words: string[] }[]): CardLang[] {
  return items.map(({ lang, words }) => {
    const spec = cardIn(source, words, lang);
    if ("error" in spec) return { lang, spec: null, layout: null, note: `not used: ${spec.error}` };
    const ls = planCard(kit, f, spec, seed, style).filter((l) => l.pass);
    const same = ls.find((l) => l.variant === variant), layout = same ?? ls[0] ?? null;
    return { lang, spec, layout, note: same ? "same layout, all checks pass" : layout ? "another layout, all checks pass" : "left out: no layout passes its checks in this format, shorten the words" };
  });
}
