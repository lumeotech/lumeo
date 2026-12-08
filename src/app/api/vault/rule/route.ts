import { NextResponse, type NextRequest } from "next/server";
import type { Address, Hex } from "viem";
import { RULE, checkRule, epochAt, ruleMessage } from "@/lib/vault";
import { VAULT_ENV, isVaultAdmin, publicClient, recoverMessageAddress, VAULT_ABI } from "@/server/vault/chain";
import { addRule } from "@/server/vault/store";

/**
 * Stores a signed LumeoVault rule: the holder minimum and the whitelist multiplier, applying from the epoch after the
 * one running (src/lib/vault.ts). Not public (owner decision 2026-12-08): GET is always 404, and
 *   POST /api/vault/rule  {multiplier, minLumeo, fromEpoch, issuedAt, signature}
 * answers only when the line is signed (EIP-191) by a LumeoVault admin. Anyone else gets the same 404, before any rule
 * check runs, so the route says nothing about the vault or its rules. The local vault console builds and signs the line.
 */
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
const notFound = () => json({ error: "not found" }, 404);

// genesis is immutable: read it once per isolate, not on every request.
let genesis: Promise<bigint> | null = null;
async function currentEpoch() {
  genesis ??= publicClient()
    .readContract({ address: VAULT_ENV.vault!, abi: VAULT_ABI, functionName: "genesis" })
    .catch((e) => {
      genesis = null;
      throw e;
    });
  return epochAt(Number(await genesis), Math.floor(Date.now() / 1000));
}

export function GET() {
  return notFound();
}

const whole = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);

export async function POST(req: NextRequest) {
  if (!VAULT_ENV.vault) return notFound();
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return notFound();
  }
  const { multiplier, minLumeo, fromEpoch, issuedAt, signature } = body;
  if (!whole(multiplier) || !whole(minLumeo) || !whole(fromEpoch)) return notFound();
  if (typeof issuedAt !== "string" || Number.isNaN(Date.parse(issuedAt))) return notFound();
  if (typeof signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(signature)) return notFound();

  const message = ruleMessage(multiplier, fromEpoch, issuedAt, minLumeo);
  let signer: Address;
  try {
    signer = await recoverMessageAddress({ message, signature: signature as Hex });
  } catch {
    return notFound();
  }
  if (!(await isVaultAdmin(signer))) return notFound();

  // Only the admin gets past this point, so the rule checks may explain themselves.
  const age = Date.now() / 1000 - Date.parse(issuedAt) / 1000;
  if (age > RULE.signatureTtlSeconds || age < -60) return json({ error: "this signature has expired: sign again" }, 400);
  const rule = { multiplier, minLumeo, fromEpoch };
  const problem = checkRule(rule, await currentEpoch());
  if (problem) return json({ error: problem }, 400);
  const stored = await addRule({ ...rule, issuedAt, signer, message, signature });
  return json({ ok: true, stored, ...rule, signer, message });
}
