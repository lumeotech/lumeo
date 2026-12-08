import { FIGURE, parseAnnouncement } from "./parse.ts";

/**
 * Lumeo Agent v0: an on-chain event becomes a brief, and the brief becomes a draft in an approval queue in the studio.
 * The agent never posts and never exports by itself: a person reads the draft, approves it into the studio, and
 * exports it like any other design. Figures are copied from the chain exactly (see figuresOk).
 *
 * v0 reads ERC-20 Transfer events on Robinhood Chain: a transfer to a burn address is a burn, one from the zero
 * address is a mint. Pure logic lives here (tested); the RPC calls live in src/server/agent/chain.ts.
 */

export const AGENT_CHAIN = { id: 4663, name: "Robinhood Chain", explorer: "https://robin.etherscan.io" } as const;
export const ZERO = "0x0000000000000000000000000000000000000000";
export const BURN_ADDRESSES = [ZERO, "0x000000000000000000000000000000000000dead"];

export type EventKind = "burn" | "mint";

export type TokenInfo = { address: string; name: string; symbol: string; decimals: number };

export type ChainEvent = {
  /** tx hash + log index: unique, so a draft is never queued twice. */
  id: string;
  kind: EventKind;
  token: TokenInfo;
  tx: string;
  block: number;
  logIndex: number;
  from: string;
  to: string;
  /** The raw on-chain value, base units, as a decimal string. */
  raw: string;
  /** The exact amount in whole tokens, every decimal kept ("91435455.491427345059578471"). */
  exact: string;
};

export type Draft = ChainEvent & {
  /** The figure shown on the visual: the exact amount cut (never rounded up) to at most two decimals, with separators. */
  figure: string;
  text: string;
  status: "waiting" | "approved" | "dismissed";
  found: string;
};

export const isAddress = (v: unknown): v is string => typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v);
export const isTxHash = (v: unknown): v is string => typeof v === "string" && /^0x[0-9a-fA-F]{64}$/.test(v);

/** Classifies a Transfer: a burn (to the zero or dead address), a mint (from zero), or nothing the agent drafts. */
export function kindOf(from: string, to: string): EventKind | null {
  const f = from.toLowerCase(), t = to.toLowerCase();
  if (BURN_ADDRESSES.includes(t) && f !== ZERO) return "burn";
  if (f === ZERO && !BURN_ADDRESSES.includes(t)) return "mint";
  return null;
}

/** Base units to whole tokens, exactly: every decimal kept, trailing zeros dropped. */
export function exactUnits(raw: string | bigint, decimals: number): string {
  const v = BigInt(raw);
  const neg = v < 0n;
  const s = (neg ? -v : v).toString().padStart(decimals + 1, "0");
  const whole = decimals ? s.slice(0, -decimals) : s;
  const frac = decimals ? s.slice(-decimals).replace(/0+$/, "") : "";
  return `${neg ? "-" : ""}${whole}${frac ? `.${frac}` : ""}`;
}

/**
 * The figure for a visual: the exact amount cut to at most `places` decimals (never rounded, so it is never more than
 * what happened on-chain), with thousands separators. 91435455.491427… becomes "91,435,455.49".
 */
export function displayFigure(exact: string, places = 2): string {
  const [whole, frac = ""] = exact.split(".");
  const cut = frac.slice(0, places).replace(/0+$/, "");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return cut ? `${grouped}.${cut}` : grouped;
}

/** A symbol safe to put in a headline: letters and digits only, at most 12. Falls back to "tokens". */
export const cleanSymbol = (s: string) => (s.replace(/[^A-Za-z0-9]/g, "").slice(0, 12) || "tokens");

/** The brief: one sentence in the studio's "headline: support" form, from the event alone. */
export function briefFor(e: Pick<ChainEvent, "kind" | "exact" | "token">): { figure: string; text: string } {
  const figure = displayFigure(e.exact);
  const sym = cleanSymbol(e.token.symbol);
  const text = e.kind === "burn"
    ? `${figure} ${sym} burned: sent to the burn address, so they can never move again`
    : `${figure} ${sym} minted: new supply, on-chain on ${AGENT_CHAIN.name}`;
  return { figure, text };
}

