import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";
import memoryIncrementalCache from "./cloudflare/memory-cache";

// Cloudflare Workers, free plan (no R2/KV/D1 needed): pages prerendered at build come from static assets; anything
// cached at run time lives in the isolate's memory only.
export default defineCloudflareConfig({
  incrementalCache: memoryIncrementalCache as never,
  queue: memoryQueue,
});
