/**
 * Writing systems on a visual (update 34, "languages, wider"). Pure helpers shared by the layout engine, the design
 * editor, the SVG export and the canvas renderer, so a Japanese, Thai or Arabic line is measured, wrapped, drawn and
 * exported the same way everywhere:
 *
 * - which script a text is in, read from its letters (no language tag needs to travel with the text);
 * - the Noto family that draws it, loaded only when that script is on a visual, after the kit face, so the kit
 *   still draws the Latin letters and the figures and nothing falls back to a random system font;
 * - where a line may break in scripts without spaces between words (Chinese, Japanese, Thai);
 * - whether a text runs right to left (Arabic).
 */

export type Script = "latin" | "vietnamese" | "japanese" | "chinese" | "korean" | "devanagari" | "thai" | "arabic";

const KANA = /[぀-ヿㇰ-ㇿｦ-ﾟ]/;
const HAN = /[㐀-䶿一-鿿豈-﫿]/;
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
const DEVANAGARI = /[ऀ-ॿ꣠-ꣿ]/;
const THAI = /[฀-๿]/;
const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
/** Letters only Vietnamese uses (horned o/u, d with stroke, and the Latin Extended Additional block it fills). */
const VIETNAMESE = /[ơưđƠƯĐẠ-ỹ]/;

/** The non-Latin scripts in a text, in a stable order. Han alone reads as Chinese; Han with kana as Japanese. */
export function scriptsOf(text: string): Script[] {
  const out: Script[] = [];
  if (KANA.test(text)) out.push("japanese");
  else if (HAN.test(text)) out.push("chinese");
  if (HANGUL.test(text)) out.push("korean");
  if (DEVANAGARI.test(text)) out.push("devanagari");
  if (THAI.test(text)) out.push("thai");
  if (ARABIC.test(text)) out.push("arabic");
  if (VIETNAMESE.test(text)) out.push("vietnamese");
  return out;
}

/** True when the text is written right to left (it carries Arabic letters; figures and Latin names inside stay as they are). */
export const isRtl = (text: string) => ARABIC.test(text);

/** Cursive and stacking scripts: letter spacing breaks their joins and marks, so it is not applied to them. */
export const noTracking = (text: string) => ARABIC.test(text) || DEVANAGARI.test(text) || THAI.test(text);
export const trackingFor = (text: string, ls: number) => (noTracking(text) ? 0 : ls);

/** The Noto family that draws each script, as Google Fonts serves it (variable weight, split by unicode-range). */
export const NOTO: Record<Exclude<Script, "latin">, string> = {
  vietnamese: "Noto Sans",
  japanese: "Noto Sans JP",
  chinese: "Noto Sans SC",
  korean: "Noto Sans KR",
  devanagari: "Noto Sans Devanagari",
  thai: "Noto Sans Thai",
  arabic: "Noto Sans Arabic",
};

/** The Noto families a text needs, after the kit face. Empty for Latin text, so nothing extra loads. */
export function notoFamilies(text: string): string[] {
  return [...new Set(scriptsOf(text).map((s) => NOTO[s as Exclude<Script, "latin">]))];
}

/** A CSS font-family list: the kit's own stack, then the Noto fallbacks the text needs. */
export function withScriptFallback(stack: string, text: string): string {
  const extra = notoFamilies(text).map((f) => `'${f}'`);
  return extra.length ? `${stack}, ${extra.join(", ")}` : stack;
}

/** Google Fonts CSS for some Noto families (all weights the kits use). */
export function notoCssUrl(families: string[]): string | null {
  if (!families.length) return null;
  return `https://fonts.googleapis.com/css2?${[...new Set(families)].sort().map((f) => `family=${f.replace(/ /g, "+")}:wght@400..800`).join("&")}&display=swap`;
}

// ---- measuring -------------------------------------------------------------------------------------------------

const MARK = /\p{M}/u;
const SPACING_MARK = /\p{Mc}/u;
const WIDE = /[ᄀ-ᅟ⺀-〿぀-ヿ㄀-ㇿ㐀-䶿一-鿿가-힯豈-﫿︰-﹏＀-｠￠-￦]/;

/**
 * Estimated advance (in em) of a letter outside basic Latin, or null to keep the engine's Latin estimate. Errs on the
 * wide side like the rest of the engine: CJK and Hangul take a full em, the Thai, Devanagari and Arabic letters a
 * little over their Noto average, and combining marks (vowel signs, tone marks, harakat) take nothing.
 */
export function scriptCharWidth(ch: string): number | null {
  const c = ch.codePointAt(0)!;
  if (c < 0x80) return null;
  if (WIDE.test(ch)) return 1;
  if (MARK.test(ch)) return SPACING_MARK.test(ch) ? 0.34 : 0;
  if (DEVANAGARI.test(ch)) return 0.7;
  if (THAI.test(ch)) return 0.64;
  if (ARABIC.test(ch)) return 0.56;
  if (/\p{Lu}/u.test(ch)) return 0.66;
  return null;
}

// ---- line breaking ---------------------------------------------------------------------------------------------

/** Scripts written without spaces between words: a line may break inside a run of them. */
const UNSPACED = /[฀-๿　-ヿㇰ-ㇿ㐀-䶿一-鿿豈-﫿＀-￯]/;
export const unspaced = (text: string) => UNSPACED.test(text);

