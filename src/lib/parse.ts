/**
 * Step 1 of the pipeline ("Parse"): split the announcement into a headline, an optional supporting line and the
 * figures in it. Figures are kept exactly as typed: they are only found, never rewritten.
 */
export type Parsed = { headline: string; support: string | null; figures: string[] };

export const MAX_TEXT = 160;

export const FIGURE = /\$[A-Za-z][A-Za-z0-9]{0,11}\b|[+-]?\d[\d,]*(?:\.\d+)?\s?(?:%|[kKmMbB]\b|x\b)?/g;

export function parseAnnouncement(raw: string): Parsed {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) throw new Error("text: write one sentence");
  if (text.length > MAX_TEXT) throw new Error(`text: at most ${MAX_TEXT} characters`);
  // Split at the first ": ", " — ", " - " or sentence end that leaves text on both sides.
  const m = text.match(/^(.+?)(?::\s+|\s+[—–-]\s+|(?<=[.!?])\s+)(.+)$/);
  const headline = (m ? m[1] : text).replace(/[:]$/, "").trim();
  const support = m ? m[2].trim() : null;
  const figures = [...text.matchAll(FIGURE)].map((f) => f[0].trim()).filter((f) => /\d|\$/.test(f));
  return { headline, support, figures };
}
