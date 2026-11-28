/**
 * Built-in formats. `width`/`height` are the pixel size the layout engine renders at. For third-party placements
 * (DEX header, token logo) the brief gives only a ratio; the pixel sizes below are working values, not verified
 * against those sites yet (BRIEF.md: "perlu diverifikasi").
 */
export type FormatId = "x-banner" | "post-16x9" | "square" | "dex-header" | "token-logo";

export type Format = {
  id: FormatId;
  name: string;
  size: string; // as shown on the site
  ratio: string; // CSS aspect-ratio
  frameW: string; // width of the preview frame on the landing page
  sample: string;
  use: string;
  width: number;
  height: number;
  /** Safe area as fractions of width/height: text and logo stay inside. */
  safe: { top: number; right: number; bottom: number; left: number };
  /** Headline limit in characters. */
  maxChars: number;
  /** Whether the format carries a headline at all (a token logo is mark only). */
  text: boolean;
};

export const FORMATS: Format[] = [
  {
    id: "x-banner", name: "X banner", size: "1500 × 500", ratio: "3 / 1", frameW: "100%",
    sample: "One brand. Every visual.", use: "Profile header. Text is kept clear of the avatar corner.",
    // The avatar overlaps the lower left on X profiles, so the bottom-left quarter is kept clear.
    width: 1500, height: 500, safe: { top: 0.1, right: 0.06, bottom: 0.12, left: 0.3 }, maxChars: 48, text: true,
  },
  {
    id: "post-16x9", name: "Post image", size: "16:9", ratio: "16 / 9", frameW: "82%",
    sample: "The docs are live: how Lumeo keeps one brand", use: "Announcements in the feed: burns, releases, listings, recaps.",
    width: 1600, height: 900, safe: { top: 0.08, right: 0.06, bottom: 0.08, left: 0.06 }, maxChars: 64, text: true,
  },
  {
    id: "square", name: "Square post", size: "1:1", ratio: "1 / 1", frameW: "48%",
    sample: "One brand. Every visual.", use: "Feeds that crop to a square, and quote cards.",
    width: 1080, height: 1080, safe: { top: 0.08, right: 0.08, bottom: 0.08, left: 0.08 }, maxChars: 48, text: true,
  },
  {
    id: "dex-header", name: "Page header", size: "3:1", ratio: "3 / 1", frameW: "100%",
    sample: "Lumeo · visual studio", use: "Wide header for a profile, a listing page or a newsletter.",
    width: 1500, height: 500, safe: { top: 0.12, right: 0.08, bottom: 0.12, left: 0.08 }, maxChars: 32, text: true,
  },
  {
    id: "token-logo", name: "Logo mark", size: "1:1", ratio: "1 / 1", frameW: "38%",
    sample: "Lumeo mark", use: "Your mark alone, centered on a solid kit color, for avatars and app icons.",
    width: 1024, height: 1024, safe: { top: 0.16, right: 0.16, bottom: 0.16, left: 0.16 }, maxChars: 0, text: false,
  },
];

export const formatById = (id: string) => FORMATS.find((f) => f.id === id) ?? null;
