import type { NextRequest } from "next/server";
import { json, withSession } from "@/server/account/http";
import { partnerRenders } from "@/server/holders/access";

/** GET /api/partners: the signed-in wallet (null when signed out) and its partner perks; `papa` is its extra free renders a day (0 when none). */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const wallet = (await withSession(req).catch(() => null))?.session?.wallet ?? null;
  return json({ wallet, papa: await partnerRenders(wallet) });
}
