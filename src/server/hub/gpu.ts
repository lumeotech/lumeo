import "server-only";
import { backgroundJob } from "@/lib/background";
import { formatById } from "@/lib/formats";
import { allowedOutputUrl, getJob, gpunodeConfig, submitImageJob } from "@/lib/gpunode";
import type { Gpu } from "./record";

/**
 * GPU nodes for Autopilot drafts (update 30): a background in the Hub's palette, filed as a job and read later. Live
 * only when the compute key is set and AUTOPILOT_GPU is "on" (drafts spend the Compute Pass without anyone clicking);
 * otherwise mock, and drafts get the drawn background. SD 1.5: the model the network's online nodes run today. Only the palette, format size and seed leave the server.
 */
export function hubGpu(): Gpu {
  const cfg = gpunodeConfig();
  const live = cfg.mode === "live" && process.env.AUTOPILOT_GPU?.trim() === "on";
  return {
    mode: live ? "live" : "mock",
    async submit(palette, format, seed) {
      const f = formatById(format);
      if (!f) throw new Error("format");
      const s = await submitImageJob(backgroundJob(palette, f, "sd15", seed), `lumeo-draft-${crypto.randomUUID()}`);
      return { job: s.jobId, status: s.status };
    },
    async job(id) {
      const j = await getJob(id);
      return { status: j.status, outputUrl: j.output_url };
    },
    async output(url) {
      const u = allowedOutputUrl(url);
      if (!u) return null;
      const r = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(10_000) }).catch(() => null);
      if (!r?.ok || !(r.headers.get("content-type") ?? "").startsWith("image/")) return null;
      const b = new Uint8Array(await r.arrayBuffer());
      return b.byteLength <= 12_000_000 ? b : null;
    },
  };
}
