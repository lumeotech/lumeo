import { allow, clientIp } from "@/lib/rate";
import { NOTE, parseTokens, resultOf } from "@/lib/radar-api";
import type { Launch } from "@/lib/radar";
import { fail, ok, preflight } from "@/server/radar/api-http";
import { radarStore } from "@/server/radar/store";

/**
 * GET /api/radar/check?token=0x…  or  ?tokens=0x…,0x… (up to 20) — what the copycat radar says about each launch, for bots and
 * automation to ask before acting. Public, read-only, no key. Each result is checked, pending (seen, not checked yet) or
 * unknown (not on record); a call is never "safe". See /docs#radar-api.
 */
export const maxDuration = 10;
export const OPTIONS = preflight;

export async function GET(req: Request) {
  // shortcut: per instance and best effort (src/lib/rate.ts), and Cloudflare's cache absorbs identical polls; move to a Rate Limiting binding if a bot hammers it.
  if (!allow(`radar-check:${clientIp(req.headers)}`, 120, 60_000)) return fail(429, "rate_limited", "That is 120 requests a minute from this address. Wait a little.", { "retry-after": "30" });
  const u = new URL(req.url), q = parseTokens(u.searchParams.get("token"), u.searchParams.get("tokens"));
  if ("error" in q) return fail(400, "bad_request", q.error);
  const store = radarStore();
  if (!store) return fail(503, "unavailable", "The radar is not running here.");
  try {
    const rows = new Map((await store.lookup(q.tokens)).map((l) => [l.token, l]));
    const twinIds = [...new Set([...rows.values()].flatMap((l) => (l.verdict?.twin ? [l.verdict.twin] : [])))];
    const twins = new Map<string, Launch>((twinIds.length ? await store.byTokens(twinIds) : []).map((l) => [l.token, l]));
    const now = new Date();
    return ok({ results: q.tokens.map((t) => resultOf(t, rows.get(t) ?? null, twins, now)), asOf: now.toISOString(), note: NOTE, about: "https://lumeo.technology/docs#radar-api" });
  } catch {
    return fail(503, "unavailable", "Storage is not reachable right now. Treat the launch as not known yet.");
  }
}
