/**
 * Ready examples for /use-cases (update 26): the eight posts crypto projects make most often. Each is one sentence and
 * a format; the page renders it with the layout engine and the sample kit, and "Make this" opens Studio with the
 * same words and format (studioLink, read back by readStudioPrefill). Example projects only: no ticker, no prices.
 */
import { formatById, type FormatId } from "./formats.ts";
import type { CardType } from "./cards.ts";
import { MAX_TEXT } from "./parse.ts";
import { STARTER_KITS, type StarterKit } from "./starter-kits.ts";

/** `card`: a card type (update 31) instead of a sentence; "Make this" opens that card in Studio with its example. */
export type UseCase = { slug: string; title: string; when: string; format: FormatId; line: string; seed: number; card?: CardType };

export const USE_CASES: UseCase[] = [
  { slug: "launch", title: "Launch announcement", when: "The day it goes live: one header that every post after it matches.", format: "x-banner", line: "Orbit is live: trade in one tap on Robinhood Chain", seed: 3 },
  { slug: "weekly-update", title: "Weekly update", when: "The same look every week, new words each time.", format: "post-16x9", line: "Weekly update: three fixes and a faster bridge", seed: 5 },
  { slug: "partnership", title: "Partnership", when: "Two teams, one announcement, still clearly yours.", format: "post-16x9", line: "Orbit x Northwind: one wallet, two apps", seed: 11 },
  { slug: "milestone", title: "Holder or volume milestone", when: "A number worth celebrating, exact and provable when it comes from a transaction.", format: "square", line: "10,000 holders: thank you, community", seed: 8 },
  { slug: "listing", title: "Listing", when: "Where people can find you now, in every format the venue asks for.", format: "post-16x9", line: "Now listed on Northwind Exchange: trading opens Friday", seed: 13 },
  { slug: "ama", title: "AMA", when: "Date, time and where to join, on brand and easy to read.", format: "story", line: "AMA with the team: Thursday 18:00 UTC on X Spaces", seed: 4 },
  { slug: "feature-release", title: "Feature release", when: "What shipped and why it matters, in one line.", format: "square", line: "Limit orders are here: set it once, we fill it", seed: 6 },
  { slug: "pnl", title: "PnL card", when: "A closed trade as a card: the return in green or red, entry and exit, the chart between, and a QR that reads the trades again.", format: "square", line: "ORBIT · +58.33% · entry 0.0012 → exit 0.0019", seed: 2, card: "pnl" },
  { slug: "milestone-card", title: "Milestone card", when: "One big number and how far it moved since last week, in your colors.", format: "square", line: "Orbit · 10,000 holders · +18.2% vs last week", seed: 8, card: "milestone" },
  { slug: "stats", title: "Stats card", when: "Volume, transfers or active addresses over the last hour, counted from the chain, with bars and a proof QR.", format: "post-16x9", line: "Orbit · volume over the last hour, from Robinhood Chain", seed: 5, card: "stats" },
  { slug: "recap-card", title: "Recap card", when: "The week or month as three or four tiles, one glance.", format: "square", line: "Orbit · November recap · 12 releases, 3 partners", seed: 9, card: "recap" },
  { slug: "leaderboard", title: "Leaderboard", when: "The wallets that received the most in the last hour, shortened, pools left out, provable from the chain.", format: "square", line: "Orbit · top receivers, last hour", seed: 4, card: "leaderboard" },
  { slug: "countdown", title: "Countdown", when: "Days to a launch, a listing or an AMA, with the date and time in UTC.", format: "story", line: "Orbit · Mainnet launch in 3 days", seed: 6, card: "countdown" },
  { slug: "partnership-card", title: "Partnership card", when: "Both logos in one lockup, your clear space kept, and the news in a few words.", format: "post-16x9", line: "Orbit × Northwind · One wallet, two apps", seed: 11, card: "partnership" },
  { slug: "monthly-recap", title: "Monthly recap", when: "The month in one visual: what shipped, what grew, what is next.", format: "link-preview", line: "November recap: 12 releases, 3 partners, 1 new chain", seed: 9 },
];

/** The Studio link that opens one example: its words, format and seed (the same picture), and a ready-made kit when one was picked. */
export function studioLink(c: Pick<UseCase, "line" | "format" | "card"> & { kit?: string; seed?: number }): string {
  if (c.card) return `/studio?${new URLSearchParams({ card: c.card })}`;
  return `/studio?${new URLSearchParams({ text: c.line, format: c.format, ...(c.kit ? { kit: c.kit } : {}), ...(c.seed ? { seed: String(c.seed) } : {}) })}`;
}

/** What Studio takes from its address: words (trimmed, at most MAX_TEXT), a known format, a ready-made kit and a seed, or null. */
export function readStudioPrefill(search: string): { text: string; formatId: FormatId | null; starter: StarterKit | null; seed: number | null } | null {
  const q = new URLSearchParams(search);
  const text = (q.get("text") ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
  if (!text) return null;
  const f = q.get("format"), seed = Number(q.get("seed"));
  return { text, formatId: f && formatById(f as FormatId) ? (f as FormatId) : null, starter: STARTER_KITS.find((k) => k.id === q.get("kit")) ?? null, seed: Number.isInteger(seed) && seed > 0 && seed < 1e6 ? seed : null };
}
