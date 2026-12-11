import type { NextRequest } from "next/server";
import { json, sameOrigin, withSession } from "@/server/account/http";
import { deps, DOWN, OFF } from "@/server/community/http";
import { hide } from "@/server/community/service";

/** POST /api/community/<id>/hide {hidden} — the owner hides or shows a design (a wallet in COMMUNITY_ADMINS). */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!sameOrigin(req)) return json({ error: "Use lumeo.technology." }, 403);
  let body: { hidden?: unknown };
  try { body = await req.json(); } catch { return json({ error: "body must be JSON" }, 400); }
  const d = deps();
  if (!d) return json({ error: OFF }, 503);
  try {
    const s = await withSession(req);
    const r = await hide(id, body.hidden, s?.session?.wallet ?? null, d);
    return r.ok ? json({ ok: true }) : json({ error: r.error }, r.status);
  } catch {
    return json({ error: DOWN }, 503);
  }
}
