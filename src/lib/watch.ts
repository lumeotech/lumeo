/**
 * Brand watch: a holder pastes a post, X account, website or contract they think copies a brand. Lumeo runs the brand
 * check on it; when the check cannot show it belongs to the brand it names, the report waits for the owner, who marks
 * it caught (the first reporter gets the points) or dismisses it.
 */
import type { Ask } from "./brand-check.ts";

export type WatchStatus = "open" | "caught" | "dismissed";
export type WatchRow = { id: string; key: string; input: string; wallet: string; title: string; detail: string; status: WatchStatus; at: string };
export const REPORTS_A_DAY = 10;

/** One key per thing reported, however it was pasted, so the first reporter keeps it. */
export function watchKey(a: Ask): string {
  switch (a.kind) {
    case "token": return `token:${a.token}`;
    case "ticker": return `ticker:${a.symbol}`;
    case "x": return `x:${a.handle}`;
    case "post": return `post:${a.url.toLowerCase().replace(/[?#].*$/, "")}`;
    case "site": return `site:${a.domain}`;
  }
}
