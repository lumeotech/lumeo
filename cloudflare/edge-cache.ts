// Cloudflare runs the Worker before its own cache, so `s-maxage` alone still costs a full run per visitor. On Workers
// Free a run gets 10 ms of CPU, and the answers below went over it when many people asked at once (503, error 1102).
// They are the same for everyone, so the first run per location is kept:
// - the Chain Hub's directory and logos, for as long as their s-maxage says;
// - the radar's API (/api/radar, /check, /feed, /widget), until the cron's next run, one copy per query: bots poll these,
//   and each run of them wakes the database, which has to sleep most of the day (src/lib/cron.ts);
// - a proof page (/p/<tx>), until the next deploy: a mined transaction never changes, but the page names this build's files.
// - the map's list of Hubs and their logos (/api/map, /api/hub/<slug>/logo), the same way;
// - a brand in the terminal (/t/<slug> asked by curl or a script, not a browser page), one copy per color and width.
const SHARED = /^\/api\/(?:chain-hub(?:\/0x[0-9a-f]{40}\/logo)?|map|hub\/[a-z0-9-]{3,32}\/logo)$/;
const RADAR = /^\/api\/radar(?:\/(?:check|feed|widget))?$/;
const PROOF = /^\/p\/0x[0-9a-f]{64}$/;
// The page answers 200 for an error or the rate limit too; only one that shows a figure has data-final. The title must be
// in <head>: Next may stream it later to a browser, and the kept copy also goes to link previews, which read only <head>.
const FINAL = /<title>Proof: .*<\/head>.* data-final="true"/s;

import { termKey } from "../src/lib/term.ts";

type Ctx = { waitUntil(p: Promise<unknown>): void };
type EdgeCache = { match(key: string): Promise<Response | undefined>; put(key: string, res: Response): Promise<void> };

export async function withEdgeCache(request: Request, ctx: Ctx, cache: EdgeCache, buildId: string, run: () => Promise<Response>): Promise<Response> {
  const url = new URL(request.url);
  // Only the document: the router asks the same address for its own data (RSC), which depends on the page it comes from.
  // Not with a query either, because Next writes it into the page.
  const proof = PROOF.test(url.pathname) && !url.search && !request.headers.has("rsc");
  const radar = RADAR.test(url.pathname) && url.search.length <= 600;
  const term = request.method === "GET" ? termKey(url, request.headers) : null;
  if (request.method !== "GET" || !(proof || radar || term || SHARED.test(url.pathname))) return run();
  // The directory's routes read no query; the radar's answer depends on it, so its parameters are part of the key, in a fixed order.
  const key = term ?? url.origin + url.pathname + (proof ? `?build=${buildId}` : radar ? `?${[...url.searchParams].sort(([a, x], [b, y]) => (a + x < b + y ? -1 : 1)).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&")}` : "");
  const hit = await cache.match(key).catch(() => undefined);
  if (hit) {
    const tag = hit.headers.get("etag");
    // A poller that already has this copy gets the short answer.
    if (radar && tag && request.headers.get("if-none-match")?.split(",").some((t) => t.trim() === tag)) return new Response(null, { status: 304, headers: { etag: tag, "cache-control": hit.headers.get("x-own-cache-control") ?? "", "access-control-allow-origin": "*", "access-control-expose-headers": "etag, retry-after" } });
    // Cloudflare raises max-age to 4 hours on what it returns from the cache, so browsers get the route's own header back.
    const res = new Response(hit.body, hit), own = res.headers.get("x-own-cache-control");
    if (own) res.headers.set("cache-control", own);
    res.headers.delete("x-own-cache-control");
    return res;
  }
  const res = await run();
  if (res.ok) ctx.waitUntil(keep(cache, key, res.clone(), proof).catch(() => { /* not kept: the next visitor runs it again */ }));
  return res;
}

async function keep(cache: EdgeCache, key: string, res: Response, proof: boolean) {
  const body = proof ? await res.text() : res.body;
  if (proof && !FINAL.test(body as string)) return;
  const kept = new Response(body, res);
  kept.headers.set("x-own-cache-control", res.headers.get("cache-control") ?? "");
  if (proof) kept.headers.set("cache-control", "s-maxage=31536000");
  await cache.put(key, kept);
}
