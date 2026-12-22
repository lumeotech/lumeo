import { NextResponse } from "next/server";
import { mapReads } from "@/server/hub/store";

/**
 * GET /api/map — every published Hub as the map draws it: slug, name, verified domain, kit colors, the logo's shape and
 * how much of the Hub is filled in. Nothing a Hub page does not already show; logos come from /api/hub/<slug>/logo.
 * The same for everyone, so the edge keeps it (cloudflare/edge-cache.ts).
 */
export const maxDuration = 10;

export async function GET() {
  const headers = { "access-control-allow-origin": "*" };
  const reads = mapReads();
  if (!reads) return NextResponse.json({ error: "Hubs are not switched on here yet." }, { status: 503, headers });
  try {
    return NextResponse.json({ hubs: await reads.list() }, { headers: { ...headers, "cache-control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600" } });
  } catch {
    return NextResponse.json({ error: "Storage is not reachable right now." }, { status: 503, headers });
  }
}
