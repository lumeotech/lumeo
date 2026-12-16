import type { NextRequest } from "next/server";
import { json, withSession } from "@/server/account/http";
import { pixelStore } from "@/server/pixels/store";

/** GET /api/pixels/mine: the signed-in wallet's record of the pictures its browser drew (the newest 100, and the count). */
export async function GET(req: NextRequest) {
  const store = pixelStore();
  if (!store) return json({ error: "Pixel share is not switched on here yet." }, 503);
  try {
    const wallet = (await withSession(req).catch(() => null))?.session?.wallet;
    if (!wallet) return json({ error: "Sign in first." }, 401);
    return json({ wallet, ...(await store.mine(wallet, 100)) });
  } catch { return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503); }
}
