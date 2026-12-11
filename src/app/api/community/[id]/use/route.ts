import type { NextRequest } from "next/server";
import { allow, clientIp } from "@/lib/rate";
import { json } from "@/server/account/http";
import { deps, DOWN, OFF } from "@/server/community/http";
import { use } from "@/server/community/service";

/** POST /api/community/<id>/use — counts one use (once a day per visitor and design, best effort). */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const d = deps();
  if (!d) return json({ error: OFF }, 503);
  if (!allow(`community-use:${clientIp(req.headers)}:${id}`, 1, 86_400_000)) return json({ ok: true, counted: false });
  try {
    const r = await use(id, d);
    return r.ok ? json({ ok: true, counted: true, uses: r.uses }) : json({ error: r.error }, r.status);
  } catch {
    return json({ error: DOWN }, 503);
  }
}
