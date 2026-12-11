import type { NextRequest } from "next/server";
import { cleanQuery, PAGE } from "@/lib/community";
import { allow, clientIp } from "@/lib/rate";
import { json, sameOrigin, withSession } from "@/server/account/http";
import { deps, DOWN, OFF } from "@/server/community/http";
import { share } from "@/server/community/service";

/**
 * GET /api/community?type=&format=&tag=&sort=new|used&page= — shared designs, one page (node trees, no images).
 * POST /api/community — share a design (signed in; the server strips and checks it again).
 */
export async function GET(req: NextRequest) {
  const d = deps();
  if (!d) return json({ error: OFF }, 503);
  try {
    const page = await d.store.list(cleanQuery(req.nextUrl.searchParams), PAGE);
    return Response.json(page, { headers: { "cache-control": "public, max-age=0, s-maxage=30, stale-while-revalidate=120" } });
  } catch {
    return json({ error: DOWN }, 503);
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Share from lumeo.technology." }, 403);
  if (!allow(`community-share:${clientIp(req.headers)}`, 10, 3_600_000)) return json({ error: "Too many shares from here. Try again in an hour." }, 429);
  const raw = await req.text();
  if (raw.length > 200_000) return json({ error: "That design is too large to share." }, 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ error: "body must be JSON" }, 400); }
  const d = deps();
  if (!d) return json({ error: OFF }, 503);
  try {
    const s = await withSession(req);
    if (!s?.session) return json({ error: "Sign in with your wallet to share." }, 401);
    const r = await share(body, s.session.accountId, d);
    return r.ok ? json({ design: r.design }, 201) : json({ error: r.error }, r.status);
  } catch {
    return json({ error: DOWN }, 503);
  }
}
