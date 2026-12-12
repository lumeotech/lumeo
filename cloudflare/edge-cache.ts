// Cloudflare runs the Worker before its own cache, so `s-maxage` alone still costs a full run per visitor. On Workers
// Free a run gets 10 ms of CPU, and the answers below went over it when many people asked at once (503, error 1102).
// They are the same for everyone, so the first run per location is kept:
// - the Chain Hub's directory and logos, for as long as their s-maxage says;
// - a proof page (/p/<tx>), until the next deploy: a mined transaction never changes, but the page names this build's files.
const SHARED = /^\/api\/chain-hub(?:\/0x[0-9a-f]{40}\/logo)?$/;
const PROOF = /^\/p\/0x[0-9a-f]{64}$/;
// The page answers 200 for an error or the rate limit too; only one that shows a figure has data-final. The title must be
// in <head>: Next may stream it later to a browser, and the kept copy also goes to link previews, which read only <head>.
const FINAL = /<title>Proof: .*<\/head>.* data-final="true"/s;

type Ctx = { waitUntil(p: Promise<unknown>): void };
type EdgeCache = { match(key: string): Promise<Response | undefined>; put(key: string, res: Response): Promise<void> };

export async function withEdgeCache(request: Request, ctx: Ctx, cache: EdgeCache, buildId: string, run: () => Promise<Response>): Promise<Response> {
  const url = new URL(request.url);
  // Only the document: the router asks the same address for its own data (RSC), which depends on the page it comes from.
  // Not with a query either, because Next writes it into the page.
  const proof = PROOF.test(url.pathname) && !url.search && !request.headers.has("rsc");
  if (request.method !== "GET" || !(proof || SHARED.test(url.pathname))) return run();
  const key = url.origin + url.pathname + (proof ? `?build=${buildId}` : ""); // the API routes read no query
  const hit = await cache.match(key).catch(() => undefined);
  if (hit) {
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
