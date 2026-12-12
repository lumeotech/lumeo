import { NextResponse, type NextRequest } from "next/server";
import { GpuNodeError, explorerUrl, gpunodeConfig, isJobId } from "@/lib/gpunode";
import { readBackground } from "@/server/compute/jobs";
import { jobDeps, outputPath } from "@/server/compute/store";

/**
 * GET /api/generate/{id}: one short read of a Studio background, no waiting. The stored rows answer once they have
 * ended (the webhook usually got there first); otherwise one small read of the network each, recorded. The picture is
 * the upscale once it is verified, else the job's own output. A failed job that was filed again answers `retry` with
 * the new id, which the studio polls next.
 */
export const maxDuration = 15;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (/^mock_\d+$/.test(id)) return json({ mode: "mock", id, status: "verified", done: true, imageUrl: null });
  if (!isJobId(id)) return json({ error: "unknown job id" }, 404);
  if (gpunodeConfig().mode !== "live") return json({ error: "mock mode: there are no compute jobs to read" }, 404);
  try {
    const b = await readBackground(jobDeps(), id);
    if (!b) return json({ error: "not a Lumeo job" }, 404);
    const { row: j, up, done } = b;
    const retry = j.retriedAs && j.retriedAs !== "pending" && j.retriedAs !== "none" ? j.retriedAs : null;
    const upOk = up?.status === "verified" && up.outputSha256 ? up : null;
    return json({
      mode: "live",
      provider: "gpu-nodes",
      id,
      status: j.status,
      done,
      retry,
      // "verifying": a node answered and a spot-check is running; the image can already be shown.
      imageUrl: upOk ? outputPath(upOk.outputUrl) : j.status === "verified" || j.status === "verifying" ? outputPath(j.outputUrl) : null,
      model: upOk ? `${j.params.model} + ${upOk.params.model}` : j.params.model,
      upscaling: !done && j.status === "verified" && !upOk,
      outputSha256: upOk?.outputSha256 ?? j.outputSha256,
      receipt: j.status === "verified" ? `/compute/r/${id}` : null,
      explorer: explorerUrl(id),
      note: j.note,
    });
  } catch (e) {
    if (e instanceof GpuNodeError) return json({ error: `compute: ${e.message}` }, e.status === 404 ? 404 : 502);
    console.error("[generate/id]", e);
    return json({ error: "could not reach compute" }, 502);
  }
}
