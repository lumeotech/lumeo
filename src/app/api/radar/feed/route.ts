import { allow, clientIp } from "@/lib/rate";
import { feedPage, NOTE, parseFeed } from "@/lib/radar-api";
import type { Launch } from "@/lib/radar";
import { cacheControl, CORS, fail, ok, preflight } from "@/server/radar/api-http";
import { radarStore } from "@/server/radar/store";

/**
 * GET /api/radar/feed?since=<cursor>&calls=copycat,lifted&limit=50 — checked launches in the order the radar checked them, each
 * shaped like a /api/radar/check result, so a bot can poll with the cursor and neither miss a launch nor see one twice.
 * Without since it starts from the newest `limit`; since=now starts from the present. ETag and 304 supported. See /docs#radar-api.
 */
export const maxDuration = 10;
export const OPTIONS = preflight;

export async function GET(req: Request) {
  // shortcut: per instance and best effort (src/lib/rate.ts), and Cloudflare's cache absorbs identical polls; move to a Rate Limiting binding if a bot hammers it.
  if (!allow(`radar-feed:${clientIp(req.headers)}`, 60, 60_000)) return fail(429, "rate_limited", "That is 60 requests a minute from this address. Poll every few seconds at most.", { "retry-after": "30" });
  const q = parseFeed(new URL(req.url).searchParams);
  if ("error" in q) return fail(400, "bad_request", q.error);
  const store = radarStore();
  if (!store) return fail(503, "unavailable", "The radar is not running here.");
  try {
    const from = q.since === "now" ? await store.newestCheck() : q.since;
    const rows = q.since === "now" ? [] : await store.checkedAfter(from, q.calls, q.limit);
    const twinIds = [...new Set(rows.flatMap((l) => (l.verdict?.twin ? [l.verdict.twin] : [])))];
    const twins = new Map<string, Launch>((twinIds.length ? await store.byTokens(twinIds) : []).map((l) => [l.token, l]));
    const page = feedPage(rows, twins, q.limit, from);
    // The body only changes when a launch arrives, so the cursor and the count name it.
    const etag = `W/"${page.nextCursor ?? "none"}.${page.items.length}"`;
    if (req.headers.get("if-none-match")?.split(",").some((t) => t.trim() === etag)) return new Response(null, { status: 304, headers: { ...CORS, etag, "cache-control": cacheControl() } });
    return ok({ items: page.items, nextCursor: page.nextCursor, hasMore: page.hasMore, note: NOTE, about: "https://lumeo.technology/docs#radar-api" }, { etag });
  } catch {
    return fail(503, "unavailable", "Storage is not reachable right now. Treat launches as not known yet.");
  }
}
