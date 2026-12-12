import type { NextRequest } from "next/server";
import { POLL } from "@/lib/holders";
import { json, OFF, sameOrigin, withSession } from "@/server/account/http";
import { testWallets, view, vote, type Deps } from "@/server/holders/service";
import { lumeoBalances, voteStore } from "@/server/holders/store";

/**
 * GET /api/holders — the open poll, and for a signed-in wallet its $LUMEO balance, its access and its vote.
 * POST /api/holders {choice} — votes with the signed-in wallet.
 */
const deps = (): Deps | null => { const store = voteStore(); return store && { store, balances: lumeoBalances, poll: POLL, testers: testWallets(process.env.HOLDER_TEST_WALLETS) }; };
const DOWN = "Storage is not reachable right now. Try again in a minute.";

export async function GET(req: NextRequest) {
  const d = deps();
  if (!d) return json({ error: OFF }, 503);
  try { return json(await view((await withSession(req))?.session?.wallet ?? null, d)); } catch { return json({ error: DOWN }, 503); }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Vote from lumeo.technology." }, 403);
  const d = deps();
  if (!d) return json({ error: OFF }, 503);
  try {
    const wallet = (await withSession(req))?.session?.wallet;
    if (!wallet) return json({ error: "Sign in first." }, 401);
    const body = (await req.json().catch(() => null)) as { choice?: unknown } | null;
    const r = await vote(wallet, body?.choice, d);
    return r.ok ? json(await view(wallet, d)) : json({ error: r.error }, r.status);
  } catch { return json({ error: DOWN }, 503); }
}
