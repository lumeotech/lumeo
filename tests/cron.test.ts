import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runCron, type CronEnv } from "../cloudflare/cron.ts";
import { CRON_MINUTES, untilNextRun } from "../src/lib/cron.ts";
import { moreToDiscover } from "../src/server/chain-hub/service.ts";

const ENV: CronEnv = { CRON_SECRET: "s", VAULT_ADDRESS: "0x1", LUMEO_START_BLOCK: "1", PIXEL_REWARDS: "0x2", SITE_URL: "https://lumeo.test" };
/** Runs the cron against steps that have `work[path]` rounds of work left; every call takes `ms`. */
async function run(work: Record<string, number>, o: { env?: CronEnv; ms?: number; fail?: string } = {}) {
  const calls: string[] = [], left = { ...work };
  let clock = 0;
  const log = console.log, error = console.error;
  console.log = console.error = () => {};
  try {
    await runCron(o.env ?? ENV, "x", async (req) => {
      const path = req.url.replace("https://lumeo.test", "");
      assert.equal(req.method, "POST");
      assert.equal(req.headers.get("authorization"), "Bearer s");
      calls.push(path);
      clock += o.ms ?? 1000;
      if (path === o.fail) return new Response("{}", { status: 500 });
      left[path] = (left[path] ?? 0) - 1;
      return Response.json({ more: left[path] > 0 });
    }, () => clock);
  } finally { console.log = log; console.error = error; }
  return { calls, n: (p: string) => calls.filter((c) => c === p).length };
}
const RADAR = "/api/chain-hub/discover?step=radar", VAULT = "/api/vault/tick", HUB = "/api/chain-hub/discover";

test("cron: wrangler.jsonc runs it as often as the site says", () => {
  assert.match(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"), new RegExp(`"crons": \\["\\*/${CRON_MINUTES} \\* \\* \\* \\*"\\]`));
});

test("cron: with nothing waiting each step is asked once, pixel share twice", async () => {
  const r = await run({});
  assert.deepEqual(r.calls, [VAULT, "/api/pixels/tick", HUB, `${HUB}?step=kit`, `${HUB}?step=prove`, `${HUB}?step=alarm`, `${HUB}?step=push`, RADAR, "/api/pixels/tick", "/api/pixels/settle", "/api/telegram/week"]);
});

test("cron: a step with more to do is asked again, and a busy half hour of launches is checked whole", async () => {
  const r = await run({ [VAULT]: 2, [HUB]: 3, [RADAR]: 14 });
  assert.deepEqual([r.n(VAULT), r.n(HUB), r.n(RADAR)], [2, 3, 14], "14 calls of 3 checks: 42 launches, 80 an hour come in at most");
});

test("cron: never more than 31 calls, and the last steps always get their turn", async () => {
  for (const X_CLIENT_ID of [undefined, "id"]) {
    const r = await run(Object.fromEntries([VAULT, HUB, `${HUB}?step=kit`, `${HUB}?step=prove`, RADAR, "/api/pixels/settle"].map((p) => [p, 99])), { env: { ...ENV, X_CLIENT_ID } });
    assert.equal(r.calls.length, 31);
    assert.deepEqual(r.calls.slice(-5), ["/api/pixels/tick", "/api/pixels/settle", "/api/pixels/settle", "/api/pixels/settle", "/api/telegram/week"]);
    assert.ok(r.n(RADAR) >= 4);
  }
});

test("cron: slow steps are not repeated after ten minutes, and a failing one does not stop the rest", async () => {
  const slow = await run({ [VAULT]: 99, [HUB]: 99, [RADAR]: 99 }, { ms: 110_000 });
  assert.deepEqual([slow.n(VAULT), slow.n(HUB), slow.n(RADAR)], [6, 1, 1]);
  const failed = await run({ [VAULT]: 99 }, { fail: VAULT });
  assert.equal(failed.n(VAULT), 1);
  assert.equal(failed.calls.at(-1), "/api/telegram/week");
});

test("cron: a kept copy lasts until 5 minutes into the next run", () => {
  const at = (t: string) => untilNextRun(Date.parse(`2026-12-26T${t}Z`));
  assert.deepEqual([at("10:00:00"), at("10:04:59"), at("10:05:00"), at("10:20:00"), at("10:34:59"), at("10:35:00")], [300, 1, 1800, 900, 1, 1800]);
});

test("cron: discovery has more to do after a full scan, lookup or refresh", () => {
  const r = { scanned: [1, 14_000] as [number, number], pools: 9, checked: 12, added: 0, refreshed: 7 };
  assert.equal(moreToDiscover(r), false);
  assert.equal(moreToDiscover({ ...r, scanned: null }), false);
  for (const x of [{ scanned: [1, 38_000] as [number, number] }, { checked: 90 }, { refreshed: 30 }]) assert.equal(moreToDiscover({ ...r, ...x }), true);
});
