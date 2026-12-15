import "server-only";
import { hasAccess } from "@/server/holders/access";
import { pointStore } from "@/server/points/store";
import { say, telegram } from "@/server/telegram/alarm";
import type { PixelDeps } from "./service";
import { pixelStore } from "./store";
import { sendJob } from "./telegram";

/** The real queue, holder check, points and Telegram. Null while storage or points are off. */
export function pixelDeps(): PixelDeps | null {
  const store = pixelStore(), points = pointStore(), bot = telegram();
  if (!store || !points) return null;
  return {
    store, access: hasAccess,
    points: { add: (ref, w, n) => points.add("pixel", ref, w, n), take: (ref) => points.take("pixel", ref), since: (w, s) => points.since(w, "pixel", s) },
    send: async (job, file, caption) => !!bot && sendJob(bot.token, job, file, caption),
    say: async (job, html) => { if (bot && job.chat) await say(bot, job.chat, html); },
  };
}
