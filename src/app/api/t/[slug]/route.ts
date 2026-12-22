import { logoBox, renderTerm, termColor, termWidth } from "@/lib/term";
import { logoImage } from "@/lib/term-image";
import { findTermBrand } from "@/server/term";

/**
 * GET /t/<slug> from a terminal or a script (next.config.ts sends everything but a browser page load here): the brand
 * as text. Truecolor half blocks for curl, Wget, HTTPie, xh and PowerShell, plain text for anyone else; ?color=1 or 0
 * decides, ?w=40|80|120 sets the width. The same for everyone, so the edge keeps a copy per color and width
 * (cloudflare/edge-cache.ts).
 */
export const maxDuration = 10;

const text = (body: string, status: number, cache: string) => new Response(body, {
  status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": cache, "access-control-allow-origin": "*", "x-content-type-options": "nosniff" },
});

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const slug = (await ctx.params).slug.toLowerCase(), url = new URL(req.url);
  const color = termColor(req.headers.get("user-agent"), url.searchParams.get("color")), w = termWidth(url.searchParams.get("w"));
  let found;
  try { found = await findTermBrand(slug); }
  catch { return text("Lumeo cannot reach its storage right now. Try again in a minute.\n", 503, "no-store"); }
  if (!found) return text(`No brand at /t/${slug.slice(0, 42)}.\nTry: curl lumeo.technology/t/lumeo\n`, 404, "public, max-age=60");
  if ("many" in found) {
    return text(`More than one Robinhood Chain Hub page uses that symbol. Pick one by its address:\n\n${found.many.map((p) => `  curl lumeo.technology/t/${p.token}   ${p.name}`).join("\n")}\n`, 300, "public, max-age=300, s-maxage=3600");
  }
  const { logoSrc, ...b } = found.brand;
  const logo = color && logoSrc ? await logoImage(logoSrc, logoBox(w).inner) : null;
  return text(renderTerm({ ...b, logo }, w, color), 200, "public, max-age=300, s-maxage=86400, stale-while-revalidate=86400");
}
