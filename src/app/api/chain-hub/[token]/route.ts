import { NextResponse } from "next/server";
import { isToken, isTokenizedAsset, publicProject } from "@/lib/chain-hub";
import { chainStore } from "@/server/chain-hub/store";

/** GET /api/chain-hub/<token> — a Robinhood Chain project page's data, public and read-only (never its key hash). */
export const maxDuration = 10;

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const token = (await ctx.params).token.toLowerCase();
  const none = () => NextResponse.json({ error: "No page for that token." }, { status: 404, headers: { "cache-control": "public, max-age=30" } });
  if (!isToken(token)) return none();
  const store = chainStore();
  if (!store) return NextResponse.json({ error: "The Robinhood Chain Hub is not switched on here yet." }, { status: 503 });
  try {
    const p = await store.project(token);
    if (!p || p.status === "removed" || isTokenizedAsset(p.name, p.links)) return none();
    return NextResponse.json({ project: publicProject(p) }, { headers: { "cache-control": "public, max-age=15, s-maxage=15, stale-while-revalidate=120" } });
  } catch {
    return NextResponse.json({ error: "Storage is not reachable right now." }, { status: 503 });
  }
}
