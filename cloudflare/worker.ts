// Worker entry: the OpenNext build of the site, plus the Cron Trigger (wrangler.jsonc "triggers") that runs the
// LumeoVault distributor, the owner's X scheduler (docs/x-scheduler.md) and the Robinhood Chain Hub's discovery
// (docs/chain-hub-plan.md): cloudflare/cron.ts.
// @ts-expect-error: built by `opennextjs-cloudflare build` before wrangler bundles this file.
import { default as handler } from "../.open-next/worker.js";
// @ts-expect-error: written by scripts/static-pages.mjs after the build.
import pages, { buildId } from "../.open-next/pages.js";
import { runCron, type CronEnv } from "./cron.ts";
import { withEdgeCache } from "./edge-cache.ts";
import { staticPage } from "./static-pages.ts";

type Ctx = { waitUntil(p: Promise<unknown>): void };
type Env = CronEnv & { ASSETS?: { fetch(url: string): Promise<Response> }; WORKER_SELF_REFERENCE?: { fetch(req: Request): Promise<Response> } };

export default {
  async fetch(request: Request, env: Env, ctx: Ctx) {
    return (await staticPage(request, pages, env.ASSETS)) ?? withEdgeCache(request, ctx, (caches as unknown as { default: Cache }).default, buildId, () => handler.fetch(request, env, ctx));
  },

  async scheduled(controller: { cron: string; scheduledTime: number }, env: Env, ctx: Ctx) {
    if (!env.CRON_SECRET) {
      console.error("[cron] CRON_SECRET is not set: ticks skipped");
      return;
    }
    await runCron(env, controller.cron, (req) => env.WORKER_SELF_REFERENCE ? env.WORKER_SELF_REFERENCE.fetch(req) : handler.fetch(req, env, ctx));
  },
};
