import { NextResponse, type NextRequest } from "next/server";
import { isAddress, isTxHash } from "@/lib/agent";
import { proofUrl } from "@/lib/proof";
import { allow, clientIp } from "@/lib/rate";
import { proofError, proofFor } from "@/server/agent/proof";

/**
 * GET /api/proof/<tx>[?token=0x…] — what a Robinhood Chain transaction says, read-only and public: every burn and
 * mint in it with the exact amount, the figure as Lumeo prints it (cut to two decimals, never rounded up), the block
 * and its time. Used by /try and /p/<tx>. Answers are cached (a mined transaction never changes).
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200, cache = "no-store") =>
  NextResponse.json(body, { status, headers: { "cache-control": cache, "access-control-allow-origin": "*" } });

export async function GET(req: NextRequest, ctx: { params: Promise<{ tx: string }> }) {
  const { tx } = await ctx.params;
  if (!isTxHash(tx)) return json({ error: "tx: a transaction hash, 0x and 64 hex characters" }, 400);
  const token = req.nextUrl.searchParams.get("token") ?? undefined;
  if (token !== undefined && !isAddress(token)) return json({ error: "token: a contract address, 0x and 40 hex characters" }, 400);
  if (!allow(`proof:${clientIp(req.headers)}`, 120, 3_600_000)) return json({ error: "Too many reads from this address. Try again in a few minutes." }, 429);
  try {
    const { proof, from } = await proofFor(tx, token);
    return json({ ...proof, proof: proofUrl(tx), cached: from !== "chain" }, 200, "public, max-age=300, s-maxage=86400");
  } catch (e) {
    const p = proofError(e);
    return json({ error: p.error }, p.status);
  }
}