/** Guard: every figure the parser finds in the draft must be the event's own figure. Anything else is refused. */
export function figuresOk(text: string, figure: string): boolean {
  try {
    const found = parseAnnouncement(text).figures;
    return found.length > 0 && found.every((f) => f === figure);
  } catch {
    return false;
  }
}

/** Turns an event into a queued draft, or null when the guard refuses it. */
export function draftFor(e: ChainEvent, now = new Date()): Draft | null {
  const { figure, text } = briefFor(e);
  if (!figuresOk(text, figure)) return null;
  return { ...e, figure, text, status: "waiting", found: now.toISOString() };
}

/** Merges new drafts into a queue: newest first, no duplicates (by event id), at most `max` kept. */
export function mergeQueue(queue: Draft[], incoming: Draft[], max = 50): Draft[] {
  const seen = new Set(queue.map((d) => d.id));
  const fresh = incoming.filter((d) => !seen.has(d.id));
  return [...fresh, ...queue].sort((a, b) => b.block - a.block || b.logIndex - a.logIndex).slice(0, max);
}

export const txUrl = (tx: string) => `${AGENT_CHAIN.explorer}/tx/${tx}`;

/** One AI-written option for a draft: the studio sentence (headline, optional support) and a post text for X. */
export type AgentWrite = { angle: string; headline: string; support: string | null; post: string };

/** X counts any link as 23 characters; the post leaves room for the explorer link Lumeo appends. */
export const POST_MAX = 240;
const BANNED = /#|!|\p{Extended_Pictographic}/u;

/**
 * Guard for AI-written drafts (Agent v1). The model proposes; this decides. An option is kept only when:
 * - the headline carries the event's figure, and every figure in the headline, support and post is that figure
 *   (so no rounded, invented or "$TICKER" figure gets through);
 * - it says what happened (a burn option never says "mint" and the other way round);
 * - the headline fits the format and the whole sentence fits the parser; the post fits X with the link;
 * - no emoji, hashtags or exclamation marks.
 */
export function acceptAgentWrites(e: Pick<ChainEvent, "kind" | "exact" | "token">, maxChars: number, options: AgentWrite[]): AgentWrite[] {
  const { figure } = briefFor(e);
  const other = e.kind === "burn" ? /\bmint/i : /\bburn/i;
  const onlyFigure = (s: string) => parseFigures(s).every((f) => f === figure);
  return options.slice(0, 5).flatMap((o) => {
    const headline = o.headline.trim().replace(/[.:]$/, "");
    const support = o.support?.trim().replace(/\.$/, "") || null;
    const post = o.post.trim();
    const sentence = support ? `${headline}: ${support}` : headline;
    if (!headline || headline.length > maxChars || sentence.length > 160 || !post || post.length > POST_MAX) return [];
    if (parsedHeadline(sentence) !== headline) return [];
    if (!headline.includes(figure) || !onlyFigure(sentence) || !onlyFigure(post) || !post.includes(figure)) return [];
    if ([sentence, post].some((s) => other.test(s) || BANNED.test(s))) return [];
    return [{ angle: o.angle.trim().slice(0, 40), headline, support, post }];
  }).slice(0, 3);
}

/** The headline the studio would read from a sentence; null when it does not parse. */
function parsedHeadline(s: string): string | null {
  try { return parseAnnouncement(s).headline; } catch { return null; }
}

/** Every figure in any text (the parser's own pattern), trailing commas dropped. */
const parseFigures = (s: string) => [...s.matchAll(FIGURE)].map((m) => m[0].trim().replace(/,+$/, "")).filter((f) => /\d|\$/.test(f));

/** The sentence the studio parses back into headline and support. */
export const writeSentence = (o: Pick<AgentWrite, "headline" | "support">) => (o.support ? `${o.headline}: ${o.support}` : o.headline);
