import assert from "node:assert/strict";
import { test } from "node:test";
import { withEdgeCache } from "../cloudflare/edge-cache.ts";

const T = "0x" + "ab".repeat(20);
function setup() {
  const kept = new Map<string, Response>(), wait: Promise<unknown>[] = [];
  const cache = { match: async (k: string) => kept.get(k)?.clone(), put: async (k: string, r: Response) => { kept.set(k, r); } };
  let runs = 0;
  const get = async (path: string, status = 200, method = "GET") => {
    const r = await withEdgeCache(new Request(`https://lumeo.technology${path}`, { method }), { waitUntil: (p) => { wait.push(p); } }, cache, "build1", async () => { runs++; return new Response(`run ${runs}`, { status }); });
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
  assert.equal(await s.get("/api/map"), "run 3");
  assert.equal(await s.get("/api/map?x=1"), "run 3");
  assert.equal(await s.get("/api/hub/orbit/logo"), "run 4");
  assert.equal(await s.get("/api/hub/orbit/logo"), "run 4");
});

test("edge cache: a failed answer is never kept, and nothing else is cached", async () => {
  const s = setup();
  await s.get("/api/chain-hub", 503);
  assert.equal(await s.get("/api/chain-hub"), "run 2");
  for (const p of [`/api/chain-hub/${T}`, "/api/chain-hub/discover", "/api/hub/orbit", "/api/map/x", "/api/x", "/dashboard", "/"]) { const n = s.runs(); await s.get(p); await s.get(p); assert.equal(s.runs(), n + 2, p); }
  const n = s.runs();
  await s.get("/api/chain-hub", 200, "POST");
  assert.equal(s.runs(), n + 1);
  assert.equal(s.kept.size, 1);
});

const TX = "0x" + "ab".repeat(32), PAGE = `https://lumeo.technology/p/${TX}`, OWN = "private, no-cache, no-store, max-age=0, must-revalidate";
const doc = (head: string, main: string) => `<html><head>${head}</head><body><main${main}>x</main></body></html>`;
const GOOD = doc("<title>Proof: 1.00 A burned</title>", ' data-final="true" class="a"');
/** Asks for a page through the cache; `ran` says whether the app server was started. */
function proofs() {
  const kept = new Map<string, Response>();
  const cache = { match: async (k: string) => kept.get(k)?.clone(), put: async (k: string, r: Response) => { kept.set(k, r); } };
  const ask = async (url: string, o: { body?: string; build?: string; status?: number; headers?: Record<string, string> } = {}) => {
    const wait: Promise<unknown>[] = [];
    let ran = false;
    const res = await withEdgeCache(new Request(url, { headers: o.headers }), { waitUntil: (p) => { wait.push(p); } }, cache, o.build ?? "b1", async () => { ran = true; return new Response(o.body ?? GOOD, { status: o.status ?? 200, headers: { "cache-control": OWN, "content-type": "text/html; charset=utf-8" } }); });
    const text = await res.text();
    await Promise.all(wait);
    return { ran, res, text };
  };
  return { ask, kept };
}

test("edge cache: a finished proof page runs once per build, and browsers are told not to keep it", async () => {
  const { ask, kept } = proofs();
  assert.equal((await ask(PAGE)).ran, true);
  assert.match([...kept.values()][0].headers.get("cache-control")!, /^s-maxage=\d+$/);
  const second = await ask(PAGE);
  assert.equal(second.ran, false);
  assert.equal(second.text, GOOD);
  assert.equal(second.res.headers.get("cache-control"), OWN);
  assert.equal(second.res.headers.get("x-own-cache-control"), null);
  assert.match(second.res.headers.get("content-type")!, /^text\/html/);
  assert.equal((await ask(PAGE, { build: "b2" })).ran, true, "a deploy starts over: the kept page names the old build's files");
});

test("edge cache: an error, the rate limit, or a page whose title came late is never kept", async () => {
  const { ask, kept } = proofs();
  await ask(PAGE, { body: doc("<title>Proof · Lumeo</title>", "") }); // could not read the chain
  await ask(PAGE, { body: doc("<title>Proof: 1.00 A burned</title>", "") }); // rate limit: the title is right, the page is not
  await ask(PAGE, { body: doc("", ' data-final="true"') + "<title>Proof: 1.00 A burned</title>" });
  await ask(PAGE, { status: 500 });
  assert.equal(kept.size, 0);
});

test("edge cache: router data, a query and other /p pages always run, also after the document is kept", async () => {
  const { ask, kept } = proofs();
  await ask(PAGE);
  for (const [url, headers] of [[PAGE, { RSC: "1" }], [`${PAGE}?_rsc=a`, { RSC: "1", "Next-Router-Prefetch": "1" }], [`${PAGE}?a=1`, {}], ["https://lumeo.technology/p/pnl/abc", {}], [`https://lumeo.technology/p/${T}`, {}]] as [string, Record<string, string>][]) assert.equal((await ask(url, { headers })).ran, true, url);
  assert.equal(kept.size, 1);
});

test("edge cache: a kept directory keeps its own cache-control", async () => {
  const { ask } = proofs();
  await ask("https://lumeo.technology/api/chain-hub");
  const r = await ask("https://lumeo.technology/api/chain-hub");
  assert.equal(r.ran, false);
  assert.equal(r.res.headers.get("cache-control"), OWN);
});

test("edge cache: the radar's bot API is kept per query, in any parameter order, and answers a poller who has the copy with 304", async () => {
  const kept = new Map<string, Response>(), wait: Promise<unknown>[] = [];
  const cache = { match: async (k: string) => kept.get(k)?.clone(), put: async (k: string, r: Response) => { kept.set(k, r); } };
  let runs = 0;
  const ask = async (path: string, headers: Record<string, string> = {}, status = 200) => {
    const r = await withEdgeCache(new Request(`https://lumeo.technology${path}`, { headers }), { waitUntil: (p) => { wait.push(p); } }, cache, "b1", async () => { runs++; return new Response(`run ${runs}`, { status, headers: { etag: 'W/"c1.2"', "cache-control": "public, max-age=5, s-maxage=10" } }); });
    await r.text();
    await Promise.all(wait);
    return r;
  };
  await ask("/api/radar/feed?calls=copycat&limit=5");
  await ask("/api/radar/feed?limit=5&calls=copycat");
  assert.equal(runs, 1, "the same query in another order is the same copy");
  await ask("/api/radar/feed?limit=6&calls=copycat");
  await ask(`/api/radar/check?token=${T}`);
  assert.equal(runs, 3);
  const r = await ask("/api/radar/feed?calls=copycat&limit=5", { "if-none-match": 'W/"c1.2"' });
  assert.equal(r.status, 304);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.equal(runs, 3);
  await ask("/api/radar/feed?x=1", {}, 503);
  await ask("/api/radar/feed?x=1", {}, 503);
  assert.equal(runs, 5, "a failed answer is not kept");
  const before = runs;
  await ask(`/api/radar/feed?since=${"a".repeat(700)}`);
  await ask(`/api/radar/feed?since=${"a".repeat(700)}`);
  assert.equal(runs, before + 2, "a very long query is never kept");
  await ask("/api/radar"); await ask("/api/radar");
  await ask("/api/radar/widget?handle=own"); await ask("/api/radar/widget?handle=own");
  assert.equal(runs, before + 4, "the older /api/radar and the extension's widget are kept too");
  await ask("/api/radar/widget/logo?u=a"); await ask("/api/radar/widget/logo?u=a");
  assert.equal(runs, before + 6, "the widget's logo proxy is not part of this");
});
