import { z } from "zod";
import { CAPTION_MAX, figuresMatch, figuresOf } from "../caption.ts";
import { MAX_TEXT } from "../parse.ts";
import { inScript, isLang, type LangId } from "../translate.ts";

/**
 * A week of brand content from one brief (the /design week planner): what the project ships this week and a few facts
 * become seven days, each with the words for its visual and a post text with its own shape. The AI writes the week when
 * it can; every day it writes passes the guards below or is replaced by a plain day built from the brief, so a week
 * always comes out. Numbers are the brief's, character for character, in every visual and every post.
 */

export const BRIEF_MAX = 800;
export const WEEK_LANGS_MAX = 3;

/** The seven angles of a week, in order. `template` is the post template whose layout and scene the day starts from. */
export const ANGLES = [
  { id: "news", name: "The news", template: "release", ask: "What ships this week, said plainly." },
  { id: "number", name: "One number", template: "speed", ask: "The fact with the strongest figure. The image carries that one figure only: the headline holds it and the supporting line has no other number." },
  { id: "how", name: "How it works", template: "docs", ask: "What a person does to use it, in a sentence or two." },
  { id: "team", name: "From the team", template: "quote", ask: "One fact from the brief in the team's own first-person voice." },
  { id: "detail", name: "A detail", template: "update", ask: "One smaller fact people might miss." },
  { id: "recap", name: "Recap", template: "recap", ask: "The week in one post: what shipped and the facts that matter most." },
  { id: "try", name: "Try it", template: "hiring", ask: "A direct invitation to try it, saying what they will find." },
] as const;

