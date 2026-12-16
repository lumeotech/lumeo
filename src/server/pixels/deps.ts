import "server-only";
import { canDraw, isTeam } from "@/server/holders/access";
import { libraryStore } from "./library";
import { pointStore } from "@/server/points/store";
import { say, telegram } from "@/server/telegram/alarm";
import type { PixelDeps } from "./service";
import { pixelStore } from "./store";
import { sendJob } from "./telegram";
import { backgroundJob } from "@/lib/background";
import { gpunodeConfig } from "@/lib/gpunode";
import { SITE } from "@/lib/site";
import { PIXEL_SIZE } from "@/lib/pixels";
import { fileBackground, PIXELS_TEAM, readBackground } from "@/server/compute/jobs";
import { jobDeps } from "@/server/compute/store";
import type { GpuBackup } from "./service";

// shortcut: SD 1.5, the model GPU nodes run today; move to SDXL once nodes offer it.
/** The GPU node backup: SD 1.5 in the kit's colors, shaped like the ask, counted as its own team in the day's GPU quota. */
function gpuBackup(): GpuBackup | undefined {
  if (gpunodeConfig().mode !== "live") return undefined;
  return {
    async file(job) {
      const [width, height] = PIXEL_SIZE[job.kind], seed = parseInt(job.id.replace(/[^0-9a-f]/g, "").slice(0, 8) || "0", 16);
      const r = await fileBackground(jobDeps(), backgroundJob(job.input.colors, { width, height }, "sd15", seed), PIXELS_TEAM);
      return r.kind === "quota" ? null : r.row.id;
    },
    async read(id) {
      const d = jobDeps(), b = await readBackground(d, id);
      if (b && !b.done) return { done: false };
      const shown = b?.up?.status === "verified" ? b.up : b?.row;
      const bytes = shown?.status === "verified" && shown.outputUrl ? await d.net.output(shown.outputUrl) : null;
      if (!bytes || !shown) return { done: true, file: null, size: "", receipt: null };
      const type = bytes[0] === 0x89 ? "image/png" : bytes[0] === 0xff ? "image/jpeg" : "image/webp";
      return { done: true, file: new Blob([new Uint8Array(bytes)], { type }), size: `${shown.params.width} × ${shown.params.height}`, receipt: `${SITE.url}/compute/r/${b!.row.id}` };
    },
  };
}

/** The real queue, holder check, points and Telegram. Null while storage or points are off. */
export function pixelDeps(): PixelDeps | null {
  const store = pixelStore(), points = pointStore(), bot = telegram();
  if (!store || !points) return null;
  return {
    store, access: canDraw, gpu: gpuBackup(), team: isTeam, library: libraryStore() ?? undefined,
    points: { add: (ref, w, n) => points.add("pixel", ref, w, n), take: (ref) => points.take("pixel", ref), since: (w, s) => points.since(w, "pixel", s) },
    send: async (job, file, caption) => !!bot && sendJob(bot.token, job, file, caption),
    say: async (job, html) => { if (bot && job.chat) await say(bot, job.chat, html); },
  };
}
