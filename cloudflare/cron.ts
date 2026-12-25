// What the Cron Trigger does. Each step is a request through the self service binding, so it gets its own allowance of
// outgoing calls (Workers Free: 50). A step that answers `more: true` has work left and is asked again, because the runs
// are far apart (src/lib/cron.ts); all steps share one budget, as a run may start 32 Worker invocations.
export type CronEnv = { CRON_SECRET?: string; VAULT_ADDRESS?: string; LUMEO_START_BLOCK?: string; X_CLIENT_ID?: string; PIXEL_REWARDS?: string; SITE_URL?: string };

const CALLS = 31;
/** After this long a step is not asked again: a run may take 15 minutes, and the database should get to sleep. */
const STOP_MS = 10 * 60_000;
/** Kept for the steps after the radar: pixel share, its rewards (up to three times), the Monday message. */
const LAST = 5;

export async function runCron(env: CronEnv, cron: string, send: (req: Request) => Promise<Response>, now: () => number = Date.now): Promise<void> {
  let left = CALLS;
  const end = now() + STOP_MS;

  /** One authorized request to a tick route; logs its answer. True when the step has more to do. */
  const call = async (path: string, tag: string): Promise<boolean> => {
    left--;
    try {
      const res = await send(new Request(`${env.SITE_URL || "https://lumeo.technology"}${path}`, {
        method: "POST",
        headers: { authorization: `Bearer ${env.CRON_SECRET}`, "user-agent": "lumeo-cron/1" },
      }));
      const body = await res.text();
      const line = `[${tag}] ${res.status}: ${body.slice(0, 300)}`;
      if (!res.ok) { console.error(line); return false; }
      console.log(line);
      return (JSON.parse(body) as { more?: boolean }).more === true;
    } catch (e) {
      console.error(`[${tag}] failed: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    }
  };
  const repeat = async (path: string, tag: string, most: number) => {
    for (let i = 1; i <= most; i++) if (!(await call(path, `${tag} ${i}`)) || now() > end) return;
  };

  // The vault tick is not called at all while its settings are missing: it could only answer "not set".
  if (env.VAULT_ADDRESS && env.LUMEO_START_BLOCK) await repeat("/api/vault/tick", `vault ${cron} tick`, 6);
  else console.log(`[vault] ${!env.VAULT_ADDRESS ? "VAULT_ADDRESS" : "LUMEO_START_BLOCK"} is not set: tick skipped`);
  if (env.X_CLIENT_ID) await call("/api/x/tick", `x ${cron}`);
  // Twice a run: first to hand asks nobody drew to a GPU node, at the end to send what the node has drawn by then.
  await call("/api/pixels/tick", "pixel share");
  await repeat("/api/chain-hub/discover", "chain-hub", 5);
  await repeat("/api/chain-hub/discover?step=kit", "chain-hub kit", 4);
  await repeat("/api/chain-hub/discover?step=prove", "brand alarm proof", 3);
  await call("/api/chain-hub/discover?step=alarm", "brand alarm");
  await call("/api/chain-hub/discover?step=push", "github pushes");
  await repeat("/api/chain-hub/discover?step=radar", "copycat radar", left - LAST);
  await call("/api/pixels/tick", "pixel share");
  // Credits ended hours of Pixel share in $LUMEO; skipped until the PIXEL_REWARDS secret is set.
  if (env.PIXEL_REWARDS) await repeat("/api/pixels/settle", "pixel rewards", 3);
  await call("/api/telegram/week", "monday message");
}
