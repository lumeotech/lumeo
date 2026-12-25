import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { json } from "@/server/account/http";

/**
 * POST /api/pixels/settle with "Authorization: Bearer <CRON_SECRET>": credits ended hours of Pixel share drawings in
 * $LUMEO (src/server/pixel-rewards/run.ts). Anything else gets 404, so nobody learns of the job from outside.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return json({ error: "not found" }, 404);
  const [{ rewardChain }, { rewardStore }, { payTick, ROUNDS }] = await Promise.all([import("@/server/pixel-rewards/chain"), import("@/server/pixel-rewards/store"), import("@/server/pixel-rewards/run")]);
  const chain = rewardChain(), store = rewardStore();
  if (!chain || !store) return json({ skipped: "off" });
  try {
    const rounds = await payTick(chain, store, Math.floor(Date.now() / 1000));
    return json({ rounds, more: rounds.length >= ROUNDS });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message.slice(0, 300) : "failed" }, 500);
  }
}
