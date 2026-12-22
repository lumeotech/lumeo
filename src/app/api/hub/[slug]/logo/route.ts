import { SLUG } from "@/lib/hub";
import { mapReads } from "@/server/hub/store";

/**
 * GET /api/hub/<slug>/logo — a published Hub's logo as an image (for the map). SVGs are served under a CSP that runs
 * nothing, even when opened directly; the Hub's own checks (logoProblem) already refused scripts.
 */
export const maxDuration = 10;

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const src = SLUG.test(slug) ? await mapReads()?.logo(slug).catch(() => null) : null;
  const m = src ? /^data:(image\/(?:png|svg\+xml));base64,(.+)$/.exec(src) : null;
  if (!m) return new Response("no logo", { status: 404, headers: { "cache-control": "public, max-age=60" } });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: {
      "content-type": m[1], "cache-control": "public, max-age=600, s-maxage=600", "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
