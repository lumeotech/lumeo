import type { NextRequest } from "next/server";
import { allow, clientIp } from "@/lib/rate";
import { json, sameOrigin } from "@/server/account/http";
import { libraryStore } from "@/server/pixels/library";

/** GET /api/library/<id>: one library picture (?dl=1 as a download). POST: counts a pick, which steers the brand's next library jobs. */
const ID = /^[0-9a-f-]{36}$/;
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const { id } = await params, store = libraryStore();
  if (!ID.test(id) || !store) return json({ error: "not found" }, 404);
  try {
    const f = await store.file(id);
    if (!f) return json({ error: "not found" }, 404);
    const name = `lumeo-${id.slice(0, 8)}.${f.type === "image/jpeg" ? "jpg" : f.type.split("/")[1]}`;
    return new Response(f.body, { headers: { "content-type": f.type, "cache-control": "public, max-age=31536000, immutable", ...(req.nextUrl.searchParams.get("dl") ? { "content-disposition": `attachment; filename="${name}"` } : {}) } });
  } catch { return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503); }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params, store = libraryStore();
  if (!sameOrigin(req)) return json({ error: "Pick from lumeo.technology." }, 403);
  if (!ID.test(id) || !store) return json({ error: "not found" }, 404);
  if (!allow(`library-pick:${clientIp(req.headers)}:${id}`, 1, 3_600_000)) return json({ ok: true });
  try { await store.pick(id); return json({ ok: true }); } catch { return json({ error: "Storage is not reachable right now." }, 503); }
}
