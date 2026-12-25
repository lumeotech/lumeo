/**
 * The copycat radar for bots and automation: what one launch's check says, in one shape for /api/radar/check and
 * /api/radar/feed. Pure; the lookups are in src/server/radar/store.ts. The reason is the /radar page's own line
 * (radar-card.ts), so the page, the widget and this API never word a call differently.
 *
 * Nothing here says a launch is safe: a launch the radar has not checked is "pending" or "unknown", and a bot must read both as
 * not known yet.
 */
import { CRON_MINUTES } from "./cron.ts";
import { CALL_LABEL, type Call, type Checked, type Launch } from "./radar.ts";
import { originalOf, originOf, reasonOf, SITE, type Origin } from "./radar-card.ts";

export type ApiCall = "official" | "lifted" | "copycat" | "unconfirmed";
export const API_CALL: Record<Call, ApiCall> = { official: "official", lifted: "lifted", copycat: "copycat", unclear: "unconfirmed" };
const FROM_API: Record<string, Call> = { official: "official", lifted: "lifted", copycat: "copycat", unconfirmed: "unclear", unclear: "unclear" };

export const MAX_BATCH = 20, DEFAULT_FEED = 50, MAX_FEED = 100;
/** The radar only checks launches of the last two days (`due` in the store): an older one never checked stays unchecked. */
export const CHECK_WINDOW_MS = 2 * 86_400_000;
export const NOTE = "A call is not proof or advice. Treat pending and unknown as not known yet.";

export type Result = {
  token: string; status: "checked" | "pending" | "unknown"; call: ApiCall | null; label: string | null; reason: string; original: Origin | null;
  launchedAt: string | null; checkedAt: string | null; ageSeconds?: number | null; radarUrl: string;
};

const TOKEN = /^0x[0-9a-f]{40}$/i;
/** `?token=` and `?tokens=a,b,c`: up to MAX_BATCH distinct contracts, lowercased, in the order asked. */
export function parseTokens(token: string | null, tokens: string | null): { tokens: string[] } | { error: string } {
  const raw = [token, tokens].flatMap((s) => (s ? s.split(",") : [])).map((s) => s.trim()).filter(Boolean);
  if (!raw.length) return { error: "Give a contract: ?token=0x… or ?tokens=0x…,0x… (up to 20)." };
  const bad = raw.find((t) => !TOKEN.test(t));
  if (bad) return { error: `Not a contract address: ${bad.slice(0, 50)}` };
  const all = [...new Set(raw.map((t) => t.toLowerCase()))];
  return all.length > MAX_BATCH ? { error: `Up to ${MAX_BATCH} contracts in one request.` } : { tokens: all };
}

/**
 * One launch as the API tells it. `row`: the radar's record of the launch, null when it has none. `now`: when given, the
 * answer carries ageSeconds (the feed leaves it out, so a poll with no news has the same body and ETag).
 */
export function resultOf(token: string, row: Checked | null, twins: Map<string, Launch>, now?: Date): Result {
  const radarUrl = `${SITE}/radar?t=${token}`, age = (iso: string) => (now ? { ageSeconds: Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 1000)) } : {});
  const none = (status: "pending" | "unknown", reason: string, launched: string | null): Result => ({ token, status, call: null, label: null, reason, original: null, launchedAt: launched, checkedAt: null, ...(launched ? age(launched) : now ? { ageSeconds: null } : {}), radarUrl });
  if (!row) return none("unknown", `The radar has no record of this contract: it may be too new (launches are seen within about ${CRON_MINUTES} minutes), or not a Pons launch. Treat it as not known yet.`, null);
  if (!row.verdict) {
    // Past the window the radar no longer picks it up, so waiting for it would be waiting for nothing.
    if (now && now.getTime() - Date.parse(row.at) > CHECK_WINDOW_MS) return none("unknown", "The radar saw this launch but never checked it, and no longer will. Treat it as not known yet.", row.at);
    return none("pending", `The radar has seen this launch and has not checked it yet. Checks run every ${CRON_MINUTES} minutes. Treat it as not known yet.`, row.at);
  }
  const v = row.verdict;
  return {
    token, status: "checked", call: API_CALL[v.call], label: CALL_LABEL[v.call], reason: reasonOf(row, originalOf(row, twins)), original: originOf(row, twins),
    launchedAt: row.at, checkedAt: row.checkedAt, ...age(row.checkedAt ?? row.at), radarUrl,
  };
}

