import { LOGO_MAX, pickLogo } from "@/lib/radar-card";
import { radarStore } from "@/server/radar/store";

/**
 * GET /api/radar/widget/logo?t=<launch contract> — that launch's logo as a small image, for the browser extension: X's page
 * policy only lets images in as data addresses, so the extension fetches this and inlines it. Only the logo a launch
 * listed is ever fetched, never an address from the request. Served as a resized PNG when the image proxy can make one,
 * else as the logo itself (PNG, JPEG, GIF, WebP or AVIF up to 200 KB; never SVG).
 */
export const maxDuration = 10;
const HEAD = { "access-control-allow-origin": "*", "cache-control": "public, max-age=86400, s-maxage=86400", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" };
// shortcut: wsrv.nl resizes the logo (the radar's own checks already rely on it); move to a Cloudflare Images binding if it goes away.
const small = (u: string) => `https://wsrv.nl/?url=${encodeURIComponent(u)}&w=96&h=96&fit=cover&output=png`;

/** The body, read at most LOGO_MAX bytes; null when the answer is not ok or longer. */
async function get(url: string): Promise<{ type: string | null; bytes: Uint8Array<ArrayBuffer> } | null> {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: "follow" }).catch(() => null);
  if (!r?.ok || !r.body) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (const reader = r.body.getReader(); ;) {
    const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
    if (done) break;
    size += value!.byteLength;
    if (size > LOGO_MAX) { await reader.cancel().catch(() => {}); return null; }
    parts.push(value!);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { bytes.set(p, at); at += p.byteLength; }
  return { type: r.headers.get("content-type"), bytes };
}

export async function GET(req: Request) {
  const t = (new URL(req.url).searchParams.get("t") ?? "").toLowerCase(), none = new Response(null, { status: 404, headers: HEAD });
  const store = radarStore();
  if (!/^0x[0-9a-f]{40}$/.test(t) || !store) return none;
  try {
    const logo = (await store.byTokens([t]))[0]?.logo;
    if (!logo) return none;
    const info = (g: { type: string | null; bytes: Uint8Array<ArrayBuffer> } | null) => g && { type: g.type, size: g.bytes.length };
    const resized = await get(small(logo));
    // Only when the proxy gave nothing usable is the logo fetched itself.
    const direct = pickLogo(info(resized), null) ? null : await get(logo);
    const which = pickLogo(info(resized), info(direct)), got = which === "resized" ? resized : which === "original" ? direct : null;
    if (!got) return none;
    return new Response(got.bytes, { headers: { ...HEAD, "content-type": got.type!.split(";")[0].trim().toLowerCase() } });
  } catch {
    return none;
  }
}
