import { NextResponse, type NextRequest } from "next/server";
import { gpunodeConfig } from "@/lib/gpunode";
import { signatureHeader, verifyGpuNodeSignature } from "@/lib/gpunode-signature";
import { applyEvent } from "@/server/compute/jobs";
import { jobDeps } from "@/server/compute/store";

/**
 * POST /api/compute/webhook: the GPU network calls this when a job of Lumeo's builder key ends (job.verified,
 * job.failed, job.disputed, job.refunded) or for a test ping. Register https://lumeo.technology/api/compute/webhook
 * with the builder key and put the whsec_… secret it shows in GPUNODE_WEBHOOK_SECRET.
 *
 * The signature is checked over the raw body before anything is parsed. A Studio job is then settled in the job store:
 * a verified one gets its output's SHA-256, a failed one is filed again once. Settling is idempotent, so a redelivery
 * changes nothing. A store error answers 500, so the network delivers again later. Only the delivery id, job id and
 * status are logged, never the prompt.
 */
export const maxDuration = 10;

export async function POST(req: NextRequest) {
  const secret = gpunodeConfig().webhookSecret;
  if (!secret) return NextResponse.json({ error: "GPUNODE_WEBHOOK_SECRET is not set" }, { status: 503 });
  const raw = await req.text();
  if (raw.length > 1_000_000) return NextResponse.json({ error: "body too large" }, { status: 413 });
  const sig = verifyGpuNodeSignature(secret, signatureHeader(req.headers), raw);
  if (!sig.ok) return NextResponse.json({ error: sig.reason }, { status: 401 });

  let event: { id?: string; event?: string; job?: { id?: unknown; status?: unknown; output_url?: unknown; note?: unknown } | null };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "body is not JSON" }, { status: 400 });
  }
  const log = { delivery: event.id ?? null, event: event.event ?? null, job: typeof event.job?.id === "string" ? event.job.id : null, status: typeof event.job?.status === "string" ? event.job.status : null };
  try {
    const r = await applyEvent(jobDeps(), event.job);
    console.log("[gpu-webhook]", JSON.stringify({ ...log, stored: r.known }));
    return NextResponse.json({ ok: true, received: event.event ?? null, stored: r.known });
  } catch (e) {
    console.error("[gpu-webhook] not stored:", JSON.stringify(log), (e as Error).message);
    return NextResponse.json({ error: "could not store the event" }, { status: 500 });
  }
}
