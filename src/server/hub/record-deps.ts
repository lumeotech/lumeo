import "server-only";
import { hubGpu } from "./gpu";
import type { RecordDeps } from "./record";
import { recordStore } from "./record-store";
import { chainBatch } from "./rpc";
import { hubStores } from "./store";

/** The real storage, GitHub, chain and GPU nodes for the Build Record and drafts, or null when Hubs are off. */
export function recordDeps(): RecordDeps | null {
  const hubs = hubStores()?.hubs;
  const store = recordStore();
  if (!hubs || !store) return null;
  return { hubs, store, fetch, rpc: chainBatch, gpu: hubGpu(), githubToken: process.env.GITHUB_TOKEN?.trim() || null };
}
