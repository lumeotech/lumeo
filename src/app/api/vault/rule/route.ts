import { NextResponse, type NextRequest } from "next/server";
import type { Address, Hex } from "viem";
import { RULE, checkRule, epochAt, ruleMessage } from "@/lib/vault";
import { VAULT_ENV, isVaultAdmin, publicClient, recoverMessageAddress, VAULT_ABI } from "@/server/vault/chain";
import { addRule } from "@/server/vault/store";

/**
 * The signed LumeoVault rule: the holder minimum and the whitelist multiplier, applying from the epoch after the one
 * running (src/lib/vault.ts).
 *
 *   GET  /api/vault/rule?multiplier=2&minLumeo=2000000 the exact line to sign now (fromEpoch and issuedAt filled in).
 *   POST /api/vault/rule  {multiplier, minLumeo, fromEpoch, issuedAt, signature}
 *        accepted only if the line is signed (EIP-191) by a LumeoVault admin within the last 10 minutes.
 */
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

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

export async function GET(req: NextRequest) {
  if (!VAULT_ENV.vault) return json({ error: "not found" }, 404);
  const p = req.nextUrl.searchParams;
  const r = { multiplier: Number(p.get("multiplier") ?? RULE.defaultMultiplier), minLumeo: Number(p.get("minLumeo")), fromEpoch: (await currentEpoch()) + 1 };
  const problem = checkRule(r, r.fromEpoch - 1);
  if (problem) return json({ error: problem }, 400);
  const issuedAt = new Date().toISOString();
  return json({ ...r, issuedAt, message: ruleMessage(r.multiplier, r.fromEpoch, issuedAt, r.minLumeo), validForSeconds: RULE.signatureTtlSeconds });
}

export async function POST(req: NextRequest) {
  if (!VAULT_ENV.vault) return json({ error: "not found" }, 404);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const { multiplier, minLumeo, fromEpoch, issuedAt, signature } = body;
  const problem = checkRule({ multiplier, minLumeo, fromEpoch }, await currentEpoch());
  if (problem) return json({ error: problem }, 400);
  if (typeof issuedAt !== "string" || Number.isNaN(Date.parse(issuedAt))) return json({ error: "issuedAt must be an ISO time" }, 400);
  if (typeof signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(signature)) return json({ error: "signature must be a 65-byte hex signature" }, 400);
  const age = Date.now() / 1000 - Date.parse(issuedAt) / 1000;
  if (age > RULE.signatureTtlSeconds || age < -60) return json({ error: "this signature has expired: sign again" }, 400);

  const rule = { multiplier: multiplier as number, minLumeo: minLumeo as number, fromEpoch: fromEpoch as number };
  const message = ruleMessage(rule.multiplier, rule.fromEpoch, issuedAt, rule.minLumeo);
  let signer: Address;
  try {
    signer = await recoverMessageAddress({ message, signature: signature as Hex });
  } catch {
    return json({ error: "bad signature" }, 400);
  }
  if (!(await isVaultAdmin(signer))) return json({ error: `${signer} is not a LumeoVault admin` }, 403);
  const stored = await addRule({ ...rule, issuedAt, signer, message, signature });
  return json({ ok: true, stored, ...rule, signer, message });
}
