import type { NextRequest } from "next/server";
import { json, withSession } from "@/server/account/http";
import { pointStore } from "@/server/points/store";

/** GET /api/points — the 50 wallets that helped most, and the signed-in wallet's own points. */
export async function GET(req: NextRequest) {
  const store = pointStore();
  if (!store) return json({ error: "Points are not switched on here yet." }, 503);
  try {
    const wallet = (await withSession(req).catch(() => null))?.session?.wallet ?? null;
    const [board, mine] = await Promise.all([store.board(50), wallet ? store.of(wallet) : null]);
    return json({ board, mine, wallet });
  } catch { return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503); }
}
