import type { NextRequest } from "next/server";
import { json, withSession } from "@/server/account/http";
import { partnerRenders } from "@/server/holders/access";

/** GET /api/partners: the signed-in wallet's partner perks; `papa` is its extra free renders a day (0 when none). */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return json({ papa: await partnerRenders((await withSession(req).catch(() => null))?.session?.wallet) });
}
