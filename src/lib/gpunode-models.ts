import type { SharedStore } from "./tx-cache.ts";

/**
 * The network's /api/v1/models answer: OpenAI's model list, with the network's own facts in an object named after the
 * network ({kind, listed_usdg, unit, nodes_online}). That object is found by its fields, not its name.
 */
export type ModelMeta = { kind: string; nodes_online: number };

export function modelMeta(m: unknown): ModelMeta | null {
  if (!m || typeof m !== "object") return null;
  for (const v of Object.values(m)) {
    const o = v as Partial<ModelMeta> | null;
    if (o && typeof o === "object" && typeof o.kind === "string" && typeof o.nodes_online === "number") return { kind: o.kind, nodes_online: o.nodes_online };
  }
  return null;
}

/** Image models with how many nodes run each right now. */
export function imageModels(list: unknown): Models {
  const data = (list as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  return data.flatMap((m) => {
    const meta = modelMeta(m);
    const id = (m as { id?: unknown }).id;
    return meta?.kind === "image" && typeof id === "string" ? [{ id, nodesOnline: meta.nodes_online }] : [];
  });
}

export type Models = { id: string; nodesOnline: number }[];
export type ModelsEntry = { models: Models | null; until: number };
export const MODELS_TTL_MS = 60_000;

/**
 * The image models, asked of the network at most about once a minute per Cloudflare location: kept in this isolate and
 * in the shared store. A failed read is kept as null for the same minute, so a network in trouble is not asked by
 * every visit. While one request refreshes, others in the isolate get the last answer.
 * shortcut: requests that arrive together with nothing cached each ask once; add a lock if that ever matters.
 */
export function createModelsCache(store: SharedStore<ModelsEntry> | null, now: () => number = Date.now) {
  let mem: ModelsEntry | null = null;
  return async (load: () => Promise<unknown>): Promise<Models | null> => {
    if (mem && mem.until > now()) return mem.models;
    if (mem) mem = { models: mem.models, until: now() + 10_000 };
    const shared = await store?.get("models").catch(() => null);
    if (shared && shared.until > now()) return (mem = shared).models;
    const models = await load().then(imageModels).catch(() => null);
    const entry = { models, until: now() + MODELS_TTL_MS };
    mem = entry;
    await store?.put("models", entry).catch(() => undefined);
    return models;
  };
}
