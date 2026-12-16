import type { NextRequest } from "next/server";
import { allow } from "@/lib/rate";
import { json, sameOrigin, withSession } from "@/server/account/http";
import { claimTx, rewardOf } from "@/server/pixel-rewards/chain";

/**
 * The signed-in wallet's own $LUMEO from Pixel share, and nothing else (no pool, no other wallets).
 * GET: {earned} in wei as a string, or 404 while rewards are off. POST: the claim transaction for its browser wallet,
 * only when there is something to claim.
 */
const off = () => json({ error: "not found" }, 404);
async function own(req: NextRequest) {
  const wallet = (await withSession(req).catch(() => null))?.session?.wallet;
  if (!wallet) return { wallet: null, earned: null };
  return { wallet, earned: await rewardOf(wallet) };
}

export async function GET(req: NextRequest) {
  try {
    const { wallet, earned } = await own(req);
    if (!wallet) return json({ error: "Sign in first." }, 401);
    return earned == null ? off() : json({ earned: earned.toString() });
  } catch { return json({ error: "The chain did not answer. Try again in a minute." }, 503); }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Claim from lumeo.technology." }, 403);
  try {
    const { wallet, earned } = await own(req);
    if (!wallet) return json({ error: "Sign in first." }, 401);
    if (earned == null) return off();
    if (!allow(`earned:${wallet}`, 10, 60_000)) return json({ error: "Too many tries. Wait a minute." }, 429);
    if (earned === 0n) return json({ error: "Nothing to claim yet." }, 409);
    return json({ tx: claimTx(wallet) });
  } catch { return json({ error: "The chain did not answer. Try again in a minute." }, 503); }
}
