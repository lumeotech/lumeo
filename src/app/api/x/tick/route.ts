import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { xApi } from "@/server/x/api";
import { xConfig } from "@/server/x/oauth";
import { runXTick } from "@/server/x/runner";
import { xStore } from "@/server/x/store";
import { json } from "@/server/x/owner";

/**
 * POST /api/x/tick with "Authorization: Bearer <CRON_SECRET>": one tick of the X scheduler (src/server/x/runner.ts),
 * called by the Cron Trigger in cloudflare/worker.ts every 30 minutes. Posts nothing the owner did not queue.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return json({ error: "unauthorized" }, 401);
  const store = xStore();
  const cfg = xConfig(process.env, req.nextUrl.origin);
  if (!store || Array.isArray(cfg)) return json({ skipped: "X scheduler not set up" });
  const result = await runXTick({ store, api: xApi(cfg), tokenKey: cfg.tokenKey });
  if ("error" in result) console.error(`[x] ${result.itemId}: ${result.error}`);
  return json(result);
}
