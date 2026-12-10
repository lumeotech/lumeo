import type { BgStyle, TextVariant } from "./layout.ts";

/**
 * Post templates: one per kind of post a team makes every week. A template is a starting sentence in the shape the
 * parser reads (headline, then ": " and a supporting line), the layout that suits it and a background. Picking one
 * fills the sentence; the kit, the format and every brand check stay the same (tests/templates.test.ts).
 */
export type PostTemplate = {
  id: string;
  name: string;
  /** One line on when to use it. */
  note: string;
  sentence: string;
  variant: TextVariant;
  style: BgStyle;
};

export const POST_TEMPLATES: PostTemplate[] = [
  { id: "release", name: "Release", note: "A new version or feature is out", sentence: "New release: faster exports for every format", variant: "badge", style: "glow" },
  { id: "update", name: "Update", note: "Short news for the feed", sentence: "Weekend update: v2 is live", variant: "stack", style: "mesh" },
  { id: "event", name: "Event", note: "A call, a stream or a meetup", sentence: "Community call: this Friday at 17:00 UTC", variant: "float", style: "spotlight" },
  { id: "milestone", name: "Big news", note: "A number worth celebrating", sentence: "1,000 members: thank you for building with us", variant: "stat", style: "bands" },
  { id: "recap", name: "Weekly recap", note: "What shipped this week", sentence: "Weekly recap: 3 fixes and 1 new feature", variant: "float", style: "grid" },
  { id: "docs", name: "Docs", note: "A guide or a how-to", sentence: "The docs are live: start in five minutes", variant: "center", style: "aurora" },
  { id: "quote", name: "Quote", note: "A line from the team or a user", sentence: "Ship small, ship every day: our team motto", variant: "quote", style: "calm" },
  { id: "hiring", name: "Hiring", note: "An open role", sentence: "We're hiring: a product designer who loves type", variant: "panel", style: "horizon" },
  { id: "speed", name: "Stat", note: "One number, said loud", sentence: "Exports are 40% faster: same kit, same checks", variant: "stat", style: "halftone" },
  { id: "maintenance", name: "Heads-up", note: "Planned downtime or a change", sentence: "Planned maintenance: Sunday 02:00 to 03:00 UTC", variant: "badge", style: "split" },
];
