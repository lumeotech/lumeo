import assert from "node:assert/strict";
import { test } from "node:test";
import { WORKERS_AI_MODEL, backgroundJob, fluxImage, fluxInput } from "../src/lib/background.ts";
import { formatById } from "../src/lib/formats.ts";
import { sha256Hex } from "../src/lib/receipt.ts";
import { createModelsCache, imageModels, type ModelsEntry } from "../src/lib/gpunode-models.ts";
import { signGpuNodePayload, signatureHeader, verifyGpuNodeSignature } from "../src/lib/gpunode-signature.ts";
import { applyEvent, readBackground, upscaleScale, type JobSpec, cacheKey, dailyLimits, fileBackground, median, memoryJobStore, readJob, teamOf, visitorLimits, visitorOf, type JobDeps, type Network } from "../src/server/compute/jobs.ts";

const params = (seed = 7) => backgroundJob(["#0D1B2A", "#3DDC97"], formatById("post-16x9")!, "sdxl", seed);
const PNG = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
const id = (n: number) => "0x" + n.toString(16).padStart(64, "0");

/** A fake network: jobs get ids in order; `states` says what a read of each job answers. */
function fakeNet(over: Partial<Network> = {}) {
  let n = 0;
  const calls = { submit: 0, job: 0, output: 0 };
  const states = new Map<string, { status: string; outputUrl: string | null; note: string | null }>();
  const net: Network = {
    async submit() { calls.submit++; return { jobId: id(++n), status: "queued" }; },
    async job(j) { calls.job++; return states.get(j) ?? { status: "running", outputUrl: null, note: null }; },
    async output() { calls.output++; return PNG; },
    ...over,
  };
  return { net, calls, states };
}

const at = (iso: string) => () => new Date(iso);

test("a webhook settles the job: verified gets Lumeo's own SHA-256 of the output, redelivery changes nothing", async () => {
  const { net, calls } = fakeNet();
  const d: JobDeps = { store: memoryJobStore(), net, now: at("2026-12-11T10:00:00Z") };
  const f = await fileBackground(d, params(), "code:a");
  assert.equal(f.kind, "filed");
  const jobId = f.kind === "filed" ? f.row.id : "";

  d.now = at("2026-12-11T10:00:12Z");
  assert.deepEqual(await applyEvent(d, { id: jobId, status: "verified", output_url: "https://out.example/a.png" }), { known: true, status: "verified" });
  const row = (await d.store.get(jobId))!;
  assert.equal(row.outputSha256, await sha256Hex(PNG));
  assert.equal(row.endedAt, "2026-12-11T10:00:12.000Z");

  await applyEvent(d, { id: jobId, status: "verified", output_url: "https://out.example/a.png" });
  assert.equal(calls.output, 1, "the output is hashed once");
  assert.equal(calls.submit, 1);
  // The studio's read answers from the store, without asking the network.
  assert.equal((await readJob(d, jobId))!.status, "verified");
  assert.equal(calls.job, 0);
  assert.deepEqual(await applyEvent(d, { id: id(99), status: "verified" }), { known: false }, "jobs Lumeo did not file here are skipped");
  assert.deepEqual(await applyEvent(d, null), { known: false });
});

test("failed, disputed or refunded: filed again once, and the retry's failure ends it", async () => {
  for (const bad of ["failed", "disputed", "refunded"]) {
    const { net, calls, states } = fakeNet();
    const d: JobDeps = { store: memoryJobStore(), net };
    const f = await fileBackground(d, params(), "code:a");
    const first = f.kind === "filed" ? f.row.id : "";
    await applyEvent(d, { id: first, status: bad, note: "node went away" });
    const old = (await d.store.get(first))!;
    assert.equal(old.status, bad);
    assert.ok(old.retriedAs && old.retriedAs.startsWith("0x"), `${bad}: a retry was filed`);
    assert.equal(calls.submit, 2);
    // A second delivery of the same event, or the studio's poll, files nothing more.
    await applyEvent(d, { id: first, status: bad });
    assert.equal((await readJob(d, first))!.retriedAs, old.retriedAs);
    assert.equal(calls.submit, 2);
    // The retry fails too: no third job.
    states.set(old.retriedAs!, { status: "failed", outputUrl: null, note: null });
    const r = (await readJob(d, old.retriedAs!))!;
    assert.equal(r.status, "failed");
    assert.equal(r.retryOf, first);
    assert.equal(calls.submit, 2);
  }
});