/** Characters a line may not start with (closing marks, small kana, the long vowel mark) or end with (opening marks). */
const NO_START = new Set([..."、。，．・：；？！）」』】〕〉》｝］〙〗〟’”ー々〻ゝゞヽヾぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ%％,.!?:;)]}…‥"]);
const NO_END = new Set([..."（「『【〔〈《｛［〘〖〝‘“([{$＄"]);

type Unit = { t: string; space: boolean };

const segmenters = new Map<string, Intl.Segmenter | null>();
/** Letters with their combining marks: the smallest pieces a line may break between. */
export const graphemes = (run: string) => run.match(/.\p{M}*/gsu) ?? [run];
/** Dictionary words of a run (Thai, Japanese, Chinese), or its letters where this runtime has no word dictionary. */
function wordSegments(run: string, locale: string): string[] {
  if (!segmenters.has(locale)) segmenters.set(locale, typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(locale, { granularity: "word" }) : null);
  const seg = segmenters.get(locale);
  return seg ? [...seg.segment(run)].map((x) => x.segment) : graphemes(run);
}

/** Applies the line rules to pieces: a closing mark joins the piece before it, an opening mark the piece after it. */
export function keepRules(parts: string[]): string[] {
  const joined: string[] = [];
  for (const p of parts) {
    if (joined.length && (NO_START.has([...p][0]) || NO_END.has([...joined[joined.length - 1]].at(-1)!))) joined[joined.length - 1] += p;
    else joined.push(p);
  }
  return joined;
}

type Kind = "cjk" | "thai" | "other";
const kindOf = (ch: string): Kind => (THAI.test(ch) ? "thai" : UNSPACED.test(ch) ? "cjk" : "other");

/**
 * The pieces a line may break between. Words split on spaces as before; inside a word, a run of Chinese, Japanese or
 * Thai breaks between dictionary words (never before a closing mark, never after an opening one), and anything else
 * (a figure, a Latin name, "v2") stays whole. A dictionary word too wide for its line is broken between its letters
 * by the wrapper in layout.ts.
 */
export function breakUnits(text: string): Unit[] {
  const units: Unit[] = [];
  text.split(" ").forEach((word, wi) => {
    const parts: string[] = [];
    let run = "", kind: Kind | null = null;
    const flush = () => {
      if (!run) return;
      if (kind === "cjk") parts.push(...wordSegments(run, KANA.test(run) ? "ja" : "zh"));
      else if (kind === "thai") parts.push(...wordSegments(run, "th"));
      else parts.push(run);
      run = "";
    };
    for (const ch of word) {
      const k: Kind = MARK.test(ch) && kind ? kind : kindOf(ch);
      if (k !== kind) { flush(); kind = k; }
      run += ch;
    }
    flush();
    const joined = keepRules(parts);
    joined.forEach((t, i) => units.push({ t, space: wi > 0 && i === 0 }));
    if (!joined.length && wi > 0) units.push({ t: "", space: true });
  });
  return units;
}

/**
 * Joins wrapped lines back into one text: a space between words, nothing where either side of the break is Chinese,
 * Japanese or Thai (those lines broke between letters; a space that stood there is not kept).
 */
export function joinLines(lines: string[]): string {
  return lines.reduce((acc, ln) => {
    if (!acc) return ln;
    const a = [...acc].at(-1)!, b = [...ln][0] ?? "";
    return unspaced(a) || unspaced(b) ? acc + ln : `${acc} ${ln}`;
  }, "");
}

// ---- drawing ---------------------------------------------------------------------------------------------------

type BlockLike = { anchor: "start" | "middle"; dir?: "rtl"; box: { x: number; w: number }; letterSpacing: number; lines: { text: string; x: number; y: number }[] };

const LTR_WORD = String.raw`[+\-−$€£@#]?[\p{Script=Latin}\d](?:[^\s\p{Script=Arabic}]*[\p{Script=Latin}\d%])?`;
const LTR_RUN = new RegExp(`${LTR_WORD}(?: ${LTR_WORD})*`, "gu");
/**
 * A line as it is handed to the browser to draw. An Arabic line is wrapped in a right-to-left embedding (RLE … PDF), so
 * it reads in the right order whatever direction the viewer assumes, and each figure, date or Latin name in it is
 * isolated (LRI … PDI): without that "12 Dec" is drawn as "Dec 12" and "+18.2%" with its sign on the wrong side.
 */
export const drawnText = (text: string) => (isRtl(text) ? `\u202b${text.replace(LTR_RUN, "\u2066$&\u2069")}\u202c` : text);

/**
 * How an SVG <text> draws a block: its lines as drawnText writes them; a block
 * of a right-to-left composition is anchored at its box's right edge.
 */
export function svgText(b: BlockLike): { anchor: "start" | "middle" | "end"; letterSpacing: number; lines: { text: string; x: number; y: number }[] } {
  const flushRight = b.dir === "rtl" && b.anchor === "start";
  return {
    anchor: b.anchor === "middle" ? "middle" : flushRight ? "end" : "start",
    letterSpacing: trackingFor(b.lines.map((ln) => ln.text).join(" "), b.letterSpacing),
    lines: b.lines.map((ln) => ({ x: flushRight ? b.box.x + b.box.w : ln.x, y: ln.y, text: drawnText(ln.text) })),
  };
}

/** Every Noto family the text blocks of a layout need. */
export const notoFamiliesOf = (texts: string[]) => notoFamilies(texts.join(" "));
