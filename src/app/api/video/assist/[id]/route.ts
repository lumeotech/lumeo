import { NextResponse, type NextRequest } from "next/server";
import { GpuNodeError, explorerUrl, getJob, isJobId } from "@/lib/gpunode";
import { outputPath } from "@/server/compute/store";

/**
 * GET /api/video/assist/{id}: one short read of a brand video's voice or text job. A voice-over comes back as a
 * same-origin WAV address (through /api/compute/output), a sentence as text; the studio checks the sentence's figures
 * itself before it offers it.
 */
export const maxDuration = 15;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
const ENDED = new Set(["verified", "failed", "disputed", "refunded"]);

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isJobId(id)) return json({ error: "not a job id" }, 400);
  try {
    const j = await getJob(id);
    if (j.kind !== "voice" && j.kind !== "text") return json({ error: "not a brand video job" }, 404);
    const ready = j.status === "verified" || j.status === "verifying";
    return json({
      id, kind: j.kind, status: j.status, done: ENDED.has(j.status) || (ready && (j.kind === "text" ? !!j.output_text : !!j.output_url)),
      text: ready && j.kind === "text" ? (j.output_text ?? "").slice(0, 600) : null,
      audioUrl: ready && j.kind === "voice" ? outputPath(j.output_url) : null,
      explorer: explorerUrl(id),
      note: j.status === "failed" || j.status === "refunded" ? j.note : null,
    });
  } catch (e) {
    return json({ error: e instanceof GpuNodeError ? e.message : "could not reach GPU nodes" }, e instanceof GpuNodeError && e.status < 500 ? e.status : 502);
  }
}