test("a submit that fails with a 5xx is tried once more; a 4xx is not", async () => {
  let tries = 0;
  const flaky = fakeNet({ async submit() { if (++tries === 1) throw Object.assign(new Error("503"), { status: 503 }); return { jobId: id(5), status: "queued" }; } });
  const f = await fileBackground({ store: memoryJobStore(), net: flaky.net }, params(), "code:a");
  assert.equal(f.kind, "filed");
  assert.equal(tries, 2);

  let paid = 0;
  const empty = fakeNet({ async submit() { paid++; throw Object.assign(new Error("Compute Pass empty"), { status: 402 }); } });
  await assert.rejects(fileBackground({ store: memoryJobStore(), net: empty.net }, params(), "code:a"), /Compute Pass/);
  assert.equal(paid, 1);
});

test("identical jobs are served from the cache: same palette, size and seed, no new job", async () => {
  const { net, calls } = fakeNet();
  const d: JobDeps = { store: memoryJobStore(), net };
  const f = await fileBackground(d, params(7), "code:a");
  const first = f.kind === "filed" ? f.row.id : "";
  // Not cached before it is verified with an output.
  assert.equal((await fileBackground(d, params(7), "code:a")).kind, "filed");
  await applyEvent(d, { id: first, status: "verified", output_url: "https://out.example/a.png" });
  const again = await fileBackground(d, params(7), "code:b");
  assert.equal(again.kind, "cached");
  assert.equal(again.kind === "cached" && again.row.id, first);
  assert.equal(calls.submit, 2);
  assert.equal((await fileBackground(d, params(8), "code:a")).kind, "filed", "another seed is another job");
  assert.equal(await cacheKey(params(7)), await cacheKey(params(7)));
  assert.notEqual(await cacheKey(params(7)), await cacheKey(params(8)));
});

test("daily quota per team and for the deployment, reset at 00:00 UTC", async () => {
  const { net } = fakeNet();
  const d: JobDeps = { store: memoryJobStore(), net, now: at("2026-12-11T23:00:00Z") };
  const limits = { perTeam: 2, total: 3 };
  assert.equal((await fileBackground(d, params(1), "code:a", limits)).kind, "filed");
  assert.equal((await fileBackground(d, params(2), "code:a", limits)).kind, "filed");
  assert.deepEqual(await fileBackground(d, params(3), "code:a", limits), { kind: "quota", scope: "team", limit: 2 });
  assert.equal((await fileBackground(d, params(4), "code:b", limits)).kind, "filed");
  assert.deepEqual(await fileBackground(d, params(5), "code:c", limits), { kind: "quota", scope: "total", limit: 3 });
  d.now = at("2026-12-12T00:00:01Z");
  assert.equal((await fileBackground(d, params(6), "code:a", limits)).kind, "filed");

  assert.deepEqual(dailyLimits({}), { perTeam: 40, total: 200 });
  assert.deepEqual(dailyLimits({ GPU_DAILY_JOBS: "5", GPU_DAILY_TOTAL: "x" }), { perTeam: 5, total: 200 });
  assert.match(await teamOf("secret code"), /^code:[0-9a-f]{16}$/);
  assert.ok(!(await teamOf("secret code")).includes("secret"));
});

