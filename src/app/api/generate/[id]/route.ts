import { NextResponse, type NextRequest } from "next/server";
import { GpuNodeError, allowedOutputUrl, getJob, gpunodeConfig, isJobId } from "@/lib/gpunode";

/**
 * GET /api/generate/{id}: one short read of the GpuNode job, no waiting. The studio calls it every few seconds while
 * a job runs; each call is a single small fetch, so it costs next to no CPU.
 */
export const maxDuration = 15;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
const ENDED = ["verified", "failed", "disputed", "refunded"];

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (/^mock_\d+$/.test(id)) return json({ mode: "mock", id, status: "verified", done: true, imageUrl: null });
  if (!isJobId(id)) return json({ error: "unknown job id" }, 404);
  if (gpunodeConfig().mode !== "live") return json({ error: "mock mode: there are no GpuNode jobs to read" }, 404);
  try {
    const j = await getJob(id);
    const out = j.output_url ? allowedOutputUrl(j.output_url) : null;
    const showable = j.status === "verified" || j.status === "verifying";
    return json({
      mode: "live",
      id,
      status: j.status,
      done: ENDED.includes(j.status),
      // "verifying": a node answered and a spot-check is running; the image can already be shown.
      imageUrl: out && showable ? `/api/gpunode/output?u=${encodeURIComponent(out.toString())}` : null,
      note: j.note,
      priceUsdg: j.credits ? Number(j.credits) / 1e6 : null,
    });
  } catch (e) {
    if (e instanceof GpuNodeError) return json({ error: `GpuNode: ${e.message}` }, e.status === 404 ? 404 : 502);
    return json({ error: "could not reach GpuNode" }, 502);
  }
}
