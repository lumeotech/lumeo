import { NextResponse } from "next/server";
import { SLUG } from "@/lib/hub";
import { hubDb } from "@/server/hub/store";

/** GET /api/hub/<slug> — a published Hub, public and read-only (never its key hash). */
export const maxDuration = 10;

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const headers = { "access-control-allow-origin": "*" };
  if (!SLUG.test(slug)) return NextResponse.json({ error: "No Hub with that name." }, { status: 404, headers });
  const store = hubDb();
  if (!store) return NextResponse.json({ error: "Hubs are not switched on here yet." }, { status: 503, headers });
  try {
    const h = await store.bySlug(slug);
    if (!h) return NextResponse.json({ error: "No Hub with that name." }, { status: 404, headers: { ...headers, "cache-control": "public, max-age=30" } });
    const { keyHash: _k, ...hub } = h;
    return NextResponse.json({ hub }, { headers: { ...headers, "cache-control": "public, max-age=60, s-maxage=60, stale-while-revalidate=600" } });
  } catch {
    return NextResponse.json({ error: "Storage is not reachable right now." }, { status: 503, headers });
  }
}
