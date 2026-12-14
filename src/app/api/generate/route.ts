import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { SCENES, SURFACES, WORKERS_AI_MODEL, sceneFor, sceneJob, surfaceJob, type ImageModel } from "@/lib/background";
import { FORMATS, formatById } from "@/lib/formats";
import { GpuNodeError, gpunodeConfig } from "@/lib/gpunode";
import { parseAnnouncement, type Parsed } from "@/lib/parse";
import { renderWithWorkersAi, workersAi } from "@/lib/workers-ai";
import { fileBackground, teamOf } from "@/server/compute/jobs";
import { jobDeps } from "@/server/compute/store";

/**
 * POST /api/generate {format, text, scene?, model?, seed?, fallback?}
 *
 * GPU nodes first: a verified job with the same params is served again (no new job), otherwise one job is filed within
 * the team's daily quota and the answer comes at once; the studio then polls /api/generate/{id}. Only when GPU nodes
 * are not configured or cannot take the job (an empty Compute Pass, the network down) does Workers AI render it, and
 * that answer says so (provider "workers-ai", fallback true). The studio also asks for the fallback itself
 * (fallback: true) when a GPU job has not answered in time, as in a network outage. SD 1.5 unless SDXL is asked for:
 * it is what the network's online nodes run today. Lumeo picks a scene that suits the sentence, unless one (or a surface) is asked for;
 * only that scene, its size and the seed leave the server: the colors, the logo and the headline stay with Lumeo. With neither, this runs in mock mode and renders nothing.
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
  if (!format) return json({ error: `format: one of ${FORMATS.map((x) => x.id).join(", ")}` }, 400);
  let parsed: Parsed | null;
  try {
    parsed = format.text ? parseAnnouncement(String(body.text ?? "")) : null;
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
  const model: ImageModel = body.model === "sdxl" ? "sdxl" : "sd15";
  const seed = Number.isInteger(body.seed) && (body.seed as number) >= 0 ? (body.seed as number) >>> 0 : Math.floor(Math.random() * 0xffff_ffff);
  const cfg = gpunodeConfig();
  const ai = workersAi();
  const mode = cfg.mode === "live" || ai ? "live" : "mock";

  // A token logo is the mark on a solid kit color: nothing for a GPU to do.
  if (!format.text) return json({ mode, id: null, status: "none", parsed, seed, job: null });

  const surface = SURFACES.find((s) => s.id === body.scene);
  const params = surface ? surfaceJob(surface.id, model) : sceneJob(SCENES.find((s) => s.id === body.scene)?.id ?? sceneFor(String(body.text ?? "")), model, seed);
  const job = {
    model: params.model, width: params.width, height: params.height, steps: params.steps, seed: params.seed, prompt: params.prompt,
  };

  if (mode === "mock") {
    return json({
      mode: "mock", id: `mock_${seed}`, status: "verified", parsed, seed, job,
      note: "Mock mode: no GPU node key and no Workers AI binding, so nothing was rendered and nothing was charged.",
    });
  }
  if (!cfg.accessCode) return json({ error: "Live generation is off: set LUMEO_ACCESS_CODE so only the team can spend on renders." }, 503);
  const code = req.headers.get("x-lumeo-access") ?? "";
  if (!sameCode(code, cfg.accessCode)) return json({ error: "access code required for live generation" }, 401);

  const askedFallback = body.fallback === true;
  let gpuError = askedFallback ? "GPU nodes did not answer in time" : cfg.mode === "live" ? "" : "GPU nodes are not configured";
  let gpuStatus = 502;
  if (cfg.mode === "live" && !askedFallback) {
    try {
      const r = await fileBackground(jobDeps(), params, await teamOf(code));
      if (r.kind === "quota") return json({ error: `Daily GPU limit reached (${r.limit} backgrounds ${r.scope === "team" ? "for this team" : "for Lumeo"}). It resets at 00:00 UTC.` }, 429);
      return json({ mode: "live", provider: "gpu-nodes", id: r.row.id, status: r.row.status, cached: r.kind === "cached", parsed, seed, job }, r.kind === "cached" ? 200 : 202);
    } catch (e) {
      if (e instanceof GpuNodeError && e.status === 400) return json({ error: `compute: ${e.message}` }, 400);
      // 402 (empty Compute Pass or key cap), 401 (our key), 5xx or no answer: Workers AI may take it below.
      gpuError = e instanceof GpuNodeError ? `compute: ${e.message}` : "could not reach compute";
      if (e instanceof GpuNodeError && e.status === 402) gpuStatus = 402;
      console.error("[generate] GPU nodes:", gpuError, e instanceof GpuNodeError ? e.status : e);
    }
  }

  if (!ai) return json({ error: gpuError }, gpuStatus);
  try {
    const imageUrl = await renderWithWorkersAi(ai, params);
    return json({
      mode: "live", provider: "workers-ai", fallback: true, fallbackReason: gpuError, id: null, status: "done", done: true, imageUrl, parsed, seed,
      job: { model: WORKERS_AI_MODEL, width: 1024, height: 1024, seed: params.seed, prompt: params.prompt },
    });
  } catch (e) {
    return json({ error: `${gpuError}; Workers AI fallback: ${(e as Error).message}` }, 502);
  }
}
