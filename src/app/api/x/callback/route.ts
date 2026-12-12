import { NextResponse, type NextRequest } from "next/server";
import { apiOf, ctx, isOwner } from "@/server/x/owner";
import { callback, isFail } from "@/server/x/service";

/**
 * GET /api/x/callback: X sends the owner back here after sign-in. Two gates: the owner's session (its cookie is
 * SameSite=Lax, so it comes along on X's redirect) and the OAuth state, which only the owner's page hands out (one
 * use, 10 minutes).
 */
export const dynamic = "force-dynamic";

const back = (req: NextRequest, q: Record<string, string>) => {
  const u = new URL("/x", req.nextUrl.origin);
  u.search = new URLSearchParams(q).toString();
  return NextResponse.redirect(u, { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
};

export async function GET(req: NextRequest) {
  const c = ctx(req);
  if (!c?.cfg || !(await isOwner(req))) return NextResponse.json({ error: "not found" }, { status: 404 });
  try {
    const out = await callback(c.store, apiOf(c.cfg), c.cfg, req.nextUrl.searchParams, Date.now());
    if (isFail(out)) return out.status === 403 ? NextResponse.json({ error: "not found" }, { status: 404 }) : back(req, { x: "error", why: out.error });
    return back(req, { x: "connected", as: out.username });
  } catch (e) {
    return back(req, { x: "error", why: (e as Error).message.slice(0, 200) });
  }
}
