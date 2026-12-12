import type { NextRequest } from "next/server";
import { ctx, isOwner, json, notFound } from "@/server/x/owner";
import { isFail, mediaChunk } from "@/server/x/service";

/**
 * POST /api/x/media, raw bytes of one 4 MB chunk, headers x-media-id, x-media-type, x-media-size, x-chunk-index.
 * Owner only. The cron runner sends the chunks on to X's chunked upload when the post goes out.
 */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!(await isOwner(req, true))) return notFound();
  const c = ctx(req);
  if (!c) return json({ error: "The X scheduler needs DATABASE_URL." }, 503);
  const h = req.headers;
  const bytes = new Uint8Array(await req.arrayBuffer());
  const out = await mediaChunk(c.store, {
    id: h.get("x-media-id") ?? "", mime: h.get("x-media-type") ?? "", size: Number(h.get("x-media-size")), index: Number(h.get("x-chunk-index")),
  }, bytes, Date.now());
  return isFail(out) ? json({ error: out.error }, out.status) : json(out);
}
