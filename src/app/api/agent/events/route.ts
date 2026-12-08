import { NextResponse, type NextRequest } from "next/server";
import { draftFor, isAddress, isTxHash, type ChainEvent } from "@/lib/agent";
import { allow, clientIp } from "@/lib/rate";
import { MAX_SCAN, eventsInRange, headBlock, tokenInfo } from "@/server/agent/chain";
import { proofFor } from "@/server/agent/proof";

/**
 * POST /api/agent/events — the agent's trigger, read-only. Turns on-chain burns and mints into drafts for the studio's
 * approval queue. It stores nothing and posts nothing: the drafts go back to the browser that asked.
 *
 *   { "tx": "0x…" }                          the burns and mints in one transaction (optionally only of "token")
 *   { "token": "0x…", "fromBlock": 123 }     watch: the token's burns and mints from fromBlock (at most 1,000 blocks
 *                                            per call); without fromBlock it starts at the chain head
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
const drafts = (events: ChainEvent[]) => events.map((e) => draftFor(e)).filter((d) => d !== null);

export async function POST(req: NextRequest) {
  if (!allow(`agent:${clientIp(req.headers)}`, 240, 3_600_000)) return json({ error: "Too many agent requests from this address. Try again in a few minutes." }, 429);
  let b: Record<string, unknown>;
  try { b = (await req.json()) as Record<string, unknown>; } catch { return json({ error: "body must be JSON" }, 400); }
  if (b.token !== undefined && !isAddress(b.token)) return json({ error: "token: a contract address, 0x and 40 hex characters" }, 400);
  const token = b.token as string | undefined;
  try {
    if (b.tx !== undefined) {
      if (!isTxHash(b.tx)) return json({ error: "tx: a transaction hash, 0x and 64 hex characters" }, 400);
      return json({ drafts: drafts((await proofFor(b.tx, token)).proof.events) });
    }
    if (!token) return json({ error: "send a tx hash, or a token address to watch" }, 400);
    const info = await tokenInfo(token);
    const head = await headBlock();
    const asked = b.fromBlock === undefined ? head : BigInt(Math.max(0, Math.floor(Number(b.fromBlock))));
    const from = asked > head ? head : asked;
    const to = from + MAX_SCAN - 1n < head ? from + MAX_SCAN - 1n : head;
    return json({ token: info, head: Number(head), scanned: [Number(from), Number(to)], next: Number(to) + 1, caughtUp: to >= head, drafts: drafts(await eventsInRange(token, from, to)) });
  } catch (e) {
    const msg = (e as { shortMessage?: string; message?: string }).shortMessage ?? (e as Error).message ?? "";
    if (/returned no data|reverted|not a contract/i.test(msg)) return json({ error: "That address is not an ERC-20 token on Robinhood Chain." }, 422);
    if (/could not be found|not found/i.test(msg)) return json({ error: "No such transaction on Robinhood Chain (yet)." }, 404);
    return json({ error: "Could not read Robinhood Chain right now. Try again in a minute." }, 502);
  }
}
