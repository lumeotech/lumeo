import { NextResponse } from "next/server";
import { VAULT_ENV } from "@/server/vault/chain";
import { vaultRecord } from "@/server/vault/store";

/**
 * GET /api/vault: the public record of the LumeoVault payouts, so anyone can recompute them with src/lib/vault.ts:
 * every signed rule (message + signature), and for each recent epoch the indexed block range, the qualifying rows,
 * the split (budget, minimum, multiplier, whitelist, amounts) and the transaction. Not linked from the site.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  if (!VAULT_ENV.vault) return NextResponse.json({ error: "not found" }, { status: 404 });
  const record = await vaultRecord();
  return NextResponse.json({ vault: VAULT_ENV.vault, ...record }, { headers: { "cache-control": "public, max-age=60" } });
}
