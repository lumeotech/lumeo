import { NextResponse } from "next/server";
import { untilNextRun } from "@/lib/cron";
import { mapOrder } from "@/lib/map";
import { chainMapList } from "@/server/chain-hub/store";
import { mapReads } from "@/server/hub/store";

/**
 * GET /api/map — every Hub as the map draws it: official Hubs (slug, verified domain) and the listed Robinhood Chain Hub
 * pages (token, claimed or not), with name, kit colors, the logo's shape and how much is filled in. Nothing a Hub page
 * does not already show, and no market figures; logos come from the Hub and Chain Hub logo routes. Plain selects only.
 * The same for everyone, so the edge keeps it (cloudflare/edge-cache.ts).
 */
export const maxDuration = 10;

export async function GET() {
  const headers = { "access-control-allow-origin": "*" };
  const reads = mapReads(), chain = chainMapList();
  if (!reads && !chain) return NextResponse.json({ error: "Hubs are not switched on here yet." }, { status: 503, headers });
  try {
    const [hubs, rows] = await Promise.all([reads?.list() ?? [], chain ?? []]);
    return NextResponse.json({ hubs: mapOrder(hubs, rows) }, { headers: { ...headers, "cache-control": `public, max-age=60, s-maxage=${untilNextRun()}` } });
  } catch {
    return NextResponse.json({ error: "Storage is not reachable right now." }, { status: 503, headers });
  }
}