test("visitors: a few free renders each, the team keeps its share, and a failed job's second try is not counted", async () => {
  assert.deepEqual(visitorLimits({}), { perTeam: 3, total: 150 });
  assert.deepEqual(visitorLimits({ GPU_DAILY_VISITOR: "0", GPU_DAILY_OPEN: "900" }), { perTeam: 0, total: 200 });
  const day = at("2026-12-14T10:00:00Z"), a = await visitorOf("203.0.113.7", "s", day()), b = await visitorOf("203.0.113.8", "s", day());
  assert.match(a, /^visitor:[0-9a-f]{16}$/);
  assert.notEqual(a, b);
  assert.notEqual(a, await visitorOf("203.0.113.7", "s", at("2026-12-15T10:00:00Z")()), "the same address is someone else the next day");
  assert.notEqual(a, await visitorOf("203.0.113.7", "other", day()));

  const { net } = fakeNet();
  const d: JobDeps = { store: memoryJobStore(), net, now: day };
  const limits = { perTeam: 2, total: 3 };
  const first = await fileBackground(d, params(1), a, limits);
  assert.equal(first.kind === "filed" && first.left, 1);
  await applyEvent(d, { id: first.kind === "filed" ? first.row.id : "", status: "failed" });
  const second = await fileBackground(d, params(2), a, limits);
  assert.equal(second.kind === "filed" && second.left, 0, "the second try of a failed job is free");
  assert.deepEqual(await fileBackground(d, params(3), a, limits), { kind: "quota", scope: "team", limit: 2 });
  assert.equal((await fileBackground(d, params(4), b, limits)).kind, "filed");
  assert.deepEqual(await fileBackground(d, params(5), b, limits), { kind: "quota", scope: "total", limit: 3 });
  assert.equal((await fileBackground(d, params(6), "code:team")).kind, "filed", "the team still renders");
});

