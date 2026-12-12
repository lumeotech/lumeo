import { z } from "zod";
import type { Format } from "./formats.ts";
import { FIGURE } from "./parse.ts";

/**
 * Shapes and guards for Lumeo's AI features. The model writes and suggests; these checks decide what reaches the
 * layout engine. A direction that changes a number, invents one, or does not fit the format is dropped, and an edit
 * operation outside its bounds is rejected before it touches the canvas.
 */

export const VARIANTS = ["stack", "center", "panel", "float", "badge", "quote", "stat"] as const;

export const BriefSchema = z.object({
  directions: z.array(z.object({
    name: z.string().describe("Two or three words naming the creative direction"),
    headline: z.string().describe("The headline, in the brand's voice"),
    support: z.string().nullable().describe("An optional short supporting line, or null"),
    variant: z.enum(VARIANTS).describe("stack: logo top, text bottom left. center: centred and calm. panel: text on a solid panel beside the scene. float: text on a rounded card floating on the scene. badge: a small label above the headline. quote: a large quote mark above the words. stat: one number from the sentence, very large"),
    mood: z.string().describe("A few words for the background mood, e.g. 'calm dusk glow'"),
    why: z.string().describe("One sentence on why this direction fits the announcement"),
  })),
});
export type Brief = z.infer<typeof BriefSchema>;
export type Direction = Brief["directions"][number];

export const EditSchema = z.object({
  ops: z.array(z.object({
    target: z.enum(["logo", "headline", "support"]),
    action: z.enum(["move", "scale", "align"]),
    dx: z.number().nullable().describe("move only: share of the frame width, -1 to 1"),
    dy: z.number().nullable().describe("move only: share of the frame height, -1 to 1"),
    k: z.number().nullable().describe("scale only: factor, 0.5 to 2"),
    align: z.enum(["left", "center", "right", "top", "middle", "bottom"]).nullable().describe("align only: edge or centre of the safe area"),
  })),
  reply: z.string().describe("One short sentence telling the person what changed, or why nothing could"),
});
export type EditPlan = z.infer<typeof EditSchema>;
export type EditOp = EditPlan["ops"][number];

const norm = (s: string) => s.replace(/\s+/g, "").replace(/,/g, "").toLowerCase();
export const figuresIn = (text: string) => [...text.matchAll(FIGURE)].map((m) => m[0].trim()).filter((f) => /\d|\$/.test(f));

/** Every figure in `out` must appear in `source` exactly (spaces and thousands separators ignored). */
export function keepsFigures(source: string, out: string) {
  const allowed = new Set(figuresIn(source).map(norm));
  return figuresIn(out).every((f) => allowed.has(norm(f)));
}

/** Keeps only directions that keep the figures, fit the format's headline limit and the parser's total limit. */
export function acceptDirections(source: string, f: Format, ds: Direction[], maxText = 160): Direction[] {
  return ds
    .map((d) => ({ ...d, headline: d.headline.trim().replace(/[.:]$/, ""), support: d.support?.trim() || null }))
    .filter((d) => d.headline.length > 0 && d.headline.length <= f.maxChars)
    .filter((d) => sentenceOf(d).length <= maxText)
    .filter((d) => keepsFigures(source, d.headline) && (!d.support || keepsFigures(source, d.support)))
    .slice(0, 3);
}

/** The one sentence the studio parses back into headline and support (split at ": "). */
export const sentenceOf = (d: Pick<Direction, "headline" | "support">) => (d.support ? `${d.headline}: ${d.support}` : d.headline);

/** Drops edit operations that are malformed or outside their bounds. */
export function acceptOps(ops: EditOp[]): EditOp[] {
  return ops.slice(0, 6).filter((o) => {
    if (o.action === "move") return o.dx !== null && o.dy !== null && Math.abs(o.dx) <= 1 && Math.abs(o.dy) <= 1;
    if (o.action === "scale") return o.k !== null && o.k >= 0.5 && o.k <= 2;
    return o.align !== null;
  });
}

export const ROLES = ["ground", "accent", "text", "extra"] as const;

export const AssistSchema = z.object({
  reply: z.string().describe("Two short sentences at most, addressed to the designer"),
  score: z.number().nullable().describe("Review only: 0-100 for how strong and on-brand the visual is, or null"),
  suggestions: z.array(z.object({
    title: z.string().describe("A short imperative, e.g. 'Give the headline more room'"),
    why: z.string().describe("One sentence on why it helps"),
    ops: z.array(EditSchema.shape.ops.element).describe("Layout operations, or an empty list"),
    headline: z.string().nullable().describe("A rewritten headline, or null to keep it"),
    support: z.string().nullable().describe("A rewritten supporting line, or null to keep it"),
    headlineColor: z.enum(ROLES).nullable().describe("A kit color role for the headline, or null to keep it"),
  })),
});
export type Assist = z.infer<typeof AssistSchema>;
export type Suggestion = Assist["suggestions"][number];

/** Keeps suggestions whose rewrites keep the figures and fit the format, and whose operations are in bounds. */
export function acceptSuggestions(source: string, f: Format, ss: Suggestion[], roles: readonly string[]): Suggestion[] {
  return ss.slice(0, 4).flatMap((s) => {
    const headline = s.headline?.trim().replace(/[.:]$/, "") || null;
    const support = s.support?.trim() || null;
    if (headline && (headline.length > f.maxChars || !keepsFigures(source, headline))) return [];
    if (support && (support.length > 120 || !keepsFigures(source, support))) return [];
    const headlineColor = s.headlineColor && roles.includes(s.headlineColor) ? s.headlineColor : null;
    const ops = acceptOps(s.ops);
    if (!ops.length && !headline && !support && !headlineColor) return [];
    return [{ ...s, headline, support, headlineColor, ops }];
  });
}

/** Agent v1: three ways to announce one on-chain event, each with the studio sentence and a post text for X. */
export const AgentWriteSchema = z.object({
  options: z.array(z.object({
    angle: z.string().describe("Two or three words naming the angle, e.g. 'The fact', 'What it means'"),
    headline: z.string().describe("The headline for the visual; it must contain the figure exactly as given"),
    support: z.string().nullable().describe("An optional short supporting line without any other number, or null"),
    post: z.string().describe("The post text for X, at most 240 characters, containing the figure exactly as given"),
  })),
});

/** Brand video series (update 49b): the slots of one video, drafted from one sentence. Checked by acceptDraft. */
export const SlotDraftSchema = z.object({
  kicker: z.string().describe("A short label for the top of the video, at most 40 characters, e.g. 'Orbit · Update 7'"),
  line1: z.string().describe("Headline line 1, at most 4 words"),
  line2: z.string().describe("Headline line 2, at most 4 words, the payoff; drawn in the brand's accent"),
  rows: z.array(z.object({
    label: z.string().describe("What the figure counts, at most 5 words"),
    value: z.string().describe("The figure copied character for character from the sentence"),
  })).describe("3 or 4 rows, one per figure in the sentence; fewer if the sentence has fewer figures"),
  takeaway: z.string().describe("One sentence on why it matters, at most 90 characters, with no figure the sentence does not have"),
});