// ---- the feed: checked launches in the order they were checked ------------------------------------------------------
// The cursor is (when it was checked, contract). Launches are checked oldest first but not strictly, so ordering by launch time
// could slip a late check in behind a cursor; ordering by the check itself never does, and the contract breaks ties between
// launches checked in the same tick.

export type Cursor = { at: string; token: string };
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
export const encodeCursor = (c: Cursor) => btoa(`${c.at}|${c.token}`).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function decodeCursor(s: string): Cursor | null {
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(s)) return null;
  let t: string;
  try { t = atob(s.replace(/-/g, "+").replace(/_/g, "/")); } catch { return null; }
  const [at, token, extra] = t.split("|");
  return extra === undefined && ISO.test(at ?? "") && TOKEN.test(token ?? "") && !Number.isNaN(Date.parse(at)) ? { at, token: token.toLowerCase() } : null;
}

export type FeedQuery = { calls: Call[]; limit: number; since: Cursor | "now" | null };
/** ?since=<cursor>|now &calls=copycat,lifted (default all four) &limit=1..100 (default 50). */
export function parseFeed(p: URLSearchParams): FeedQuery | { error: string } {
  const named = (p.get("calls") ?? "").split(",").map((c) => c.trim().toLowerCase()).filter(Boolean);
  const bad = named.find((c) => !FROM_API[c]);
  if (bad) return { error: `calls: official, lifted, copycat or unconfirmed, comma separated. Not: ${bad.slice(0, 30)}` };
  const calls = [...new Set(named.map((c) => FROM_API[c]))];
  const lim = p.get("limit");
  if (lim !== null && !/^\d{1,4}$/.test(lim)) return { error: `limit: a number from 1 to ${MAX_FEED}.` };
  const limit = Math.min(MAX_FEED, Math.max(1, lim ? Number(lim) : DEFAULT_FEED));
  const s = p.get("since");
  const since = s === null || s === "" ? null : s === "now" ? "now" : decodeCursor(s);
  if (since === null && s) return { error: "since: the nextCursor of an earlier answer, or now." };
  return { calls: calls.length ? calls : ["official", "lifted", "copycat", "unclear"], limit, since };
}

/**
 * One page: `rows` are checked launches, oldest check first. nextCursor is the last row's; with no rows it stays where it was
 * (`from`), so polling again never skips or repeats a launch. null only when nothing was ever read.
 */
export function feedPage(rows: Checked[], twins: Map<string, Launch>, limit: number, from: Cursor | null): { items: Result[]; nextCursor: string | null; hasMore: boolean } {
  const last = rows[rows.length - 1], at = last?.checkedAt;
  return {
    items: rows.map((l) => resultOf(l.token, l, twins)),
    nextCursor: last && at ? encodeCursor({ at, token: last.token }) : from ? encodeCursor(from) : null,
    hasMore: rows.length >= limit,
  };
}

/** The feed's query on a list of launches (the in-memory store uses it; the database's SQL says the same): oldest check first, after the cursor. */
export function checkedAfter(all: Checked[], after: Cursor | null, calls: Call[], limit: number): Checked[] {
  const byCheck = all.filter((l) => l.verdict && l.checkedAt && calls.includes(l.verdict.call)).sort((a, b) => a.checkedAt!.localeCompare(b.checkedAt!) || a.token.localeCompare(b.token));
  return after ? byCheck.filter((l) => l.checkedAt! > after.at || (l.checkedAt === after.at && l.token > after.token)).slice(0, limit) : byCheck.slice(-limit);
}
