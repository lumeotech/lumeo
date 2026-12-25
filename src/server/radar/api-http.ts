import { NextResponse } from "next/server";
import { untilNextRun } from "@/lib/cron";

/** Headers and errors shared by the bot API's two routes: public, read-only, CORS for every origin, one error shape. */
export const CORS = { "access-control-allow-origin": "*", "access-control-expose-headers": "etag, retry-after" };
/** Safe to poll often: calls only change when the cron runs, so the edge keeps one copy per query until then. */
export const cacheControl = () => `public, max-age=5, s-maxage=${untilNextRun()}`;

export function fail(status: 400 | 429 | 503, code: "bad_request" | "rate_limited" | "unavailable", error: string, extra: Record<string, string> = {}) {
  return NextResponse.json({ error, code }, { status, headers: { ...CORS, "cache-control": "no-store", ...extra } });
}
export const ok = (body: unknown, extra: Record<string, string> = {}) => NextResponse.json(body, { headers: { ...CORS, "cache-control": cacheControl(), ...extra } });
export const preflight = () => new Response(null, { status: 204, headers: { ...CORS, "access-control-allow-methods": "GET, OPTIONS", "access-control-allow-headers": "if-none-match", "access-control-max-age": "86400" } });
