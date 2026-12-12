/**
 * A cache for chain reads that never change (a mined transaction's receipt and block time). Two levels: this isolate's
 * memory and an optional shared store (the Cloudflare Cache API in production). Concurrent asks for the same key
 * share one load, and only loads that resolve to a value are kept, so a timeout or a "not found yet" is read again
 * next time. Pure apart from the store it is given, so it is tested directly.
 */

export type SharedStore<T> = { get(key: string): Promise<T | null>; put(key: string, value: T): Promise<void> };

type CacheLike = { match(req: Request): Promise<Response | undefined>; put(req: Request, res: Response): Promise<void> };

/** The Cloudflare Cache API as a shared store, for every isolate in the location; null outside the Worker. */
export function cacheApiStore<T>(name: string, cacheControl: string): SharedStore<T> | null {
  const c = (globalThis as { caches?: { default?: CacheLike } }).caches?.default;
  if (!c) return null;
  const req = (key: string) => new Request(`https://lumeo.technology/__cache/${name}/${key}`);
  return {
    async get(key) {
      const res = await c.match(req(key));
      return res ? ((await res.json()) as T) : null;
    },
    async put(key, value) {
      await c.put(req(key), new Response(JSON.stringify(value), { headers: { "content-type": "application/json", "cache-control": cacheControl } }));
    },
  };
}

export function createTxCache<T>(opts: { max?: number; store?: SharedStore<T> | null } = {}) {
  const max = opts.max ?? 500;
  const memory = new Map<string, T>();
  const pending = new Map<string, Promise<T | null>>();
  const remember = (key: string, v: T) => {
    memory.delete(key);
    memory.set(key, v);
    if (memory.size > max) memory.delete(memory.keys().next().value as string);
  };

  async function get(key: string, load: () => Promise<T | null>): Promise<{ value: T | null; from: "memory" | "store" | "chain" }> {
    const hit = memory.get(key);
    if (hit !== undefined) { remember(key, hit); return { value: hit, from: "memory" }; }
    const shared = await opts.store?.get(key).catch(() => null);
    if (shared) { remember(key, shared); return { value: shared, from: "store" }; }
    let p = pending.get(key);
    if (!p) {
      p = load().finally(() => pending.delete(key));
      pending.set(key, p);
    }
    const value = await p;
    if (value !== null) {
      remember(key, value);
      await opts.store?.put(key, value).catch(() => undefined);
    }
    return { value, from: "chain" };
  }

  return { get, size: () => memory.size };
}

/** Retries a read with backoff (base, 2x base, 4x base …) when it fails; the last error is thrown. */
export async function withBackoff<T>(fn: () => Promise<T>, tries = 3, base = 400, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) {
      last = e;
      if (isFinal(e) || i === tries - 1) break;
      await sleep(base * 2 ** i);
    }
  }
  throw last;
}

/** Errors a retry cannot fix: the transaction does not exist (yet) or the address is not a token. */
export const isFinal = (e: unknown) => /could not be found|not found|returned no data|reverted|not a contract/i.test(String((e as { shortMessage?: string })?.shortMessage ?? (e as Error)?.message ?? e));
