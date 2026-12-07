import { NextResponse, type NextRequest } from "next/server";
import { API_VERSION, ApiError, bestSvg, keyAllowed, parseRequest, planRequest, wantsSvg } from "@/lib/api/v1";
import { allow, clientIp } from "@/lib/rate";

/**
 * POST /api/v1/layouts — plan on-brand layouts from a kit and one sentence.
 *
 * Anyone can call it (60 requests an hour per address). A key raises that to 1,200 an hour: send
 * "Authorization: Bearer lk_…". Keys are checked against SHA-256 hashes in LUMEO_API_KEYS; the keys themselves are
 * never stored. Nothing in the request is kept. With "Accept: image/svg+xml" the answer is the best passing layout as
 * an SVG file (its id in x-lumeo-layout) instead of JSON. Docs: /docs#api.
 */
export const maxDuration = 10;

const MAX_BYTES = 256_000;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, GET, OPTIONS", "access-control-allow-headers": "content-type, authorization" };
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store", "x-lumeo-api-version": API_VERSION, ...CORS, ...extra } });

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export function GET() {
  return json({
    version: API_VERSION,
    usage: "POST JSON to this URL. Formats: GET /api/v1/formats. Docs: https://lumeo.technology/docs#api",
    example: { text: "Orbit 2.0 is live: sync is 40% faster", format: "post-16x9", colors: ["#0E1B3D", "#3DDC97", "#F2F5FA"], style: "mesh" },
  });
}

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization");
  const key = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : null;
  const keyed = await keyAllowed(key, process.env.LUMEO_API_KEYS);
  if (key && !keyed) return json({ error: "unknown API key" }, 401);
  const [max, who] = keyed ? [1200, `key:${key!.slice(-8)}`] : [60, `ip:${clientIp(req.headers)}`];
  if (!allow(`v1:${who}`, max, 3_600_000)) return json({ error: `rate limit: ${max} requests an hour${keyed ? "" : "; send an API key for more"}` }, 429, { "retry-after": "60", "x-ratelimit-limit": String(max) });

  const raw = await req.text();
  if (raw.length > MAX_BYTES) return json({ error: "body too large: link to the logo instead of inlining a big file" }, 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ error: "body must be JSON" }, 400); }
  try {
    const r = parseRequest(body);
    if (wantsSvg(req.headers.get("accept"))) {
      const best = bestSvg(r);
      if (!best) return json({ error: "no layout passes every check for this request; ask for JSON to see why" }, 422);
      return new NextResponse(best.svg, { status: 200, headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "no-store", "x-lumeo-api-version": API_VERSION, "x-lumeo-layout": best.id, "x-ratelimit-limit": String(max), ...CORS } });
    }
    return json(planRequest(r), 200, { "x-ratelimit-limit": String(max) });
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e.status);
    return json({ error: "could not plan this request" }, 500);
  }
}
