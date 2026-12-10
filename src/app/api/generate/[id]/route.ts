import { NextResponse, type NextRequest } from "next/server";
import { GpuNodeError, gpunodeConfig, isJobId } from "@/lib/gpunode";
import { ENDED, readJob } from "@/server/compute/jobs";
import { jobDeps, outputPath } from "@/server/compute/store";

/**
 * GET /api/generate/{id}: one short read of a Studio job, no waiting. The stored row answers when the job has ended
 * (the webhook usually got there first); otherwise one small read of the network, recorded. A failed job that was
 * filed again answers `retry` with the new id, which the studio polls next.
 */
export const maxDuration = 15;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (/^mock_\d+$/.test(id)) return json({ mode: "mock", id, status: "verified", done: true, imageUrl: null });
  if (!isJobId(id)) return json({ error: "unknown job id" }, 404);
  if (gpunodeConfig().mode !== "live") return json({ error: "mock mode: there are no compute jobs to read" }, 404);
  try {
    const j = await readJob(jobDeps(), id);
    if (!j) return json({ error: "not a Lumeo job" }, 404);
    const retry = j.retriedAs && j.retriedAs !== "pending" && j.retriedAs !== "none" ? j.retriedAs : null;
    return json({
      mode: "live",
      provider: "gpu-nodes",
      id,
      status: j.status,
      // Verified counts as done once Lumeo holds the output's hash; a failure is done unless a retry is on its way.
      done: j.status === "verified" ? !!j.outputSha256 : ENDED.includes(j.status) && j.retriedAs !== "pending" && !retry,
      retry,
      // "verifying": a node answered and a spot-check is running; the image can already be shown.
      imageUrl: j.status === "verified" || j.status === "verifying" ? outputPath(j.outputUrl) : null,
      model: j.params.model,
      outputSha256: j.outputSha256,
      receipt: j.status === "verified" ? `/compute/r/${id}` : null,
      note: j.note,
    });
  } catch (e) {
    if (e instanceof GpuNodeError) return json({ error: `compute: ${e.message}` }, e.status === 404 ? 404 : 502);
    console.error("[generate/id]", e);
    return json({ error: "could not reach compute" }, 502);
  }
}
