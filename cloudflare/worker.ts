// Worker entry: the OpenNext build of the site, plus the Cron Trigger (wrangler.jsonc "triggers") that runs the
// LumeoVault distributor, the owner's X scheduler (docs/x-scheduler.md) and the Robinhood Chain Hub's discovery
// (docs/chain-hub-plan.md). Each tick is a request
// through the self service binding, so it gets its own allowance of outgoing calls (Workers Free: 50); while a vault
// tick reports `more`, the next one carries on, up to TICKS_PER_CRON. While VAULT_ADDRESS or LUMEO_START_BLOCK is
// missing the cron does not call the vault tick at all: each call costs CPU and memory in the same isolate that serves
// visitors, and it could only answer "not set". The X tick posts at most one item the owner queued, and is skipped
// until X_CLIENT_ID is set.
// @ts-expect-error: built by `opennextjs-cloudflare build` before wrangler bundles this file.
import { default as handler } from "../.open-next/worker.js";
// @ts-expect-error: written by scripts/static-pages.mjs after the build.
import pages, { buildId } from "../.open-next/pages.js";
import { withEdgeCache } from "./edge-cache.ts";
import { staticPage } from "./static-pages.ts";

type Ctx = { waitUntil(p: Promise<unknown>): void };
type Env = { ASSETS?: { fetch(url: string): Promise<Response> }; CRON_SECRET?: string; VAULT_ADDRESS?: string; LUMEO_START_BLOCK?: string; X_CLIENT_ID?: string; PIXEL_REWARDS?: string; SITE_URL?: string; WORKER_SELF_REFERENCE?: { fetch(req: Request): Promise<Response> } };

const TICKS_PER_CRON = 4;

/** One authorized request to a tick route; logs its answer, returns the body or null when it failed. */
async function call(env: Env, ctx: Ctx, path: string, tag: string): Promise<string | null> {
  const req = new Request(`${env.SITE_URL || "https://lumeo.technology"}${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.CRON_SECRET}`, "user-agent": "lumeo-cron/1" },
  });
  try {
    const res = env.WORKER_SELF_REFERENCE ? await env.WORKER_SELF_REFERENCE.fetch(req) : await handler.fetch(req, env, ctx);
    const body = await res.text();
    const line = `[${tag}] ${res.status}: ${body.slice(0, 300)}`;
    if (!res.ok) { console.error(line); return null; }
    console.log(line);
    return body;
  } catch (e) {
    console.error(`[${tag}] failed: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

async function vault(env: Env, ctx: Ctx, cron: string) {
  if (!env.VAULT_ADDRESS || !env.LUMEO_START_BLOCK) {
    console.log(`[vault] ${!env.VAULT_ADDRESS ? "VAULT_ADDRESS" : "LUMEO_START_BLOCK"} is not set: tick skipped`);
    return;
  }
  for (let i = 0; i < TICKS_PER_CRON; i++) {
    const body = await call(env, ctx, "/api/vault/tick", `vault ${cron} tick ${i + 1}`);
    if (!body || !(JSON.parse(body) as { more?: boolean }).more) return;
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: Ctx) {
    return (await staticPage(request, pages, env.ASSETS)) ?? withEdgeCache(request, ctx, (caches as unknown as { default: Cache }).default, buildId, () => handler.fetch(request, env, ctx));
  },

  async scheduled(controller: { cron: string; scheduledTime: number }, env: Env, ctx: Ctx) {
    if (!env.CRON_SECRET) {
      console.error("[cron] CRON_SECRET is not set: ticks skipped");
      return;
    }
    await vault(env, ctx, controller.cron);
    if (env.X_CLIENT_ID) await call(env, ctx, "/api/x/tick", `x ${controller.cron}`);
    await call(env, ctx, "/api/chain-hub/discover", "chain-hub");
    await call(env, ctx, "/api/chain-hub/discover?step=kit", "chain-hub kit");
    await call(env, ctx, "/api/chain-hub/discover?step=prove", "brand alarm proof");
    await call(env, ctx, "/api/chain-hub/discover?step=alarm", "brand alarm");
    await call(env, ctx, "/api/chain-hub/discover?step=push", "github pushes");
    // Three calls, each its own invocation with its own 50 subrequests (see src/server/radar/service.ts).
    for (let i = 1; i <= 3; i++) await call(env, ctx, "/api/chain-hub/discover?step=radar", `copycat radar ${i}`);
    await call(env, ctx, "/api/pixels/tick", "pixel share");
    // Credits ended hours of Pixel share in $LUMEO; skipped until the PIXEL_REWARDS secret is set.
    if (env.PIXEL_REWARDS) await call(env, ctx, "/api/pixels/settle", "pixel rewards");
    await call(env, ctx, "/api/telegram/week", "monday message");
  },
};
