import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

/**
 * GET or POST /api/vault/tick with "Authorization: Bearer <CRON_SECRET>": one tick of the LumeoVault distributor (anything else gets 404)
 * (src/server/vault/runner.ts). Called by the Cron Trigger (cloudflare/cron.ts) every 30 minutes. Does nothing until
 * VAULT_ADDRESS is set. `more: true` means calls ran out (or the RPC was busy) and the next tick carries on. The vault modules (viem, the
 * store) load only once both settings are present, so an unconfigured tick stays cheap.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Workers Free allows 50 outgoing calls per request; keep a few for the response and logging. */
const CALL_LIMIT = Number(process.env.VAULT_CALL_LIMIT || "45");

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

async function tick(req: NextRequest) {
  // Same 404 as the other vault routes, so a caller without the secret learns nothing about the vault.
  if (!authorized(req)) return json({ error: "not found" }, 404);
  if (!process.env.VAULT_ADDRESS) return json({ skipped: "VAULT_ADDRESS not set" });
  if (!process.env.LUMEO_START_BLOCK) return json({ error: "LUMEO_START_BLOCK not set" }, 500);
  const [{ vaultChain, nvdaVault, VAULT_ENV }, { Meter, runTick }, { vaultStore }] = await Promise.all([
    import("@/server/vault/chain"),
    import("@/server/vault/runner"),
    import("@/server/vault/store"),
  ]);
  const meter = new Meter(CALL_LIMIT);
  const nvda = nvdaVault(meter);
  const result = await runTick({
    chain: vaultChain(meter),
    nvda: nvda && { vault: nvda, firstEpoch: VAULT_ENV.nvdaFirstEpoch, whitelistBps: VAULT_ENV.nvdaWhitelistBps },
    store: vaultStore(meter),
    meter,
    now: Math.floor(Date.now() / 1000),
    startBlock: BigInt(process.env.LUMEO_START_BLOCK),
    payoutOff: VAULT_ENV.payoutOff,
  });
  if (result.error) console.error(`[vault] epoch ${result.epoch}: ${result.error}`);
  return json({ ...result, calls: meter.used }, result.error && !result.more ? 500 : 200);
}

export const GET = tick;
export const POST = tick;
