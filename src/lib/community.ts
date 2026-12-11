import { kitFromStored } from "./design/kits.ts";
import { formatById, type FormatId } from "./formats.ts";
import type { Kit } from "./kit.ts";
import { cleanTemplate, exampleSentence, newTemplateId, PHOTO_SLOT, slotOf, templateLayout, type MyTemplate, type SlotRole } from "./my-templates.ts";
import { STARTER_KITS } from "./starter-kits.ts";

/**
 * Community designs: a team shares one of its templates, anyone takes it into their own My templates, where it is
 * drawn in their kit. What is shared is a template (a node tree in kit roles, src/lib/my-templates.ts), never the
 * team's brand: its colors and type were never in it (only roles), the logo is a slot that draws the taker's logo,
 * pictures were already photo slots. Sharing also takes out every word: slots get neutral words and fixed texts say
 * {brand} (the taker's name) or "Label". Nothing here is HTML; a shared design is data checked node by node, and it
 * shows only once it passes the six checks in a dark and a light demo kit. No rewards of any kind for sharing.
 */

export const TAGS = ["launch", "update", "pnl", "milestone", "partnership", "event", "recap", "hiring", "stat", "quote", "docs", "heads-up"] as const;
export type Tag = (typeof TAGS)[number];
export const TAG_LABEL: Record<Tag, string> = {
  launch: "Launch", update: "Update", pnl: "PnL", milestone: "Milestone", partnership: "Partnership", event: "Event", recap: "Recap", hiring: "Hiring",
  stat: "Stat", quote: "Quote", docs: "Docs", "heads-up": "Heads-up",
};
/** The kind of card, read from the template's slots. */
export type CardType = "number" | "photo" | "headline";
export const TYPE_LABEL: Record<CardType, string> = { number: "Big number", photo: "Photo", headline: "Headline" };
/** The formats a shared design can be in, as the gallery groups them. */
export const FORMAT_FILTERS: { id: FormatId; label: string }[] = [
  { id: "post-16x9", label: "Post" }, { id: "square", label: "Square" }, { id: "story", label: "Story" }, { id: "x-banner", label: "Banner" },
];

export type Shared = {
  id: string; title: string; tags: Tag[]; type: CardType; format: FormatId;
  /** The author's project name and Hub, only when they chose to be credited. */
  credit: string | null; hub: string | null;
  template: MyTemplate; uses: number; createdAt: string;
};

export const SHARE_ID = /^c_[a-z0-9]{10}$/;
export const newShareId = () => `c_${Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("")}`;
export const PAGE = 24;
export const SHARES_PER_DAY = 5;
/** Reports that hide a design until the owner has looked at it. */
export const HIDE_AT_REPORTS = 3;

// ---- sharing: the brand and the words come out -------------------------------------------------------------

/** Words a slot gets in a shared design: the same neutral words Lumeo's own ad templates use. */
export const NEUTRAL: Record<Exclude<SlotRole, "fixed">, string> = {
  headline: "Your headline", headlineEnd: "here.", body: "One line that says what changed.", figure: "+58%", link: "your.link",
};
const TOKEN = /^\{(brand|BRAND)\}$/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A template as it may be shared: the brand and every word taken out. A fixed text that is (or holds) a kit's name
 * becomes {brand} ({BRAND} when it was in capitals), any other fixed text "Label"; slots get neutral words. Layout,
 * slots, effects and kit roles stay. Run through cleanTemplate first, so only known node fields go on.
 */
export function stripForShare(raw: MyTemplate, kitNames: string[], title: string): MyTemplate | null {
  const t = cleanTemplate(raw);
  if (!t) return null;
  const names = kitNames.map((n) => n.trim()).filter((n) => n.length >= 2).slice(0, 40);
  const holdsName = names.length ? new RegExp(`(^|[^\\p{L}\\p{N}])(${names.map(esc).join("|")})($|[^\\p{L}\\p{N}])`, "iu") : null;
  const nodes = Object.fromEntries(Object.entries(t.nodes).map(([id, n]) => {
    if (n.type === "rect" && n.name !== PHOTO_SLOT) return [id, { ...n, name: "Rectangle" }];
    if (n.type !== "text") return [id, { ...n, name: n.type === "frame" ? (n.layout ? "Stack" : "Card") : n.type === "logo" ? "Logo" : n.name === PHOTO_SLOT ? PHOTO_SLOT : "Shape" }];
    const role = slotOf(n);
    if (role !== "fixed") return [id, { ...n, text: NEUTRAL[role] }];
    const s = n.text.trim();
    const text = TOKEN.test(s) ? s : holdsName?.test(s) ? (s === s.toUpperCase() && /\p{L}/u.test(s) ? "{BRAND}" : "{brand}") : "Label";
    return [id, { ...n, name: "Text", text }];
  }));
  return { ...t, id: newTemplateId(), name: title, nodes, created: 0, source: "community" };
}

