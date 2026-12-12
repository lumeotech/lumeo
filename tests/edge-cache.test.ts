import assert from "node:assert/strict";
import { test } from "node:test";
import { withEdgeCache } from "../cloudflare/edge-cache.ts";

const T = "0x" + "ab".repeat(20);
function setup() {
  const kept = new Map<string, Response>(), wait: Promise<unknown>[] = [];
  const cache = { match: async (k: string) => kept.get(k)?.clone(), put: async (k: string, r: Response) => { kept.set(k, r); } };
  let runs = 0;
  const get = async (path: string, status = 200, method = "GET") => {
    const r = await withEdgeCache(new Request(`https://lumeo.technology${path}`, { method }), { waitUntil: (p) => { wait.push(p); } }, cache, async () => { runs++; return new Response(`run ${runs}`, { status }); });
    await Promise.all(wait);
    return r.text();
  };
  return { get, kept, runs: () => runs };
}

test("edge cache: the directory and a logo run once, whatever the query", async () => {
  const s = setup();
  assert.equal(await s.get("/api/chain-hub"), "run 1");
  assert.equal(await s.get("/api/chain-hub?b=2"), "run 1");
  assert.equal(await s.get(`/api/chain-hub/${T}/logo`), "run 2");
  assert.equal(await s.get(`/api/chain-hub/${T}/logo`), "run 2");
});

test("edge cache: a failed answer is never kept, and nothing else is cached", async () => {
  const s = setup();
  await s.get("/api/chain-hub", 503);
  assert.equal(await s.get("/api/chain-hub"), "run 2");
  for (const p of [`/api/chain-hub/${T}`, "/api/chain-hub/discover", "/api/x", "/dashboard", "/"]) { const n = s.runs(); await s.get(p); await s.get(p); assert.equal(s.runs(), n + 2, p); }
  const n = s.runs();
  await s.get("/api/chain-hub", 200, "POST");
  assert.equal(s.runs(), n + 1);
  assert.equal(s.kept.size, 1);
});