export type Post = { lang: LangId; text: string };
/** One day of the week as words: the visual's sentence ("headline: support"), the post in each language, and who wrote it. */
export type DayDraft = { angle: number; sentence: string; posts: Post[]; ai: boolean };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const bare = (s: string) => clean(s).replace(/[.!;,]+$/, "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The brief as its first line (what ships) and the facts after it; one paragraph is split into sentences. */
export function parseBrief(text: string): { what: string; facts: string[] } {
  let parts = text.slice(0, BRIEF_MAX).split(/\r?\n/).map(bare).filter(Boolean);
  if (parts.length === 1) parts = parts[0].split(/(?<=[.!?])\s+(?=[A-Z0-9$])/).map(bare).filter(Boolean);
  return { what: parts[0] ?? "", facts: parts.slice(1) };
}

/** A post cut to X's room at a sentence end, else at a word, so no figure is ever cut in half. */
export function fitPost(s: string, max = CAPTION_MAX): string {
  const t = clean(s);
  if (t.length <= max) return t;
  // A sentence ends at . ? or ! followed by a space, so the dot in 1.2 is never taken for one.
  const head = t.slice(0, max + 1), end = Math.max(...[...t.slice(0, max + 1).matchAll(/[.?!](?=\s)/g)].map((m) => m.index), -1);
  if (end > max * 0.5) return t.slice(0, end + 1);
  return `${head.slice(0, head.lastIndexOf(" ")).replace(/[,:;]$/, "")}.`;
}

/** The first visual sentence of these that the format's headline and the parser's total have room for. */
function fitting(cands: string[], maxChars: number): string {
  for (const c of cands.map(bare).filter(Boolean)) {
    const head = c.split(/:\s+/)[0];
    if (head.length <= maxChars && c.length <= MAX_TEXT) return c;
  }
  return bare(cands.at(-1) ?? "").slice(0, maxChars);
}

/**
 * A day written from the brief alone, with no AI: the person's own lines in a fixed shape per angle, English only.
 * Each angle opens its post differently, so the plain week has no repeated openers either.
 */
export function plainDay(brief: string, angle: number, maxChars: number): DayDraft {
  const { what, facts } = parseBrief(brief);
  const fact = (i: number) => facts[i] ?? facts[i % Math.max(1, facts.length)] ?? what;
  const numbered = facts.find((f) => figuresOf(f).length) ?? fact(0);
  const how = facts.find((f) => /\b(docs?|guide|how|steps?|start|set ?up|install|open|connect)\b/i.test(f)) ?? fact(1);
  const all = [what, ...facts].join(". ");
  const day = (cands: string[], post: string): DayDraft => ({ angle, sentence: fitting(cands, maxChars), posts: [{ lang: "en", text: fitPost(post) }], ai: false });
  switch (ANGLES[angle].id) {
    case "news": return day([what, what.split(/:\s+/)[0]], `${cap(what)}. ${facts[0] ? `${cap(facts[0])}.` : ""}`);
    case "number": return day([numbered, what], `One number from this week: ${numbered}.`);
    case "how": return day([`How it works: ${how}`, how, what], `How does it work? ${cap(how)}.`);
    case "team": return day([fact(2), what], `From the team: ${fact(2)}.`);
    case "detail": return day([`Update: ${fact(3)}`, fact(3), what], `A smaller thing in this release: ${fact(3)}.`);
    case "recap": return day([`This week: ${what}`, what], `Recap of the week. ${all}.`);
    default: return day([`Try it: ${what}`, what], `If you missed it: ${what}. Try it and tell us how it goes.`);
  }
}

// ---- the AI's week, and what is kept of it ----

export const WeekSchema = z.object({
  days: z.array(z.object({
    angle: z.number().describe("The angle number asked for, 0 to 6"),
    headline: z.string().describe("The headline on the day's image, within the character limit, no colon"),
    support: z.string().nullable().describe("An optional short supporting line on the image, at most 90 characters, or null"),
    posts: z.array(z.object({
      lang: z.string().describe("The language code asked for, e.g. 'en'"),
      text: z.string().describe("The post text for X in that language, at most 240 characters"),
    })),
  })),
});
export type WeekAnswer = z.infer<typeof WeekSchema>;

const EMOJI = /\p{Extended_Pictographic}/u;
const HASHTAG = /(^|\s)#[\p{L}\d_]/u;

/** The first two words of a post, to tell openers apart ("v2 is live" and "V2 is out" open the same way). */
export const opener = (s: string) => clean(s).toLowerCase().split(" ").slice(0, 2).map((w) => w.replace(/[^\p{L}\p{N}$]/gu, "")).join(" ");

/** Dashes between clauses become commas; a short slogan sentence at the end (no figure, no question) is dropped. */
export function tidyPost(s: string): string {
  let t = clean(s).replace(/\s+[—–]\s+|\s*—\s*|\s+-{1,2}\s+/g, ", ");
  for (;;) {
    const parts = t.split(/(?<=[.!])\s+/);
    const last = parts.at(-1)!;
    if (parts.length < 2 || last.split(" ").length > 4 || figuresOf(last).length || /\?$/.test(last)) return t;
    t = parts.slice(0, -1).join(" ");
  }
}

/**
 * One AI day, kept or not: the image words and every post must use only the brief's figures exactly, fit the format and
 * X, be in the language's own script, keep the voice (no emoji or hashtags unless asked), and the first post must not
 * open like a post the week already has. Null when anything fails, so the plain day stands in.
 */
export function acceptDay(brief: string, d: WeekAnswer["days"][number], o: { langs: LangId[]; maxChars: number; tags: boolean; openers: Set<string> }): DayDraft | null {
  const figures = figuresOf(brief);
  const headline = bare(d.headline).replace(/:$/, ""), support = d.support ? bare(d.support) : null;
  const sentence = support ? `${headline}: ${support}` : headline;
  if (!Number.isInteger(d.angle) || d.angle < 0 || d.angle >= ANGLES.length) return null;
  if (!headline || headline.includes(": ") || headline.length > o.maxChars || (support?.length ?? 0) > 90 || sentence.length > MAX_TEXT || !figuresMatch(sentence, figures)) return null;
  // One number means one: a second figure (version names aside) on that image reads as if the big number belonged to the other fact.
  if (ANGLES[d.angle].id === "number" && new Set(figuresOf(sentence.replace(/\bv\d+(\.\d+)*\b/gi, ""))).size > 1) return null;
  const posts: Post[] = [];
  for (const lang of o.langs) {
    const raw = d.posts.find((p) => p.lang === lang)?.text;
    // A post over X's room is cut at a sentence end (as plain posts are), not thrown away.
    const text = raw ? fitPost(tidyPost(raw)) : "";
    if (!text || !figuresMatch(text, figures) || !inScript(lang, text)) return null;
    if (!o.tags && (EMOJI.test(text) || HASHTAG.test(text))) return null;
    posts.push({ lang, text });
  }
  if (o.openers.has(opener(posts[0].text))) return null;
  return { angle: d.angle, sentence, posts, ai: true };
}

/** The days asked for, from the AI's answer where a day passes and from the brief where it does not. */
export function acceptWeek(brief: string, angles: number[], answer: WeekAnswer, o: { langs: LangId[]; maxChars: number; tags: boolean; keep?: string[] }): { days: DayDraft[]; dropped: number } {
  const openers = new Set((o.keep ?? []).map(opener));
  let dropped = 0;
  const days = angles.map((a) => {
    const got = answer.days.find((x) => x.angle === a);
    const ok = got ? acceptDay(brief, got, { ...o, openers }) : null;
    if (!ok) dropped++;
    const day = ok ?? plainDay(brief, a, o.maxChars);
    openers.add(opener(day.posts[0].text));
    return day;
  });
  return { days, dropped };
}

export const WEEK_SYSTEM = (tags: boolean) => [
  "You plan a week of posts for a crypto project's own X account, inside Lumeo. You get the brief: what the project ships this week and the facts that go with it.",
  "For each day asked for, write the words on that day's image (a headline and an optional supporting line) and the post text, in every language asked for. Each day has an angle; follow it.",
  "Rules:",
  "- Every number, version, date, amount, percentage and ticker must be copied character for character from the brief. Never round, shorten (no 91M), convert or add one.",
  "- Say only what the brief says. No prices, partners, dates or promises it does not make.",
  "- Give every post its own shape. Never open two posts with the same two words, and do not start every post with the project name. Mix lengths: some posts are one sentence, some are three.",
  "- End on the last fact or a real question. No slogan or tagline at the end.",
  "- English is plain American English, the way a builder talks to the people who use the product. Other languages read as written by a native speaker, not translated word for word.",
  "- No dashes between clauses (no — or –). Use a period, a comma or a colon.",
  tags ? "- At most one emoji and one hashtag per post. No exclamation marks, no links (the person adds the link in a reply)." : "- No emoji, no hashtags, no exclamation marks, no links (the person adds the link in a reply).",
  "- The headline fits the character limit given and has no colon. The supporting line is at most 90 characters. Each post is at most 240 characters.",
].join("\n");

export function weekPrompt(brief: string, angles: number[], o: { langs: LangId[]; maxChars: number; brand: string | null; keep: string[] }): string {
  return [
    `Brief: ${JSON.stringify(clean(brief).slice(0, BRIEF_MAX))}`,
    o.brand ? `Project name: ${o.brand}` : null,
    `Languages, a post in each: ${o.langs.join(", ")}. The words on the image are in ${o.langs[0]}.`,
    `Headline limit: ${o.maxChars} characters.`,
    `Days to write, by angle number:\n${angles.map((a) => `${a}: ${ANGLES[a].name}. ${ANGLES[a].ask}`).join("\n")}`,
    o.keep.length ? `Posts the week already has (open yours differently): ${JSON.stringify(o.keep)}` : null,
  ].filter(Boolean).join("\n");
}

/** A week request body checked: the brief, the angles (one for a redo, all seven for a week), languages, limits. */
export function weekRequest(body: { brief?: unknown; angles?: unknown; langs?: unknown; maxChars?: unknown; tags?: unknown; keep?: unknown }) {
  const brief = typeof body.brief === "string" ? clean(body.brief) : "";
  const angles = Array.isArray(body.angles) ? [...new Set(body.angles.filter((a): a is number => Number.isInteger(a) && a >= 0 && a < ANGLES.length))] : [];
  const langs = (Array.isArray(body.langs) ? [...new Set(body.langs.filter(isLang))] : []) as LangId[];
  const maxChars = typeof body.maxChars === "number" && body.maxChars >= 20 && body.maxChars <= 80 ? Math.floor(body.maxChars) : 48;
  const keep = Array.isArray(body.keep) ? body.keep.filter((k): k is string => typeof k === "string").slice(0, 7).map((k) => k.slice(0, CAPTION_MAX)) : [];
  if (brief.length < 8 || brief.length > BRIEF_MAX) return { error: `Write the brief in 8 to ${BRIEF_MAX} characters.` } as const;
  if (!angles.length) return { error: "Ask for at least one day." } as const;
  if (!langs.length || langs.length > WEEK_LANGS_MAX) return { error: `Pick one to ${WEEK_LANGS_MAX} languages.` } as const;
  return { brief, angles, langs, maxChars, tags: body.tags === true, keep } as const;
}

/** week.csv's columns per extra language (post_id, post_es); the first language is `post`. */
export const postColumn = (lang: LangId, first: boolean) => (first ? "post" : `post_${lang}`);

/** The days split into parts one AI call can write in time: four days in one language, fewer as languages add up. */
export function weekChunks(angles: number[], langs: number): number[][] {
  const size = [4, 3, 2][Math.min(3, Math.max(1, langs)) - 1];
  return Array.from({ length: Math.ceil(angles.length / size) }, (_, i) => angles.slice(i * size, i * size + size));
}
