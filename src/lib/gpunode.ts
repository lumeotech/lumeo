import "server-only";
import type { ImageJobParams } from "./background.ts";
import { isOutputUrl } from "./output-proxy.ts";
import type { TextJob, VoiceJob } from "./video-assist.ts";

/**
 * Server-side GpuNode client. The API key never reaches the browser: this module is server-only and the env vars have
 * no NEXT_PUBLIC_ prefix.
 *
 * Jobs are filed asynchronously on GpuNode's native job API (POST /api/network/jobs with Authorization: Bearer key_…),
 * which answers at once with a job id. Lumeo never holds a function open while a GPU works: the studio polls a light
 * status route, and GpuNode POSTs a signed webhook when the job ends. (The OpenAI-compatible POST /v1/images/generations
 * waits for the image inside the request, up to two minutes, which is the long-running pattern to avoid on Hobby.)
 * Each job is paid from the key's Compute Pass, within the key's per-epoch cap, and charged only once verified.
 */

export type GpuNodeMode = "live" | "mock";

export function gpunodeConfig() {
  const apiKey = process.env.GPUNODE_API_KEY?.trim() || null;
  const baseUrl = (process.env.GPUNODE_BASE_URL?.trim() || "https://gpu.invalid").replace(/\/+$/, "");
  return {
    mode: (apiKey ? "live" : "mock") as GpuNodeMode,
    apiKey,
    baseUrl,
    webhookSecret: process.env.GPUNODE_WEBHOOK_SECRET?.trim() || null,
    /** Live generation spends the Compute Pass, so it also needs an access code the studio must send. */
    accessCode: process.env.LUMEO_ACCESS_CODE?.trim() || null,
  };
}

export class GpuNodeError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const TIMEOUT_MS = 10_000;

async function call<T>(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<T> {
  const cfg = gpunodeConfig();
  const headers = new Headers(init.headers);
  headers.set("accept", "application/json");
  if (init.body) headers.set("content-type", "application/json");
  if (init.auth) {
    if (!cfg.apiKey) throw new GpuNodeError(503, "GPUNODE_API_KEY is not set");
    headers.set("authorization", `Bearer ${cfg.apiKey}`);
  }
  const res = await fetch(cfg.baseUrl + path, { ...init, headers, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { error: text.slice(0, 200) };
  }
  if (!res.ok) {
    const b = body as { error?: string | { message?: string } } | null;
    const msg = typeof b?.error === "string" ? b.error : b?.error?.message ?? `GpuNode answered ${res.status}`;
    throw new GpuNodeError(res.status, msg);
  }
  return body as T;
}

export type SubmittedJob = { jobId: string; credits?: string; status: string; prefer?: string; matchedNode?: string | null };

/** An upscale job: the picture as raw base64 (no data: prefix), its size, and 2x or 4x (at most 2048 × 2048 out). */
export type UpscaleSpecParams = { model: "realesrgan-x4plus"; image: string; scale: 2 | 4; width: number; height: number };
export type JobSpec = { kind: "image"; params: ImageJobParams } | { kind: "upscale"; params: UpscaleSpecParams } | VoiceJob | TextJob;

/** Files one job. `nonce` makes the job id unique per request (GpuNode derives the id from builder, nonce, spec). */
export function submitJob(spec: JobSpec, nonce: string) {
  return call<SubmittedJob>("/api/network/jobs", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ spec, nonce, prefer: "cheapest" }),
  });
}

export const submitImageJob = (params: ImageJobParams, nonce: string) => submitJob({ kind: "image", params }, nonce);

/** The job on the network's public Explorer, or null while the base URL is the placeholder. */
export function explorerUrl(id: string) {
  const base = gpunodeConfig().baseUrl;
  return isJobId(id) && !base.endsWith(".invalid") ? `${base}/explorer/job?id=${id}` : null;
}

export type GpuNodeJob = {
  id: string;
  status: "queued" | "running" | "verifying" | "verified" | "failed" | "disputed" | "refunded" | string;
  kind: string;
  model: string;
  credits: string | null;
  output_url: string | null;
  /** A text job's answer. */
  output_text?: string | null;
  note: string | null;
  /** The wallet the network pays for this job (the node owner's). */
  pay_node?: string | null;
  created_at: string;
};

export const isJobId = (id: string) => /^0x[0-9a-f]{64}$/.test(id);

/** One small read of a job. With the key, GpuNode shows the builder their own spec too. */
export function getJob(id: string) {
  if (!isJobId(id)) throw new GpuNodeError(400, "not an GpuNode job id");
  return call<GpuNodeJob>(`/api/network/jobs/${id}`, { auth: !!gpunodeConfig().apiKey });
}

/** Public: every model, its listed price and how many nodes offer it right now. Read it with imageModels(). */
export function listModels() {
  return call<unknown>("/api/v1/models");
}

/**
 * Whether an output URL may be fetched through /api/compute/output: GpuNode's own outputs path on the configured base,
 * or a file on GpuNode's public Vercel Blob store (GPUNODE_OUTPUT_HOST names that one store; see output-proxy.ts).
 * Anything else is refused, so the proxy can't be pointed at arbitrary hosts.
 */
export function allowedOutputUrl(raw: string): URL | null {
  return isOutputUrl(raw, gpunodeConfig().baseUrl, process.env.GPUNODE_OUTPUT_HOST?.trim() || null);
}
