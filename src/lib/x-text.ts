/**
 * X post text: the weighted character count X uses (twitter-text v3 config) and the house-rule warnings for the
 * scheduler (src/app/x). Pure, so the composer and the server share it.
 *
 * Count rule: every URL counts as 23. Code points in X's light ranges (Latin, Latin-1, general punctuation and the
 * like) count 1; everything else, CJK included, counts 2; an emoji counts 2 however many code points it has.
 */
export const X_LIMIT = 280;
export const URL_WEIGHT = 23;

/** twitter-text v3 "weight 100" ranges; everything outside counts double. */
const LIGHT: [number, number][] = [[0, 4351], [8192, 8205], [8208, 8223], [8242, 8247]];

// shortcut: bare domains are matched against a list of common TLDs, not the full IANA list; add a TLD if one is missed.
const TLDS = "com|net|org|io|co|ai|app|dev|xyz|gg|me|so|fi|finance|tech|technology|network|money|trade|fun|info|site|online|live|us|uk|id|ly|sh|to|tv|cc|link";
const URL_RE = new RegExp(String.raw`\bhttps?:\/\/[^\s]+|\b(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:${TLDS})\b(?:\/[^\s]*)?`, "gi");
const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const HASHTAG_RE = /(?:^|[^\p{L}\p{N}_&])#[\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*/u;
const CA_RE = /\b0x[0-9a-fA-F]{40}\b/;

const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("en", { granularity: "grapheme" }) : null;

/** URLs as X finds them, trailing sentence punctuation dropped. */
export function findUrls(text: string): string[] {
  return [...text.matchAll(URL_RE)].map((m) => m[0].replace(/[.,!?:;)\]'"]+$/, ""));
}

function weightOf(chunk: string) {
  let n = 0;
  const graphemes = segmenter ? [...segmenter.segment(chunk)].map((s) => s.segment) : [...chunk];
  for (const g of graphemes) {
    if (EMOJI_RE.test(g)) { n += 2; continue; }
    for (const ch of g) {
      const cp = ch.codePointAt(0)!;
      n += LIGHT.some(([a, b]) => cp >= a && cp <= b) ? 1 : 2;
    }
  }
  return n;
}

/** X's weighted length of `text` (NFC, as X counts it). */
export function xLength(text: string): number {
  const t = text.normalize("NFC");
  let n = 0, at = 0;
  for (const m of t.matchAll(URL_RE)) {
    const url = m[0].replace(/[.,!?:;)\]'"]+$/, "");
    n += weightOf(t.slice(at, m.index)) + URL_WEIGHT;
    at = m.index! + url.length;
  }
  return n + weightOf(t.slice(at));
}

export type Warning = { post: number; rule: "length" | "url" | "ca" | "hashtag" | "emoji"; text: string };

/**
 * House rules for X (owner, 2026-12-11/12): no URL and no CA in the main post (they go in the first reply), no
 * hashtags, no emoji. These only warn: the owner decides. `ca` is the token address to look for (any 0x address
 * in the main post warns as well).
 */
export function houseWarnings(posts: string[], ca?: string | null): Warning[] {
  const out: Warning[] = [];
  posts.forEach((text, i) => {
    const where = i === 0 ? "The main post" : `Reply ${i}`;
    const len = xLength(text);
    if (len > X_LIMIT) out.push({ post: i, rule: "length", text: `${where} is ${len}/${X_LIMIT}. X refuses it unless the account has Premium.` });
    if (i === 0 && findUrls(text).length) out.push({ post: 0, rule: "url", text: "The main post has a link. House rule: links go in the first reply." });
    if (i === 0 && ((ca && text.toLowerCase().includes(ca.toLowerCase())) || CA_RE.test(text))) out.push({ post: 0, rule: "ca", text: "The main post has the CA. House rule: the CA goes in the first reply." });
    if (HASHTAG_RE.test(text)) out.push({ post: i, rule: "hashtag", text: `${where} has a hashtag. House rule: no hashtags.` });
    if (EMOJI_RE.test(text)) out.push({ post: i, rule: "emoji", text: `${where} has an emoji. House rule: no emoji.` });
  });
  return out;
}
