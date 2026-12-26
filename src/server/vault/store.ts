import "server-only";
import { LAUNCH_RULE } from "../../lib/vault.ts";
import { d1 } from "../d1/index.ts";
import { addRuleOn, recordOn, vaultOn, type SignedRule } from "../d1/vault.ts";
import type { Meter } from "./runner.ts";

/** The LumeoVault distributor's store: Cloudflare D1 (db/d1), so a payout does not wait for Neon. */
function vaultDb() {
  const db = d1();
  if (!db) throw new Error("the D1 database is not bound");
  return db;
}

export const vaultStore = (meter: Meter) => vaultOn(vaultDb(), meter);
export const addRule = (r: SignedRule) => addRuleOn(vaultDb(), r);
/** Public record: the signed rules and the latest epochs (newest first), for anyone to recompute a payout. */
export const vaultRecord = async (limit = 28) => ({ launchRule: { minLumeo: LAUNCH_RULE.minLumeo, multiplier: LAUNCH_RULE.multiplier }, ...(await recordOn(vaultDb(), limit)) });
