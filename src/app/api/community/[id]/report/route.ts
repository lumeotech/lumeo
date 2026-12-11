import type { NextRequest } from "next/server";
import { allow, clientIp } from "@/lib/rate";
import { json, sameOrigin } from "@/server/account/http";
import { deps, DOWN, OFF } from "@/server/community/http";
import { report } from "@/server/community/service";

/** POST /api/community/<id>/report — a visitor flags a design; enough reports hide it until the owner looks. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!sameOrigin(req)) return json({ error: "Report from lumeo.technology." }, 403);
  const ip = clientIp(req.headers);
  if (!allow(`community-report:${ip}`, 10, 3_600_000)) return json({ error: "Too many reports from here. Try again later." }, 429);
  if (!allow(`community-report:${ip}:${id}`, 1, 86_400_000)) return json({ ok: true });
  const d = deps();
  if (!d) return json({ error: OFF }, 503);
  try {
    const r = await report(id, d);
    return r.ok ? json({ ok: true }) : json({ error: r.error }, r.status);
  } catch {
    return json({ error: DOWN }, 503);
  }
}
