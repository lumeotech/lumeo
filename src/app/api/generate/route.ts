import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { SCENES, SURFACES, WORKERS_AI_MODEL, sceneFor, sceneJob, surfaceJob, type ImageModel } from "@/lib/background";
import { FORMATS, formatById } from "@/lib/formats";
import { takeModelCall } from "@/lib/ai-budget";
import { GpuNodeError, gpunodeConfig } from "@/lib/gpunode";
import { parseAnnouncement, type Parsed } from "@/lib/parse";
import { allow, clientIp } from "@/lib/rate";
import { renderWithWorkersAi, workersAi } from "@/lib/workers-ai";
import { fileBackground, teamOf, visitorLimits, visitorOf } from "@/server/compute/jobs";
import { jobDeps } from "@/server/compute/store";
import { withSession } from "@/server/account/http";
import { partnerRenders } from "@/server/holders/access";

/**
 * POST /api/generate {format, text, scene?, model?, seed?, fallback?}
 *
 * GPU nodes first: a verified job with the same params is served again (no new job), otherwise one job is filed within
 * the day's quota (the team's with its access code, else a visitor's few free ones) and the answer comes at once; the
 * studio then polls /api/generate/{id}. Only when GPU nodes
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
  const model: ImageModel = body.model === "sdxl" && req.headers.get("x-lumeo-access") ? "sdxl" : "sd15";
  const seed = Number.isInteger(body.seed) && (body.seed as number) >= 0 ? (body.seed as number) >>> 0 : Math.floor(Math.random() * 0xffff_ffff);
  const cfg = gpunodeConfig();
  const ai = workersAi();
  const mode = cfg.mode === "live" || ai ? "live" : "mock";

  // A token logo is the mark on a solid kit color: nothing for a GPU to do.
  if (!format.text) return json({ mode, id: null, status: "none", parsed, seed, job: null });

  const code = req.headers.get("x-lumeo-access") ?? "";
  // A code that is sent must be right; without one this is a visitor, who gets SD 1.5 and the scenes.
  const team = code !== "" && mode === "live";
  if (team && !allow(`code:${clientIp(req.headers)}`, 30, 60_000)) return json({ error: "Too many tries with an access code. Wait a minute." }, 429);
  if (team && (!cfg.accessCode || !sameCode(code, cfg.accessCode))) return json({ error: "That access code is not right. Clear it to use the free renders." }, 401);
  const surface = team ? SURFACES.find((s) => s.id === body.scene) : undefined;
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
  const ip = clientIp(req.headers), free = visitorLimits();
  if (!team) {
    if (cfg.mode !== "live" || !free.perTeam) return json({ error: "Rendering on GPU nodes is open to the team only right now." }, 403);
    if (!allow(`generate:${ip}`, 6, 60_000)) return json({ error: "One at a time: try again in a minute." }, 429);
    // A signed-in $PAPA holder (the Paparazzi collab) gets more free renders on the same daily count.
    free.perTeam += await partnerRenders((await withSession(req).catch(() => null))?.session?.wallet);
  }

  const askedFallback = body.fallback === true;
  let gpuError = askedFallback ? "GPU nodes did not answer in time" : cfg.mode === "live" ? "" : "GPU nodes are not configured";
  let gpuStatus = 502;
  if (cfg.mode === "live" && !askedFallback) {
    try {
      const r = team ? await fileBackground(jobDeps(), params, await teamOf(code)) : await fileBackground(jobDeps(), params, await visitorOf(ip, cfg.apiKey ?? ""), free);
      if (r.kind === "quota" && !team) return json({ error: r.scope === "team" ? `You have used today's ${r.limit} free renders. They come back at 00:00 UTC.` : "Today's free renders are all used. They come back at 00:00 UTC.", left: 0 }, 429);
      if (r.kind === "quota") return json({ error: `Daily GPU limit reached (${r.limit} backgrounds ${r.scope === "team" ? "for this team" : "for Lumeo"}). It resets at 00:00 UTC.` }, 429);
      return json({ mode: "live", provider: "gpu-nodes", id: r.row.id, status: r.row.status, cached: r.kind === "cached", ...(r.kind === "filed" && !team ? { left: r.left } : {}), parsed, seed, job }, r.kind === "cached" ? 200 : 202);
    } catch (e) {
      if (e instanceof GpuNodeError && e.status === 400) return json({ error: `compute: ${e.message}` }, 400);
      // 402 (empty Compute Pass or key cap), 401 (our key), 5xx or no answer: Workers AI may take it below.
      gpuError = e instanceof GpuNodeError ? `compute: ${e.message}` : "could not reach compute";
      if (e instanceof GpuNodeError && e.status === 402) gpuStatus = 402;
      console.error("[generate] GPU nodes:", gpuError, e instanceof GpuNodeError ? e.status : e);
      if (!team) gpuError = "GPU nodes could not take this job"; // the account's own state stays in the log
    }
  }

  if (!ai) return json({ error: gpuError }, gpuStatus);
  // A visitor's fallback has no job to count, so it has its own ceilings: per address here, and the day's budget for model calls.
  if (!team && (!allow(`fallback:${ip}`, free.perTeam, 86_400_000) || !(await takeModelCall()))) return json({ error: "GPU nodes are busy and today's fallback renders are used. Try again later." }, 429);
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
