import "server-only";
import { WORKERS_AI_MODEL } from "@/lib/background";
import { gpunodeConfig, listModels } from "@/lib/gpunode";
import { workersAi } from "@/lib/workers-ai";
import { jobStore } from "./store";

/**
 * What /api/compute/status and /compute show: the renderer order, the image models GPU nodes offer with how many
 * nodes run each right now, and what Lumeo itself rendered there (verified jobs, median time, the latest receipts).
 * Read only; no prices.
 */
export async function networkStatus(recent = 10) {
  const cfg = gpunodeConfig();
  const ai = !!workersAi();
  const base = {
    mode: cfg.mode,
    renderer: cfg.mode === "live" ? "gpu-nodes" : ai ? "workers-ai (fallback only)" : "mock",
    fallback: ai ? `workers-ai (${WORKERS_AI_MODEL}), labelled, only when GPU nodes cannot take a job` : "none",
    webhook: cfg.webhookSecret ? "configured" : "not configured",
    liveGeneration: cfg.mode === "mock" && !ai ? "mock" : cfg.accessCode ? "needs access code" : "off: LUMEO_ACCESS_CODE not set",
  };
  const [models, lumeo] = await Promise.all([
    cfg.mode === "live"
      ? listModels()
        .then((m) => m.data.filter((x) => x.gpunode.kind === "image").map((x) => ({ id: x.id, nodesOnline: x.gpunode.nodes_online })))
        .catch(() => null)
      : Promise.resolve(null),
    jobStore().stats(recent).catch(() => null),
  ]);
  return {
    ...base,
    models,
    nodesOnline: models ? models.reduce((n, m) => Math.max(n, m.nodesOnline), 0) : null,
    lumeo: lumeo && {
      jobsRendered: lumeo.verified,
      medianSeconds: lumeo.medianSeconds === null ? null : Math.round(lumeo.medianSeconds * 10) / 10,
      // stats() answers backgrounds only, never upscale rows.
      recent: lumeo.recent.map((r) => ({ id: r.id, model: r.params.model, width: r.params.width, height: r.params.height, outputSha256: r.outputSha256, verifiedAt: r.endedAt, receipt: `/compute/r/${r.id}` })),
    },
  };
}
