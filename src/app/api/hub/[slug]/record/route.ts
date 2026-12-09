import { NextResponse } from "next/server";
import { SHOW_SHIPS } from "@/lib/build-record";
import { SLUG } from "@/lib/hub";
import { publicRenders, refreshRecord } from "@/server/hub/record";
import { recordDeps } from "@/server/hub/record-deps";

/**
 * GET /api/hub/<slug>/record — a Hub's Build Record: its ships, newest first, each with its source, and the GPU-node
 * output hash of verified renders. Reads the sources again when they are older than 15 minutes (one reader at a time);
 * the answer is cached at the edge for a minute, so most views read nothing at all.
 */
export const maxDuration = 25;

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const headers = { "access-control-allow-origin": "*" };
  if (!SLUG.test(slug)) return NextResponse.json({ error: "No Hub with that name." }, { status: 404, headers });
  const d = recordDeps();
  if (!d) return NextResponse.json({ error: "Hubs are not switched on here yet." }, { status: 503, headers });
  try {
    const stored = await d.hubs.bySlug(slug);
    if (!stored) return NextResponse.json({ error: "No Hub with that name." }, { status: 404, headers });
    const { keyHash: _k, ...hub } = stored;
    try { await refreshRecord(hub, d); } catch { /* show what is stored */ }
    const [ships, drafts] = await Promise.all([d.store.ships(slug, SHOW_SHIPS), d.store.drafts(slug, 100)]);
    return NextResponse.json(
      { ships, renders: publicRenders(drafts), sources: { repos: hub.record.repos, deployer: hub.record.deployer }, hey: hub.record.hey },
      { headers: { ...headers, "cache-control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300" } },
    );
  } catch {
    return NextResponse.json({ error: "Storage is not reachable right now." }, { status: 503, headers });
  }
}
