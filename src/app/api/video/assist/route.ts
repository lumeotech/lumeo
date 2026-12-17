import { randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { BV_TEMPLATES, type BvTemplate } from "@/lib/brand-video";
import { GpuNodeError, explorerUrl, gpunodeConfig, submitJob } from "@/lib/gpunode";
import { allow, clientIp } from "@/lib/rate";
import { isVoice, shorterJob, voiceJob } from "@/lib/video-assist";

/**
 * POST /api/video/assist {kind: "voice" | "shorter", sentence, template?, voice?, seed?}
 *
 * Files one job on GPU nodes for a brand video: a voice-over of the sentence (Kokoro-82M) or, only when asked, a
 * shorter sentence (Qwen2.5 3B). Answers at once with the job id; the studio polls /api/video/assist/{id}. Only the
 * sentence leaves the server. A visitor gets a few a day; the team's access code lifts that.
 */
export const maxDuration = 15;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

const sameCode = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const cfg = gpunodeConfig();
  if (cfg.mode !== "live") return json({ error: "GPU nodes are not configured" }, 503);

  const sentence = typeof body.sentence === "string" ? body.sentence : "";
  const template: BvTemplate = BV_TEMPLATES.includes(body.template as BvTemplate) ? (body.template as BvTemplate) : "announcement";
  const seed = Number.isInteger(body.seed) && (body.seed as number) >= 0 ? (body.seed as number) : Math.floor(Math.random() * 0xffff_ffff);
  const spec = body.kind === "voice" ? (isVoice(body.voice) ? voiceJob(sentence, body.voice, seed) : { error: "voice: pick one of the offered voices" })
    : body.kind === "shorter" ? shorterJob(template, sentence)
    : { error: 'kind: "voice" or "shorter"' };
  if ("error" in spec) return json({ error: spec.error }, 400);

  const ip = clientIp(req.headers), code = req.headers.get("x-lumeo-access") ?? "";
  if (code) {
    if (!allow(`code:${ip}`, 30, 60_000)) return json({ error: "Too many tries with an access code. Wait a minute." }, 429);
    if (!cfg.accessCode || !sameCode(code, cfg.accessCode)) return json({ error: "That access code is not right. Clear it to use the free tries." }, 401);
  } else {
    if (!allow(`assist:${ip}`, 6, 60_000)) return json({ error: "One at a time: try again in a minute." }, 429);
    if (!allow(`assist-day:${ip}`, 20, 86_400_000)) return json({ error: "Today's free voice-overs and sentences are used. They come back tomorrow." }, 429);
  }

  try {
    const job = await submitJob(spec, `lumeo-video-${randomUUID()}`);
    return json({ id: job.jobId, status: job.status, explorer: explorerUrl(job.jobId) }, 202);
  } catch (e) {
    const msg = e instanceof GpuNodeError ? e.message : "could not reach GPU nodes";
    console.error("[video/assist]", body.kind, msg, e instanceof GpuNodeError ? e.status : e);
    return json({ error: e instanceof GpuNodeError && e.status === 400 ? `compute: ${msg}` : "GPU nodes could not take this job. Try again later." }, e instanceof GpuNodeError && e.status === 400 ? 400 : 502);
  }
}
