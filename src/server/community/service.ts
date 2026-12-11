/**
 * Community designs on the server, with storage passed in so it is tested without a database. Sharing needs a
 * signed-in account (update 37) and is limited per account per day; taking and reporting need nothing. The owner
 * (a wallet listed in COMMUNITY_ADMINS) can hide and show any design; enough reports hide one until the owner looks.
 */
import { cardType, cleanShare, HIDE_AT_REPORTS, newShareId, SHARE_ID, SHARES_PER_DAY, shareProblem, stripForShare, type Query, type Shared } from "../../lib/community.ts";

export type ModRow = Shared & { reports: number; hidden: boolean };
export type CommunityStore = {
  /** Visible designs for a query, one page, plus whether there is a next page. */
  list(q: Query, size: number): Promise<{ items: Shared[]; more: boolean }>;
  add(s: Shared, accountId: string): Promise<void>;
  sharedSince(accountId: string, since: Date): Promise<number>;
  /** Adds one use to a visible design; its new count, or null when there is none. */
  use(id: string): Promise<number | null>;
  /** Adds one report; hides the design when it reaches `hideAt`. False when there is no such visible design. */
  report(id: string, hideAt: number): Promise<boolean>;
  setHidden(id: string, hidden: boolean): Promise<boolean>;
  /** Hidden or reported designs, for the owner. */
  moderation(): Promise<ModRow[]>;
};
export type Deps = {
  store: CommunityStore;
  /** True when `key` is the owner key of Hub `slug`. */
  ownsHub: (slug: string, key: string) => Promise<boolean>;
  now?: () => Date;
};
type Fail = { ok: false; status: number; error: string };
const fail = (status: number, error: string): Fail => ({ ok: false, status, error });

/** The wallets that may hide and show designs, from COMMUNITY_ADMINS (comma separated, any case). */
export const isAdmin = (wallet: string | null | undefined, list = process.env.COMMUNITY_ADMINS ?? "") =>
  !!wallet && list.split(",").map((w) => w.trim().toLowerCase()).filter((w) => /^0x[0-9a-f]{40}$/.test(w)).includes(wallet.toLowerCase());

export async function share(raw: unknown, accountId: string, d: Deps): Promise<{ ok: true; design: Shared } | Fail> {
  const r = cleanShare(raw);
  if (typeof r === "string") return fail(400, r);
  const now = d.now?.() ?? new Date();
  if ((await d.store.sharedSince(accountId, new Date(now.getTime() - 86_400_000))) >= SHARES_PER_DAY) return fail(429, `You can share ${SHARES_PER_DAY} designs a day. Try again tomorrow.`);
  if (r.hub && !(r.hubKey && (await d.ownsHub(r.hub, r.hubKey)))) return fail(403, "That Hub's owner key is not on this browser, so it cannot be linked. Share without the Hub link, or open this from the browser that owns it.");
  // The server strips again: what the page sent is never trusted to be stripped already.
  const t = stripForShare(r.template, r.kitNames, r.title);
  if (!t) return fail(400, "That is not a template Lumeo can read.");
  const problem = shareProblem(t);
  if (problem) return fail(422, problem);
  const design: Shared = { id: newShareId(), title: r.title, tags: r.tags, type: cardType(t), format: t.format, credit: r.credit, hub: r.hub, template: t, uses: 0, createdAt: now.toISOString() };
  await d.store.add(design, accountId);
  return { ok: true, design };
}

export async function use(id: string, d: Deps): Promise<{ ok: true; uses: number } | Fail> {
  const n = SHARE_ID.test(id) ? await d.store.use(id) : null;
  return n === null ? fail(404, "That design is not in the gallery any more.") : { ok: true, uses: n };
}

export async function report(id: string, d: Deps): Promise<{ ok: true } | Fail> {
  return SHARE_ID.test(id) && (await d.store.report(id, HIDE_AT_REPORTS)) ? { ok: true } : fail(404, "That design is not in the gallery any more.");
}

export async function hide(id: string, hidden: unknown, wallet: string | null, d: Deps): Promise<{ ok: true } | Fail> {
  if (!isAdmin(wallet)) return fail(403, "Only Lumeo's owner can do that.");
  if (typeof hidden !== "boolean") return fail(400, "hidden: true or false");
  return SHARE_ID.test(id) && (await d.store.setHidden(id, hidden)) ? { ok: true } : fail(404, "No such design.");
}
