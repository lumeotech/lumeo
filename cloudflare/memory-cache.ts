// Incremental cache for the Cloudflare Workers free plan, without R2 or KV:
// - pages prerendered at build time are read from Workers static assets (read-only);
// - anything rendered or cached at run time ("use cache", fetch cache, revalidated pages) lives in the memory of
//   the running isolate only, so it is lost when the isolate restarts and is not shared between locations.
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

type Entry = { value: unknown; lastModified: number };
const MAX_ENTRIES = 500;
const store = new Map<string, Entry>();
const id = (key: string, cacheType?: string) => `${cacheType ?? "cache"}:${key}`;

const memoryIncrementalCache = {
  name: "memory-then-static-assets",
  async get(key: string, cacheType?: string) {
    const hit = store.get(id(key, cacheType));
    if (hit) return hit as never;
    if (cacheType === "composable") return null;
    return (await staticAssetsIncrementalCache.get(key, cacheType as never)) as never;
  },
  async set(key: string, value: unknown, cacheType?: string) {
    const k = id(key, cacheType);
    store.delete(k);
    store.set(k, { value, lastModified: Date.now() });
    if (store.size > MAX_ENTRIES) store.delete(store.keys().next().value as string);
  },
  async delete(key: string) {
    for (const t of ["cache", "fetch", "composable"]) store.delete(id(key, t));
  },
};

export default memoryIncrementalCache;
