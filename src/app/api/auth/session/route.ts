import type { NextRequest } from "next/server";
import { json, withSession } from "@/server/account/http";

/** GET /api/auth/session — who is signed in on this browser: the wallet address, or null. Never a balance. */
export async function GET(req: NextRequest) {
  try {
    const s = await withSession(req);
    if (!s) return json({ wallet: null, accounts: false });
    return json({ wallet: s.session?.wallet ?? null, accounts: true });
  } catch {
    return json({ wallet: null, accounts: true, error: "Storage is not reachable right now." }, 503);
  }
}
