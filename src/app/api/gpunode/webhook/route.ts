import { NextResponse, type NextRequest } from "next/server";
import { gpunodeConfig } from "@/lib/gpunode";
import { verifyGpuNodeSignature } from "@/lib/gpunode-signature";

/**
 * POST /api/gpunode/webhook: GpuNode calls this when a job of Lumeo's builder wallet ends (job.verified, job.failed,
 * job.disputed, job.refunded) or for a test ping. Set the URL on gpu.invalid/build and put the whsec_… secret it
 * shows in GPUNODE_WEBHOOK_SECRET.
 *
 * The signature is checked over the raw body before anything is parsed. A verified event is acknowledged with 2xx
 * quickly, since GpuNode retries anything else with backoff. Lumeo has no job store yet, so the event is only logged
 * (delivery id, job id and status, never the prompt) and the studio reads job state by polling. When a store exists,
 * record the job state here.
 */
export const maxDuration = 10;

export async function POST(req: NextRequest) {
  const secret = gpunodeConfig().webhookSecret;
  if (!secret) return NextResponse.json({ error: "GPUNODE_WEBHOOK_SECRET is not set" }, { status: 503 });
  const raw = await req.text();
  if (raw.length > 1_000_000) return NextResponse.json({ error: "body too large" }, { status: 413 });
  const sig = verifyGpuNodeSignature(secret, req.headers.get("gpunode-signature"), raw);
  if (!sig.ok) return NextResponse.json({ error: sig.reason }, { status: 401 });

  let event: { id?: string; event?: string; job?: { id?: string; status?: string } | null };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "body is not JSON" }, { status: 400 });
  }
  console.log("[gpunode-webhook]", JSON.stringify({ delivery: event.id ?? null, event: event.event ?? null, job: event.job?.id ?? null, status: event.job?.status ?? null }));
  return NextResponse.json({ ok: true, received: event.event ?? null });
}
