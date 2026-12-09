import { approvedImage } from "@/server/hub/remix";
import { hubStores } from "@/server/hub/store";

/** GET /api/hub/remix/<id>/image — an approved remix's background image. Pending images are never served here. */
export const maxDuration = 10;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const stores = hubStores();
  if (!stores) return new Response("Hubs are not switched on here yet.", { status: 503 });
  try {
    const img = await approvedImage(id, { ...stores, events: async () => [] });
    if (!img) return new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=60" } });
    return new Response(img.bytes as BodyInit, { headers: { "content-type": img.type, "cache-control": "public, max-age=3600, s-maxage=3600", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" } });
  } catch {
    return new Response("Storage is not reachable right now.", { status: 503 });
  }
}
