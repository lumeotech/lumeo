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
export function imageModels(list: unknown): { id: string; nodesOnline: number }[] {
  const data = (list as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  return data.flatMap((m) => {
    const meta = modelMeta(m);
    const id = (m as { id?: unknown }).id;
    return meta?.kind === "image" && typeof id === "string" ? [{ id, nodesOnline: meta.nodes_online }] : [];
  });
}
