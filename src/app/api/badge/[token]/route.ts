import { isToken, isTokenizedAsset } from "@/lib/chain-hub";
import { chainStore } from "@/server/chain-hub/store";
import { radarStore } from "@/server/radar/store";

/**
 * GET /api/badge/<contract> — a small SVG badge a project can put on its site or README, linked to its Hub page. It is
 * read live: "Claimed" once the team proved the brand, "Official" when the copycat radar saw its own X account or site
 * show the contract, "Unclaimed" otherwise. A token with no page gets "Not on the Hub".
 */
export const maxDuration = 10;

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
// Text width in the 11px system font, close enough for a badge: wide letters count more.
const width = (t: string) => [...t].reduce((w, c) => w + (/[MW@]/.test(c) ? 10 : /[A-Z0-9$]/.test(c) ? 7.6 : /[il.,: ]/.test(c) ? 3.6 : 6.4), 0);

function badge(name: string, state: string, color: string): string {
  const left = `Robinhood Chain Hub${name ? ` · ${name}` : ""}`, lw = Math.round(width(left) + 20), rw = Math.round(width(state) + 20), w = lw + rw;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="22" viewBox="0 0 ${w} 22" role="img" aria-label="${esc(`${left}: ${state}`)}">
<title>${esc(`${left}: ${state}`)}</title>
<clipPath id="r"><rect width="${w}" height="22" rx="11"/></clipPath>
<g clip-path="url(#r)"><rect width="${lw}" height="22" fill="#141211"/><rect x="${lw}" width="${rw}" height="22" fill="${color}"/></g>
<g font-family="-apple-system,Segoe UI,Helvetica,Arial,sans-serif" font-size="11" font-weight="600">
<text x="10" y="15" fill="#F4F1EA">${esc(left)}</text><text x="${lw + 10}" y="15" fill="#0B0A0A">${esc(state)}</text></g></svg>`;
}

const svg = (body: string, maxAge: number, status = 200) => new Response(body, { status, headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": `public, max-age=${maxAge}, s-maxage=${maxAge}`, "access-control-allow-origin": "*", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'" } });

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const token = (await ctx.params).token.toLowerCase().replace(/\.svg$/, "");
  const none = () => svg(badge("", "Not on the Hub", "#A8A29A"), 300, 404);
  const store = chainStore();
  if (!isToken(token) || !store) return none();
  try {
    const p = await store.project(token);
    if (!p || p.status === "removed" || isTokenizedAsset(p.name, p.links)) return none();
    const name = (p.team?.name ?? p.name).slice(0, 40);
    if (p.claim) return svg(badge(name, "Claimed", "#3DDC97"), 300);
    const seen = (await radarStore()?.find(token, 1).catch(() => []))?.[0];
    return seen?.verdict?.call === "official" ? svg(badge(name, "Official, unclaimed", "#9BE7C4"), 300) : svg(badge(name, "Unclaimed", "#FFB627"), 300);
  } catch {
    return svg(badge("", "Not reachable", "#A8A29A"), 60, 503);
  }
}
