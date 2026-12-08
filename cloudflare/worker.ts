// Worker entry: the OpenNext build of the site, plus the Cron Trigger (wrangler.jsonc "triggers") that runs the
// LumeoVault distributor. Each tick is a request to /api/vault/tick through the self service binding, so it gets its
// own allowance of outgoing calls (Workers Free: 50); while a tick reports `more`, the next one carries on, up to
// TICKS_PER_CRON. While VAULT_ADDRESS or LUMEO_START_BLOCK is missing the cron does not call the tick at all: each
// call costs CPU and memory in the same isolate that serves visitors, and it could only answer "not set".
// @ts-expect-error: built by `opennextjs-cloudflare build` before wrangler bundles this file.
import { default as handler } from "../.open-next/worker.js";

type Ctx = { waitUntil(p: Promise<unknown>): void };
type Env = { CRON_SECRET?: string; VAULT_ADDRESS?: string; LUMEO_START_BLOCK?: string; SITE_URL?: string; WORKER_SELF_REFERENCE?: { fetch(req: Request): Promise<Response> } };

const TICKS_PER_CRON = 4;

export default {
  fetch(request: Request, env: Env, ctx: Ctx) {
    return handler.fetch(request, env, ctx);
  },

  async scheduled(controller: { cron: string; scheduledTime: number }, env: Env, ctx: Ctx) {
    if (!env.CRON_SECRET) {
      console.error("[vault] CRON_SECRET is not set: tick skipped");
      return;
    }
    if (!env.VAULT_ADDRESS || !env.LUMEO_START_BLOCK) {
      console.log(`[vault] ${!env.VAULT_ADDRESS ? "VAULT_ADDRESS" : "LUMEO_START_BLOCK"} is not set: tick skipped`);
      return;
    }
    const origin = env.SITE_URL || "https://lumeo.technology";
    for (let i = 0; i < TICKS_PER_CRON; i++) {
      const req = new Request(`${origin}/api/vault/tick`, {
        method: "POST",
        headers: { authorization: `Bearer ${env.CRON_SECRET}`, "user-agent": "lumeo-cron/1" },
      });
      try {
        const res = env.WORKER_SELF_REFERENCE ? await env.WORKER_SELF_REFERENCE.fetch(req) : await handler.fetch(req, env, ctx);
        const body = await res.text();
        const line = `[vault] ${controller.cron} tick ${i + 1} ${res.status}: ${body.slice(0, 300)}`;
        if (!res.ok) {
          console.error(line);
          return;
        }
        console.log(line);
        if (!(JSON.parse(body) as { more?: boolean }).more) return;
      } catch (e) {
        console.error(`[vault] tick failed: ${e instanceof Error ? e.message : String(e)}`);
        return;
      }
    }
  },
};
