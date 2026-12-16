import { NextResponse } from "next/server";
import { isToken, isTokenizedAsset, pageRepo, publicProject } from "@/lib/chain-hub";
import { pushesOf } from "@/server/chain-hub/push";
import { chainStore } from "@/server/chain-hub/store";
import { radarStore } from "@/server/radar/store";

/** GET /api/chain-hub/<token> — a Robinhood Chain project page's data and the tokens that use its name and where each contract is live, public and read-only (never its key hash or its alarm's address). */
export const maxDuration = 10;

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const token = (await ctx.params).token.toLowerCase();
  const none = () => NextResponse.json({ error: "No page for that token." }, { status: 404, headers: { "cache-control": "public, max-age=30" } });
  if (!isToken(token)) return none();
  const store = chainStore();
  if (!store) return NextResponse.json({ error: "The Robinhood Chain Hub is not switched on here yet." }, { status: 503 });
  try {
    const [p, alikes, live, checked] = await Promise.all([store.project(token), store.alikesOf(token, 50).catch(() => []), store.brandLive(token).catch(() => null), radarStore()?.find(token, 1).catch(() => []) ?? []]);
    // Only an Official call goes on the page: the other calls are about other launches, and the radar shows those itself.
    const c = checked[0], radar = c?.verdict?.call === "official" ? { text: c.verdict.text, checkedAt: c.checkedAt } : null;
    if (!p || p.status === "removed" || isTokenizedAsset(p.name, p.links)) return none();
    return NextResponse.json({ project: publicProject(p), alikes, live, radar, pushes: await pushesOf(store, token, pageRepo(p)).catch(() => []) }, { headers: { "cache-control": "public, max-age=15, s-maxage=15, stale-while-revalidate=120" } });
  } catch {
    return NextResponse.json({ error: "Storage is not reachable right now." }, { status: 503 });
  }
}
