import { draftLogos, isToken, isTokenizedAsset } from "@/lib/chain-hub";
import { chainStore } from "@/server/chain-hub/store";

/**
 * GET /api/chain-hub/<token>/logo — the logo a page shows (the team's, else the first one read from its site), as an
 * image, for the directory. SVGs are served under a CSP that runs nothing, even when opened directly.
 */
export const maxDuration = 10;

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const token = (await ctx.params).token.toLowerCase();
  const store = isToken(token) ? chainStore() : null;
  const p = store ? await store.project(token).catch(() => null) : null;
  const src = p && p.status !== "removed" && !isTokenizedAsset(p.name, p.links) ? p.team?.kit.logo.src ?? (p.draft?.ok ? draftLogos(p.draft.logos)[0]?.src : undefined) : undefined;
  const m = src ? /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/.exec(src) : null;
  if (!m) return new Response("no logo", { status: 404, headers: { "cache-control": "public, max-age=300" } });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: {
      "content-type": m[1], "cache-control": "public, max-age=3600, s-maxage=3600", "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
