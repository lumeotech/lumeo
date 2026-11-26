import { NextResponse } from "next/server";
import { gpunodeConfig, listModels } from "@/lib/gpunode";

/** GET /api/gpunode/status: which mode runs, and the image models GpuNode lists with how many nodes offer them now. */
export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = gpunodeConfig();
  const base = {
    mode: cfg.mode,
    baseUrl: cfg.baseUrl,
    webhook: cfg.webhookSecret ? "configured" : "not configured",
    liveGeneration: cfg.mode === "mock" ? "mock" : cfg.accessCode ? "needs access code" : "off: LUMEO_ACCESS_CODE not set",
  };
  const headers = { "cache-control": "public, s-maxage=30, stale-while-revalidate=60" };
  try {
    const m = await listModels();
    const models = m.data
      .filter((x) => x.gpunode.kind === "image")
      .map((x) => ({ id: x.id, listedUsdg: x.gpunode.listed_usdg, unit: x.gpunode.unit, nodesOnline: x.gpunode.nodes_online }));
    return NextResponse.json({ ...base, models }, { headers });
  } catch {
    return NextResponse.json({ ...base, models: null, error: "could not read GpuNode models" }, { headers });
  }
}
