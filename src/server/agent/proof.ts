import "server-only";
import { proofEvent, type Proof } from "@/lib/proof";
import { createTxCache, withBackoff, type SharedStore } from "@/lib/tx-cache";
import { txWithTime } from "./chain";

/**
 * Reads one transaction for proof pages, /try and API v1 "tx". A mined transaction never changes, so the answer is
 * cached: in this isolate's memory and, on Cloudflare, in the Cache API for every isolate in the location. A visit
 * that hits the cache costs no chain reads; a miss costs three to five (receipt, block time, and the token's
 * decimals, symbol and name the first time a token is seen). Busy RPCs are retried with backoff.
 */

const CACHE_ORIGIN = "https://lumeo.technology/__cache/proof/";

type CacheLike = { match(req: Request): Promise<Response | undefined>; put(req: Request, res: Response): Promise<void> };

function cloudflareStore(): SharedStore<Proof> | null {
  const c = (globalThis as { caches?: { default?: CacheLike } }).caches?.default;
  if (!c) return null;
  return {
    async get(key) {
      const res = await c.match(new Request(CACHE_ORIGIN + key));
      return res ? ((await res.json()) as Proof) : null;
    },
    async put(key, value) {
      await c.put(new Request(CACHE_ORIGIN + key), new Response(JSON.stringify(value), { headers: { "content-type": "application/json", "cache-control": "public, max-age=31536000, immutable" } }));
    },
  };
}

const cache = createTxCache<Proof>({ max: 500, store: cloudflareStore() });

/** The proof for one transaction (all its burns and mints), from cache when it has been read before. */
export async function readProof(tx: string): Promise<{ proof: Proof; from: "memory" | "store" | "chain" }> {
  const key = tx.toLowerCase();
  const { value, from } = await cache.get(key, async () => {
    const r = await withBackoff(() => txWithTime(key));
    return { tx: key, block: r.block, time: r.time, events: r.events.map(proofEvent) };
  });
  return { proof: value!, from };
}

/** The proof, only the events of one token when `token` is given. */
export async function proofFor(tx: string, token?: string) {
  const { proof, from } = await readProof(tx);
  const events = token ? proof.events.filter((e) => e.token.address.toLowerCase() === token.toLowerCase()) : proof.events;
  return { proof: { ...proof, events }, from };
}

/** A readable error for a failed read, with the HTTP status to answer. */
export function proofError(e: unknown): { status: number; error: string } {
  const msg = (e as { shortMessage?: string; message?: string })?.shortMessage ?? (e as Error)?.message ?? "";
  if (/could not be found|not found/i.test(msg)) return { status: 404, error: "No such transaction on Robinhood Chain (yet)." };
  return { status: 502, error: "Could not read Robinhood Chain right now. Try again in a minute." };
}
