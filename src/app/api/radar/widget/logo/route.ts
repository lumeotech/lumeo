import { radarStore } from "@/server/radar/store";

/**
 * GET /api/radar/widget/logo?t=<launch contract> — that launch's logo as a small PNG, for the browser extension: X's page
 * policy only lets images in as data addresses, so the extension fetches this and inlines it. Only the logo a launch
 * listed is ever fetched, never an address from the request.
 */
export const maxDuration = 10;
const HEAD = { "access-control-allow-origin": "*", "cache-control": "public, max-age=86400, s-maxage=86400" };
// shortcut: wsrv.nl resizes the logo (the radar's own checks already rely on it); move to a Cloudflare Images binding if it goes away.
const small = (u: string) => `https://wsrv.nl/?url=${encodeURIComponent(u)}&w=96&h=96&fit=cover&output=png`;

export async function GET(req: Request) {
  const t = (new URL(req.url).searchParams.get("t") ?? "").toLowerCase(), none = new Response(null, { status: 404, headers: HEAD });
  const store = radarStore();
  if (!/^0x[0-9a-f]{40}$/.test(t) || !store) return none;
  try {
    const logo = (await store.byTokens([t]))[0]?.logo;
    const r = logo ? await fetch(small(logo), { signal: AbortSignal.timeout(8000) }) : null;
    const bytes = r?.ok && r.headers.get("content-type")?.startsWith("image/") ? await r.arrayBuffer() : null;
    return bytes && bytes.byteLength < 200_000 ? new Response(bytes, { headers: { ...HEAD, "content-type": "image/png" } }) : none;
  } catch {
    return none;
  }
}
