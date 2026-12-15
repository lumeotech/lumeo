import type { NextRequest } from "next/server";
import { allow, clientIp } from "@/lib/rate";
import { json, sameOrigin, withSession } from "@/server/account/http";
import { communityStore } from "@/server/community/store";
import { hasAccess } from "@/server/holders/access";
import { pointStore } from "@/server/points/store";
import { judge, nextPair } from "@/server/taste/service";
import { tasteStore } from "@/server/taste/store";

/**
 * GET /api/taste — two community designs to judge (ones the signed-in wallet hasn't judged together yet), and the
 * holders' picks so far. POST /api/taste {winner, loser} — a holder's vote; the first 30 a day earn a point each.
 */
const OFF = "Taste is not switched on here yet.", DOWN = "Storage is not reachable right now. Try again in a minute.";
const walletOf = async (req: NextRequest) => (await withSession(req).catch(() => null))?.session?.wallet ?? null;

export async function GET(req: NextRequest) {
  const store = tasteStore(), community = communityStore();
  if (!store || !community) return json({ error: OFF }, 503);
  if (!allow(`taste:${clientIp(req.headers)}`, 120, 600_000)) return json({ error: "That is a lot of pairs. Try again in a few minutes." }, 429);
  try {
    await community.list({ type: null, format: null, tag: null, sort: "new", page: 0 }, 1); // the gallery's table, with its first designs
    const wallet = await walletOf(req), pair = await nextPair(wallet, store);
    const [designs, top, access] = await Promise.all([pair ? store.designs(pair) : [], store.top(12), hasAccess(wallet)]);
    return json({ pair: designs.length === 2 ? designs : null, top, wallet, access });
  } catch { return json({ error: DOWN }, 503); }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Vote from lumeo.technology." }, 403);
  const store = tasteStore(), points = pointStore();
  if (!store || !points) return json({ error: OFF }, 503);
  try {
    const wallet = await walletOf(req);
    if (!wallet) return json({ error: "Sign in first." }, 401);
    if (!allow(`taste-vote:${wallet}`, 60, 600_000)) return json({ error: "That is fast. Look a little longer at each pair." }, 429);
    const body = (await req.json().catch(() => null)) as { winner?: unknown; loser?: unknown } | null;
    const r = await judge(wallet, body?.winner, body?.loser, { store, access: hasAccess, award: (ref, w, n) => points.add("taste", ref, w, n) });
    return r.ok ? json(r) : json({ error: r.error }, r.status);
  } catch { return json({ error: DOWN }, 503); }
}