test("stats: verified count, median seconds from filing to verified, newest first", async () => {
  const { net } = fakeNet();
  const d: JobDeps = { store: memoryJobStore(), net };
  for (const [i, secs] of [[1, 10], [2, 30], [3, 20]] as const) {
    d.now = at("2026-12-11T10:00:00Z");
    const f = await fileBackground(d, params(i), "code:a");
    d.now = () => new Date(Date.parse("2026-12-11T10:00:00Z") + secs * 1000 + i);
    await applyEvent(d, { id: f.kind === "filed" ? f.row.id : "", status: "verified", output_url: "https://out.example/x.png" });
  }
  const s = await d.store.stats(2);
  assert.equal(s.verified, 3);
  assert.ok(Math.abs(s.medianSeconds! - 20) < 0.01);
  assert.equal(s.recent.length, 2);
  assert.equal("seed" in s.recent[0].params && s.recent[0].params.seed, 2, "the one verified last comes first");
  assert.equal(median([]), null);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test("Workers AI fallback input is the job's prompt only, and only a base64 JPEG comes back", () => {
  const job = params();
  const input = fluxInput(job);
  assert.deepEqual(Object.keys(input).sort(), ["prompt", "steps"]);
  assert.ok(input.prompt.startsWith(job.prompt) && input.prompt.length <= 2048);
  assert.equal(WORKERS_AI_MODEL, "@cf/black-forest-labs/flux-1-schnell");
  const jpeg = "/9j/" + "A".repeat(2000);
  assert.equal(fluxImage({ image: jpeg }), jpeg);
  assert.equal(fluxImage({ image: "iVBORw0KGgo" + "A".repeat(2000) }), null);
  assert.equal(fluxImage({ image: "/9j/<svg onload=alert(1)>" + "A".repeat(2000) }), null);
  assert.equal(fluxImage(null), null);
});

test("the webhook reads the network's own <name>-signature header and still checks the HMAC", () => {
  const secret = "whsec_test", body = '{"event":"job.verified"}', t = 1_800_000_000;
  const value = `t=${t},v1=${signGpuNodePayload(secret, t, body)}`;
  const h = new Headers({ "content-type": "application/json", "Network-Signature": value });
  assert.equal(signatureHeader(h), value);
  assert.equal(verifyGpuNodeSignature(secret, signatureHeader(h), body, t).ok, true);
  assert.equal(signatureHeader(new Headers({ "x-signature": "not the format" })), null);
  assert.equal(signatureHeader(new Headers({ "content-type": "text/plain" })), null);
  assert.equal(verifyGpuNodeSignature(secret, signatureHeader(new Headers({ "x-signature": `t=${t},v1=${"0".repeat(64)}` })), body, t).ok, false);
});

test("upscale: a verified SD 1.5 background is upscaled once from its own output, and the studio waits for it", async () => {
  const specs: JobSpec[] = [];
  const { net, states } = fakeNet();
  const submit = net.submit;
  net.submit = async (spec, nonce) => { specs.push(spec); return submit(spec, nonce); };
  const d: JobDeps = { store: memoryJobStore(), net, upscale: true };
  const sd15 = backgroundJob(["#0D1B2A", "#3DDC97"], formatById("post-16x9")!, "sd15", 3);
  const f = await fileBackground(d, sd15, "code:a");
  const first = f.kind === "filed" ? f.row.id : "";
  assert.equal(specs[0].kind, "image");

  await applyEvent(d, { id: first, status: "verified", output_url: "/api/network/outputs/a.png" });
  assert.equal(specs.length, 2);
  const up = specs[1];
  assert.equal(up.kind, "upscale");
  if (up.kind === "upscale") {
    assert.equal(up.params.model, "realesrgan-x4plus");
    assert.equal(up.params.image, Buffer.from(PNG).toString("base64"), "the input is the verified output, raw base64");
    assert.equal(up.params.scale, upscaleScale(sd15.width, sd15.height));
    assert.deepEqual([up.params.width, up.params.height], [sd15.width, sd15.height]);
  }
  const row = (await d.store.get(first))!;
  assert.ok(row.upscaledAs?.startsWith("0x"));

  // While the upscale runs, the background is shown but not done; once verified, done.
  let b = (await readBackground(d, first))!;
  assert.equal(b.done, false);
  states.set(row.upscaledAs!, { status: "verified", outputUrl: "/api/network/outputs/b.png", note: null });
  b = (await readBackground(d, first))!;
  assert.equal(b.done, true);
  assert.equal(b.up?.outputSha256, await sha256Hex(PNG));
  // Upscales are not counted against the quota or in the stats, and are never retried or upscaled again.
  assert.deepEqual(await d.store.filedSince("2000-01-01T00:00:00.000Z", "code:a"), { team: 1, all: 1 });
  assert.equal((await d.store.stats(10)).verified, 1);
  await applyEvent(d, { id: row.upscaledAs!, status: "failed" });
  assert.equal(specs.length, 2);

  // A failed upscale keeps the SD 1.5 picture and ends.
  const g = await fileBackground(d, backgroundJob(["#111111", "#EEEEEE"], formatById("post-16x9")!, "sd15", 4), "code:a");
  const second = g.kind === "filed" ? g.row.id : "";
  await applyEvent(d, { id: second, status: "verified", output_url: "/api/network/outputs/c.png" });
  const upId = (await d.store.get(second))!.upscaledAs!;
  states.set(upId, { status: "failed", outputUrl: null, note: null });
  b = (await readBackground(d, second))!;
  assert.equal(b.done, true);
  assert.equal(b.row.outputSha256, await sha256Hex(PNG));
});

test("upscale size: 4x when it fits 2048 x 2048, else 2x", () => {
  assert.equal(upscaleScale(512, 512), 4);
  assert.equal(upscaleScale(768, 448), 2);
  assert.equal(upscaleScale(768, 768), 2);
  assert.equal(upscaleScale(4096, 4096), null);
  // SD 1.5 renders 768 on the long side.
  for (const f of ["post-16x9", "square"]) {
    const p = backgroundJob(["#0D1B2A"], formatById(f)!, "sd15", 1);
    assert.equal(Math.max(p.width, p.height), 768, f);
    assert.equal(upscaleScale(p.width, p.height), 2, f);
  }
});

test("upscale input over 500,000 bytes: no upscale job, the SD 1.5 picture is kept and the job is done", async () => {
  const big = new Uint8Array(500_001);
  const { net, calls } = fakeNet({ async output() { return big; } });
  const d: JobDeps = { store: memoryJobStore(), net, upscale: true };
  const f = await fileBackground(d, params(), "code:a");
  const first = f.kind === "filed" ? f.row.id : "";
  await applyEvent(d, { id: first, status: "verified", output_url: "/api/network/outputs/a.png" });
  assert.equal(calls.submit, 1);
  assert.equal((await d.store.get(first))!.upscaledAs, "none");
  assert.equal((await readBackground(d, first))!.done, true);
});

test("the model list is read in the network's live shape (its facts in an object named after it)", () => {
  const live = { object: "list", data: [
    { id: "sd15", object: "model", created: 1, owned_by: "network", network: { kind: "image", listed_usdg: 0.004, unit: "512 × 512 · 20 steps", nodes_online: 1 } },
    { id: "sdxl", object: "model", created: 1, owned_by: "network", network: { kind: "image", listed_usdg: 0.012, unit: "1024²", nodes_online: 0 } },
    { id: "realesrgan-x4plus", object: "model", created: 1, owned_by: "network", network: { kind: "upscale", listed_usdg: 0.002, unit: "upscale", nodes_online: 1 } },
    { id: "byo-1", object: "model", owned_by: "byo", byo: { name: "x" } },
  ] };
  assert.deepEqual(imageModels(live), [{ id: "sd15", nodesOnline: 1 }, { id: "sdxl", nodesOnline: 0 }]);
  assert.deepEqual(imageModels({ data: [{ id: "sd15", gpunode: { kind: "image", nodes_online: 2 } }] }), [{ id: "sd15", nodesOnline: 2 }]);
  assert.deepEqual(imageModels(null), []);
  assert.deepEqual(imageModels({ error: "x" }), []);
});

test("the model list is asked at most once a minute, across isolates, and a failed read is null for that minute", async () => {
  let now = 0, asked = 0, down = false;
  const load = async () => { asked++; if (down) throw new Error("503"); return { data: [{ id: "sd15", network: { kind: "image", nodes_online: asked } }] }; };
  const kept = new Map<string, ModelsEntry>();
  const store = { get: async (k: string) => kept.get(k) ?? null, put: async (k: string, v: ModelsEntry) => void kept.set(k, v) };
  const a = createModelsCache(store, () => now), b = createModelsCache(store, () => now);
  assert.deepEqual(await a(load), [{ id: "sd15", nodesOnline: 1 }]);
  now = 59_999;
  assert.deepEqual(await a(load), [{ id: "sd15", nodesOnline: 1 }]);
  assert.deepEqual(await b(load), [{ id: "sd15", nodesOnline: 1 }], "another isolate reads the shared answer");
  assert.equal(asked, 1);

  now = 60_000;
  down = true;
  assert.equal(await a(load), null, "no answer is null, never the old number");
  assert.equal(await b(load), null);
  assert.equal(asked, 2, "a network in trouble is not asked by every visit");

  now = 120_000;
  down = false;
  const both = await Promise.all([a(load), a(load)]);
  assert.equal(asked, 3, "one request refreshes, the other gets the last answer");
  assert.deepEqual(both, [[{ id: "sd15", nodesOnline: 3 }], null]);
  assert.deepEqual(await createModelsCache(null, () => now)(load), [{ id: "sd15", nodesOnline: 4 }], "works without a shared store");
});
