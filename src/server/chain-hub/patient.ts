/**
 * DEX Screener limits requests per address and minute, and Workers share their addresses with everyone else on
 * Cloudflare, so a timed job is often told to come back in under a minute (429 with Retry-After). Nobody waits for that
 * job, so it does come back: one wait for the whole run, then each refused request once more. Not for requests a visitor
 * waits for.
 */
import { DEXSCREENER } from "../../lib/chain-hub.ts";

const LONGEST_S = 60;

export function patient(f: typeof fetch, sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))): typeof fetch {
  let pause: Promise<void> | null = null;
  return (async (url: string, init?: RequestInit) => {
    const r = await f(url, init), wait = Number(r.headers.get("retry-after"));
    if (r.status !== 429 || !url.startsWith(`${DEXSCREENER}/`) || !(wait > 0 && wait <= LONGEST_S)) return r;
    await r.body?.cancel();
    await (pause ??= sleep((wait + 1) * 1000));
    // The first try's time limit ran out while waiting.
    return f(url, { ...init, signal: AbortSignal.timeout(8000) });
  }) as typeof fetch;
}
