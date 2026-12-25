import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { alarmTick, proveTick, watch } from "@/server/chain-hub/alarm";
import { patient } from "@/server/chain-hub/patient";
import { pushTick } from "@/server/chain-hub/push";
import { discover, draftTick, moreToDiscover } from "@/server/chain-hub/service";
import { rpcBatch } from "@/server/chain-hub/rpc";
import { chainStore } from "@/server/chain-hub/store";
import { readLink } from "@/server/link-kit";
import { readyBot, say, telegram } from "@/server/telegram/alarm";
import type { ChainStore } from "@/server/chain-hub/service";
import { radarStore } from "@/server/radar/store";
import { radarTick } from "@/server/radar/service";

/**
 * GET or POST /api/chain-hub/discover with "Authorization: Bearer <CRON_SECRET>": one tick of the Robinhood Chain Hub
 * (docs/chain-hub-plan.md). Without ?step: scan new pools and a sample of swaps, look pools up on DEX Screener, refresh
 * stale pages. With ?step=kit: read one project's website into its draft kit. With ?step=prove: look where contracts are live; with
 * ?step=alarm: Brand alarm's searches and messages (src/server/chain-hub/alarm.ts); with ?step=radar: the copycat radar's check of new Pons launches (src/server/radar/); with ?step=push: new pushes on
 * claimed pages (src/server/chain-hub/push.ts). Called by the Cron Trigger
 * (cloudflare/cron.ts), each step its own request; `more: true` means there is work left, and it asks again. In next dev without CRON_SECRET it runs unauthenticated.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

/** Sends a line to a brand's Telegram group, when its team connected Brand alarm and the bot is on. */
const tellBrand = (store: ChainStore) => {
  const bot = telegram();
  return bot ? async (brand: string, text: string) => { const c = (await store.alarmChats()).find((a) => a.token === brand); if (c) await say(bot, c.chat, text); } : undefined;
};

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
    if (req.nextUrl.searchParams.get("step") === "kit") { const draft = await draftTick({ store, readLink: (l) => readLink(l) }); return json({ draft, more: !!draft }); }
    if (req.nextUrl.searchParams.get("step") === "prove") { const proved = await proveTick({ store, fetch: patient(fetch) }); return json({ proved, more: proved > 0 }); }
    if (req.nextUrl.searchParams.get("step") === "alarm") {
      const bot = telegram(), name = bot && await readyBot(bot);
      return json({ bot: name, alarm: await alarmTick({ store, fetch: patient(fetch), telegram: bot }) });
    }
    if (req.nextUrl.searchParams.get("step") === "radar") { const radar = radarStore(); if (!radar) return json({ skipped: "radar storage off" }); const r = await radarTick({ store: radar, chain: store, fetch: patient(fetch), tell: tellBrand(store) }); return json({ radar: r, more: r.checked > 0 }); }
    if (req.nextUrl.searchParams.get("step") === "push") return json({ push: await pushTick({ store, fetch, githubToken: process.env.GITHUB_TOKEN?.trim() || null, telegram: telegram() }) });
    // Brand alarm failing must not fail discovery: what it missed is searched by name later.
    const seen = async (tokens: Parameters<typeof watch>[1]) => { await watch(store, tokens, new Date()).catch((e) => console.error(`[brand-alarm] ${e instanceof Error ? e.message : String(e)}`)); };
    const r = await discover({ store, rpc: rpcBatch, fetch: patient(fetch), seen });
    return json({ ...r, more: moreToDiscover(r) });
  } catch (e) {
    console.error(`[chain-hub] ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: e instanceof Error ? e.message.slice(0, 200) : "tick failed" }, 500);
  }
}

export const GET = tick;
export const POST = tick;
