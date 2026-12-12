// Cloudflare runs the Worker before its own cache, so `s-maxage` alone still costs a full run per visitor. On Workers
// Free a run gets 10 ms of CPU, and the Chain Hub's directory and logos went over it when many people asked at once (503).
// These two answers are the same for everyone, so the first run per location is kept for as long as its s-maxage says.
const SHARED = /^\/api\/chain-hub(?:\/0x[0-9a-f]{40}\/logo)?$/;

type Ctx = { waitUntil(p: Promise<unknown>): void };
type EdgeCache = { match(key: string): Promise<Response | undefined>; put(key: string, res: Response): Promise<void> };

export async function withEdgeCache(request: Request, ctx: Ctx, cache: EdgeCache, run: () => Promise<Response>): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== "GET" || !SHARED.test(url.pathname)) return run();
  const key = url.origin + url.pathname; // without the query, which neither route reads
  const hit = await cache.match(key).catch(() => undefined);
  if (hit) return hit;
  const res = await run();
  if (res.ok) ctx.waitUntil(cache.put(key, res.clone()).catch(() => { /* not kept: the next visitor runs it again */ }));
  return res;
}