export function cardType(t: MyTemplate): CardType {
  const ns = Object.values(t.nodes);
  if (ns.some((n) => n.type === "text" && slotOf(n) === "figure")) return "number";
  return ns.some((n) => n.type === "rect" && n.name === PHOTO_SLOT) ? "photo" : "headline";
}

// ---- checks -------------------------------------------------------------------------------------------------

const starter = (id: string): Kit => {
  const s = STARTER_KITS.find((k) => k.id === id)!;
  return kitFromStored({ name: "Demo", colors: [...s.colors], useExtra: true, logo: { ...s.logo }, display: s.display, body: s.body });
};
/** The neutral kits a shared design is checked and previewed in: one dark, one light. */
export const DEMO_KITS: Kit[] = [starter("midnight"), starter("paper")];

/** Null when the design passes the six checks in both demo kits with its own words; else what failed. */
export function shareProblem(t: MyTemplate): string | null {
  for (const kit of DEMO_KITS) {
    const l = templateLayout(t, kit, exampleSentence(t));
    if (!l) return "This design cannot be drawn: open it in Design and save it again.";
    if (!l.pass) return `It does not pass the six checks in a ${kit === DEMO_KITS[0] ? "dark" : "light"} kit (${l.checks.filter((c) => !c.pass).map((c) => c.name).join(", ")}). Fix it in Design first.`;
  }
  return null;
}

/** Words a stranger will read: no links, handles, tickers, markup or control characters. */
export function wordsProblem(s: string, what: string, min: number, max: number): string | null {
  const v = s.trim();
  if (v.length < min || v.length > max) return `${what}: ${min} to ${max} characters.`;
  if (/[<>{}\\`]|[\u0000-\u001f\u007f]/.test(v)) return `${what}: letters, numbers and simple punctuation only.`;
  if (/https?:|www\.|\b[a-z0-9-]+\.(?:com|io|xyz|org|net|gg|app|dev|co|me|link|ly|to|fi|finance|technology)\b/i.test(v)) return `${what}: no links.`;
  if (/(^|\s)[@$][A-Za-z]/.test(v)) return `${what}: no handles or tickers.`;
  return null;
}

export type ShareRequest = { template: MyTemplate; kitNames: string[]; title: string; tags: Tag[]; credit: string | null; hub: string | null; hubKey: string | null };

/** A share request from the page, checked field by field. A string is what is wrong. */
export function cleanShare(v: unknown): ShareRequest | string {
  const o = (v ?? {}) as Record<string, unknown>;
  if (o.own !== true) return "Confirm the design is your own.";
  const title = typeof o.title === "string" ? o.title.replace(/\s+/g, " ").trim() : "";
  const tp = wordsProblem(title, "Title", 3, 48);
  if (tp) return tp;
  const tags = [...new Set(Array.isArray(o.tags) ? o.tags : [])].filter((x): x is Tag => TAGS.includes(x as Tag));
  if (!tags.length || tags.length > 3) return "Pick one to three tags.";
  let credit: string | null = null;
  if (typeof o.credit === "string" && o.credit.trim()) {
    credit = o.credit.replace(/\s+/g, " ").trim();
    const cp = wordsProblem(credit, "Project name", 2, 40);
    if (cp) return cp;
  }
  const hub = credit && typeof o.hub === "string" && /^[a-z0-9-]{3,32}$/.test(o.hub) ? o.hub : null;
  const hubKey = hub && typeof o.hubKey === "string" ? o.hubKey : null;
  const t = cleanTemplate(o.template);
  if (!t) return "That is not a template Lumeo can read.";
  const f = formatById(t.format);
  if (!f || !FORMAT_FILTERS.some((x) => x.id === f.id)) return "Share a post, square, story or banner design.";
  const kitNames = (Array.isArray(o.kitNames) ? o.kitNames : []).filter((n): n is string => typeof n === "string").map((n) => n.slice(0, 60)).slice(0, 40);
  return { template: t, kitNames, title, tags, credit, hub, hubKey };
}

/** A shared design as the taker keeps it: a new template of their own, named after it. */
export function takeDesign(s: Pick<Shared, "title" | "template">, now = Date.now()): MyTemplate | null {
  const t = cleanTemplate(s.template);
  return t && { ...t, id: newTemplateId(), name: s.title.slice(0, 40), created: now, source: "community" };
}

// ---- listing ------------------------------------------------------------------------------------------------

export type Query = { type: CardType | null; format: FormatId | null; tag: Tag | null; sort: "new" | "used"; page: number };
export function cleanQuery(p: URLSearchParams): Query {
  const type = p.get("type"), format = p.get("format"), tag = p.get("tag");
  return {
    type: type && type in TYPE_LABEL ? (type as CardType) : null,
    format: FORMAT_FILTERS.some((f) => f.id === format) ? (format as FormatId) : null,
    tag: TAGS.includes(tag as Tag) ? (tag as Tag) : null,
    sort: p.get("sort") === "used" ? "used" : "new",
    page: Math.min(50, Math.max(0, Number.parseInt(p.get("page") ?? "0", 10) || 0)),
  };
}
