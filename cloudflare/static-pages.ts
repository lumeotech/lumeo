// The pages that are the same for everyone until the next deploy (home, docs, studio and so on) are sent straight from
// the static assets. Through the app server each visit started Next and parsed the page's whole cache entry (837 KB for
// the home page), which went over the 10 ms of CPU a run gets on Workers Free: error 1102. The list and the files come
// from scripts/static-pages.mjs. Anything not certain returns null and goes to the app server as before.
export type Pages = Record<string, { headers: Record<string, string>; segments: string[] }>;
type Assets = { fetch(url: string): Promise<Response> };

const VARY = "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch";

export async function staticPage(request: Request, pages: Pages, assets: Assets | undefined): Promise<Response | null> {
  if (!assets || (request.method !== "GET" && request.method !== "HEAD")) return null;
  const url = new URL(request.url);
  // www is redirected to the bare domain by the app server (next.config.ts).
  if (url.hostname.startsWith("www.") || !Object.hasOwn(pages, url.pathname)) return null;
  const page = pages[url.pathname];
  const rsc = request.headers.get("rsc") === "1";
  const segment = rsc ? request.headers.get("next-router-segment-prefetch") : null;
  if (segment && !page.segments.includes(segment)) return null;

  const dir = `/_pages${url.pathname === "/" ? "/index" : url.pathname}/`;
  const file = await assets.fetch(url.origin + dir + (segment ? `segments${segment}.txt` : rsc ? "rsc.txt" : "html.txt")).catch(() => null);
  if (file?.status !== 200) return null;

  const headers = new Headers(page.headers);
  headers.set("content-type", rsc ? "text/x-component" : "text/html; charset=utf-8");
  headers.set("cache-control", "s-maxage=31536000");
  headers.set("vary", VARY);
  headers.set("x-nextjs-cache", "HIT");
  if (segment) { headers.set("x-nextjs-postponed", "2"); headers.delete("x-nextjs-stale-time"); }
  return new Response(request.method === "HEAD" ? null : file.body, { headers });
}
