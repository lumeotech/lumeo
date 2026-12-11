import type { NextRequest } from "next/server";
import { json, withSession } from "@/server/account/http";
import { deps, DOWN, OFF } from "@/server/community/http";
import { isAdmin } from "@/server/community/service";

/** GET /api/community/admin — for the owner only: hidden and reported designs. Anyone else gets {admin: false}. */
export async function GET(req: NextRequest) {
  const d = deps();
  if (!d) return json({ error: OFF }, 503);
  try {
    const s = await withSession(req);
    if (!isAdmin(s?.session?.wallet)) return json({ admin: false, items: [] });
    return json({ admin: true, items: await d.store.moderation() });
  } catch {
    return json({ error: DOWN }, 503);
  }
}
