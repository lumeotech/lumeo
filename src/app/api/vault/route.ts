import { NextResponse, type NextRequest } from "next/server";
import type { Address, Hex } from "viem";
import { RULE, recordMessage } from "@/lib/vault";
import { VAULT_ENV, isVaultAdmin, recoverMessageAddress } from "@/server/vault/chain";
import { vaultRecord } from "@/server/vault/store";

/**
 * The LumeoVault payout record (signed rules; per epoch the block range, qualifying rows, split and transaction).
 * Not public (owner decision 2026-12-08): GET is always 404, and POST {issuedAt, signature} answers only when a
 * LumeoVault admin signed `recordMessage(vault, issuedAt)` (EIP-191) within the last 10 minutes. The local vault
 * console asks for that signature. Anything else gets the same 404, so the route says nothing about the vault.
 */
export const dynamic = "force-dynamic";

const notFound = () => NextResponse.json({ error: "not found" }, { status: 404, headers: { "cache-control": "no-store" } });

export function GET() {
  return notFound();
}

export async function POST(req: NextRequest) {
  if (!VAULT_ENV.vault) return notFound();
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return notFound();
  }
  const { issuedAt, signature } = body;
  if (typeof issuedAt !== "string" || Number.isNaN(Date.parse(issuedAt))) return notFound();
  if (typeof signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(signature)) return notFound();
  const age = Date.now() / 1000 - Date.parse(issuedAt) / 1000;
  if (age > RULE.signatureTtlSeconds || age < -60) return notFound();
  let signer: Address;
  try {
    signer = await recoverMessageAddress({ message: recordMessage(VAULT_ENV.vault, issuedAt), signature: signature as Hex });
  } catch {
    return notFound();
  }
  if (!(await isVaultAdmin(signer))) return notFound();
  const record = await vaultRecord();
  return NextResponse.json({ vault: VAULT_ENV.vault, ...record }, { headers: { "cache-control": "no-store" } });
}
