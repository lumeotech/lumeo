import { z } from "zod";
import { FIGURE } from "./parse.ts";

/**
 * Captions and alt text for a finished visual (update 19). The AI art director writes three post captions and an alt
 * text from the words on the visual; these guards decide what reaches the person. The rule is the agent's: every
 * figure in a caption must be a figure printed on the image, character for character (no rounding, no "91M", no new
 * number, no $ticker that is not on the image). Options that break it are dropped on the server.
 */

/** X counts 280; the link Lumeo or the person adds needs room. */
export const CAPTION_MAX = 240;
/** X's limit for image descriptions. */
export const ALT_MAX = 1000;

export const CaptionSchema = z.object({
  captions: z.array(z.object({
    angle: z.string().describe("Two or three words naming the angle, e.g. 'The news', 'Why it matters', 'Invitation'"),
    text: z.string().describe("The post text for X, at most 240 characters, copying every figure exactly as on the image"),
  })),
  alt: z.string().describe("Alt text for the image: what it shows and every word printed on it, at most 400 characters"),
});
export type CaptionAnswer = z.infer<typeof CaptionSchema>;
export type Caption = CaptionAnswer["captions"][number];

/** The figures in a text as the parser finds them (trailing commas dropped). */
export const figuresOf = (s: string) => [...s.matchAll(FIGURE)].map((m) => m[0].trim().replace(/,+$/, "")).filter((f) => /\d|\$/.test(f));

/** True when every figure in `text` is, exactly, one of the figures on the image. */
export function figuresMatch(text: string, onImage: string[]): boolean {
  const allowed = new Set(onImage);
  return figuresOf(text).every((f) => allowed.has(f));
}

const EMOJI = /\p{Extended_Pictographic}/u;
const HASHTAG = /(^|\s)#[\p{L}\d_]/u;

/** The words on a visual as the model sees them, and the figures captions may use. */
export function visualText(headline: string, support: string | null) {
  const h = headline.replace(/\s+/g, " ").trim(), s = support?.replace(/\s+/g, " ").trim() || null;
  return { headline: h, support: s, figures: figuresOf([h, s].filter(Boolean).join(" ")) };
}

/** Keeps the captions that copy the image's figures exactly, fit X and keep the voice (no emoji, no hashtags). */
export function acceptCaptions(onImage: string[], cs: Caption[]): Caption[] {
  const seen = new Set<string>();
  return cs.slice(0, 8).flatMap((c) => {
    const text = c.text.replace(/\s+/g, " ").trim();
    const angle = c.angle.replace(/\s+/g, " ").trim().slice(0, 32) || "Option";
    if (!text || text.length > CAPTION_MAX || EMOJI.test(text) || HASHTAG.test(text) || !figuresMatch(text, onImage)) return [];
    if (seen.has(text.toLowerCase())) return [];
    seen.add(text.toLowerCase());
    return [{ angle, text }];
  }).slice(0, 3);
}

/** Alt text that is always right: the format, the brand and the words on the image, nothing else. */
export function plainAlt(headline: string, support: string | null, o: { brand?: string | null; format?: string | null; proof?: boolean } = {}): string {
  const who = o.brand?.trim() ? `${o.brand.trim()} ` : "";
  const what = `${who}${(o.format ?? "post image").toLowerCase()}`;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const words = [headline.trim().replace(/[.:]$/, ""), support?.trim().replace(/\.$/, "")].filter(Boolean).map((s) => cap(s!)).join(". ");
  const tail = o.proof ? " A QR code and a short proof line link to the transaction on the explorer." : "";
  return `${what.charAt(0).toUpperCase()}${what.slice(1)} with the brand logo. Text: ${words}.${tail}`.slice(0, ALT_MAX);
}

/** The model's alt text when it keeps the figures and the length, else the plain one. */
export function acceptAlt(alt: string, onImage: string[], fallback: string): { alt: string; written: boolean } {
  const a = alt.replace(/\s+/g, " ").trim();
  return a && a.length <= ALT_MAX && !EMOJI.test(a) && figuresMatch(a, onImage) ? { alt: a, written: true } : { alt: fallback, written: false };
}
