import { randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { backgroundJob, listedMicroUsdg, type ImageModel } from "@/lib/background";
import { formatById } from "@/lib/formats";
import { GpuNodeError, gpunodeConfig, submitImageJob } from "@/lib/gpunode";
import { cleanPalette } from "@/lib/kit";
import { parseAnnouncement, type Parsed } from "@/lib/parse";

/**
 * POST /api/generate {format, text, palette, model?, seed?}
 *
 * Files the background job and returns at once. Only the palette, format size and seed leave the server: the logo and
 * the headline stay with the layout engine. Without GPUNODE_API_KEY this runs in mock mode and makes no GpuNode call.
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
  const format = formatById(String(body.format ?? ""));
  if (!format) return json({ error: "format: one of x-banner, post-16x9, square, dex-header, token-logo" }, 400);
  let palette: string[];
  let parsed: Parsed | null;
  try {
    palette = cleanPalette(body.palette);
    parsed = format.text ? parseAnnouncement(String(body.text ?? "")) : null;
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
  const model: ImageModel = body.model === "sd15" ? "sd15" : "sdxl";
  const seed = Number.isInteger(body.seed) && (body.seed as number) >= 0 ? (body.seed as number) >>> 0 : Math.floor(Math.random() * 0xffff_ffff);
  const cfg = gpunodeConfig();

  // A token logo is the mark on a solid kit color: nothing for a GPU to do.
  if (!format.text) return json({ mode: cfg.mode, id: null, status: "none", parsed, seed, job: null });

  const params = backgroundJob(palette, format, model, seed);
  const job = {
    model: params.model, width: params.width, height: params.height, steps: params.steps, seed: params.seed, prompt: params.prompt,
    listedUsdg: listedMicroUsdg(params) / 1e6,
  };

  if (cfg.mode === "mock") {
    return json({
      mode: "mock", id: `mock_${seed}`, status: "verified", parsed, seed, job,
      note: "Mock mode: GPUNODE_API_KEY is not set, so no GpuNode job was filed and nothing was charged.",
    });
  }
  if (!cfg.accessCode) return json({ error: "Live generation is off: set LUMEO_ACCESS_CODE so only the team can spend the Compute Pass." }, 503);
  if (!sameCode(req.headers.get("x-lumeo-access") ?? "", cfg.accessCode)) return json({ error: "access code required for live generation" }, 401);

  try {
    const sub = await submitImageJob(params, `lumeo-${randomUUID()}`);
    return json({ mode: "live", id: sub.jobId, status: sub.status, parsed, seed, job: { ...job, credits: sub.credits ?? null } }, 202);
  } catch (e) {
    if (e instanceof GpuNodeError) {
      // 402: the Compute Pass is empty or the key's cap is reached. A 401 from GpuNode is our key's problem, not the caller's.
      const status = e.status === 402 ? 402 : e.status === 400 ? 400 : 502;
      return json({ error: `GpuNode: ${e.message}` }, status);
    }
    console.error("[generate]", e);
    return json({ error: "could not reach GpuNode" }, 502);
  }
}
