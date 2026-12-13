import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { alarmTick, proveTick, watch } from "@/server/chain-hub/alarm";
import { patient } from "@/server/chain-hub/patient";
import { discover, draftTick } from "@/server/chain-hub/service";
import { rpcBatch } from "@/server/chain-hub/rpc";
import { chainStore } from "@/server/chain-hub/store";
import { readLink } from "@/server/link-kit";
import { readyBot, telegram } from "@/server/telegram/alarm";

/**
 * GET or POST /api/chain-hub/discover with "Authorization: Bearer <CRON_SECRET>": one tick of the Robinhood Chain Hub
 * (docs/chain-hub-plan.md). Without ?step: scan new pools and a sample of swaps, look pools up on DEX Screener, refresh
 * stale pages. With ?step=kit: read one project's website into its draft kit. With ?step=prove: look where contracts are live; with
 * ?step=alarm: Brand alarm's searches and messages (src/server/chain-hub/alarm.ts). Called by the Cron Trigger
 * (cloudflare/worker.ts), each step its own request. In next dev without CRON_SECRET it runs unauthenticated.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV === "development";
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

async function tick(req: NextRequest) {
  if (!authorized(req)) return json({ error: "unauthorized" }, 401);
  const store = chainStore();
  if (!store) return json({ skipped: "DATABASE_URL not set" });
  try {
    if (req.nextUrl.searchParams.get("step") === "kit") return json({ draft: await draftTick({ store, readLink: (l) => readLink(l) }) });
    if (req.nextUrl.searchParams.get("step") === "prove") return json({ proved: await proveTick({ store, fetch: patient(fetch) }) });
    if (req.nextUrl.searchParams.get("step") === "alarm") {
      const bot = telegram(), name = bot && await readyBot(bot);
      return json({ bot: name, alarm: await alarmTick({ store, fetch: patient(fetch), telegram: bot }) });
    }
    // Brand alarm failing must not fail discovery: what it missed is searched by name later.
    const seen = async (tokens: Parameters<typeof watch>[1]) => { await watch(store, tokens, new Date()).catch((e) => console.error(`[brand-alarm] ${e instanceof Error ? e.message : String(e)}`)); };
    return json(await discover({ store, rpc: rpcBatch, fetch: patient(fetch), seen }));
  } catch (e) {
    console.error(`[chain-hub] ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: e instanceof Error ? e.message.slice(0, 200) : "tick failed" }, 500);
  }
}

export const GET = tick;
export const POST = tick;
