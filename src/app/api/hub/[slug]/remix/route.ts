import { NextResponse } from "next/server";
import { SLUG } from "@/lib/hub";
import { wall } from "@/server/hub/remix";
import { hubStores } from "@/server/hub/store";

/** GET /api/hub/<slug>/remix — the Hub's approved community posts, newest first (images load from their own address). */
export const maxDuration = 10;

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const headers = { "access-control-allow-origin": "*" };
  if (!SLUG.test(slug)) return NextResponse.json({ error: "No Hub with that name." }, { status: 404, headers });
  const stores = hubStores();
  if (!stores) return NextResponse.json({ error: "Hubs are not switched on here yet." }, { status: 503, headers });
  try {
    const remixes = await wall(slug, { ...stores, events: async () => [] });
    return NextResponse.json({ remixes }, { headers: { ...headers, "cache-control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300" } });
  } catch {
    return NextResponse.json({ error: "Storage is not reachable right now." }, { status: 503, headers });
  }
}
