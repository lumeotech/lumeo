import { NextResponse } from "next/server";

/** Headers and errors shared by the bot API's two routes: public, read-only, CORS for every origin, one error shape. */
export const CORS = { "access-control-allow-origin": "*", "access-control-expose-headers": "etag, retry-after" };
/** A short shared cache: safe to poll often, and a burst of identical polls costs one lookup. */
export const SHORT = "public, max-age=5, s-maxage=10";

export function fail(status: 400 | 429 | 503, code: "bad_request" | "rate_limited" | "unavailable", error: string, extra: Record<string, string> = {}) {
  return NextResponse.json({ error, code }, { status, headers: { ...CORS, "cache-control": "no-store", ...extra } });
}
export const ok = (body: unknown, extra: Record<string, string> = {}) => NextResponse.json(body, { headers: { ...CORS, "cache-control": SHORT, ...extra } });
export const preflight = () => new Response(null, { status: 204, headers: { ...CORS, "access-control-allow-methods": "GET, OPTIONS", "access-control-allow-headers": "if-none-match", "access-control-max-age": "86400" } });
