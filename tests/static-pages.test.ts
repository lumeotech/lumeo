import assert from "node:assert/strict";
import { test } from "node:test";
import { staticPage } from "../cloudflare/static-pages.ts";
// @ts-expect-error: a plain script without types.
import { staticPages } from "../scripts/static-pages.mjs";

const pages = { "/": { headers: { "x-nextjs-stale-time": "300", "x-content-type-options": "nosniff" }, segments: ["/_tree", "/__PAGE__"] }, "/hub/robinhood": { headers: {}, segments: ["/_tree"] } };
const assets = { fetch: async (url: string) => new Response(new URL(url).pathname) };
const ask = (path: string, headers: Record<string, string> = {}, method = "GET", a: { fetch(u: string): Promise<Response> } | undefined = assets) => staticPage(new Request(`https://lumeo.technology${path}`, { method, headers }), pages, a);

test("static pages: the document and the router's data come from their own files", async () => {
  const html = (await ask("/?ref=x"))!;
  assert.equal(await html.text(), "/_pages/index/html.txt");
  assert.equal(html.headers.get("content-type"), "text/html; charset=utf-8");
  assert.equal(html.headers.get("x-content-type-options"), "nosniff");
  assert.match(html.headers.get("vary")!, /rsc/);
  const rsc = (await ask("/hub/robinhood?_rsc=a", { RSC: "1", "Next-Router-Prefetch": "1" }))!;
  assert.equal(await rsc.text(), "/_pages/hub/robinhood/rsc.txt");
  assert.equal(rsc.headers.get("content-type"), "text/x-component");
  const tree = (await ask("/?_rsc=a", { RSC: "1", "Next-Router-Segment-Prefetch": "/_tree" }))!;
  assert.equal(await tree.text(), "/_pages/index/segments/_tree.txt");
  assert.equal(tree.headers.get("x-nextjs-postponed"), "2");
  assert.equal(tree.headers.get("x-nextjs-stale-time"), null);
  assert.equal(await (await ask("/", {}, "HEAD"))!.text(), "");
});

test("static pages: anything else goes to the app server", async () => {
  for (const p of ["/compute", "/index", "/hub/robinhood/", "/constructor", "/_pages/index/html.txt"]) assert.equal(await ask(p), null, p);
  assert.equal(await ask("/", {}, "POST"), null);
  assert.equal(await ask("/", { RSC: "1", "Next-Router-Segment-Prefetch": "/../../x" }), null);
  assert.equal(await staticPage(new Request("https://www.lumeo.technology/"), pages, assets), null);
  assert.equal(await ask("/", {}, "GET", { fetch: async () => new Response("", { status: 404 }) }), null);
  assert.equal(await ask("/", {}, "GET", { fetch: async () => { throw new Error("down"); } }), null);
});

test("static pages: only pages that never change are listed, with the site's headers", () => {
  const route = { initialRevalidateSeconds: false, dataRoute: "/x.rsc" };
  const list = staticPages(
    { routes: { "/": route, "/docs": route, "/news": { ...route, initialRevalidateSeconds: 60 }, "/icon.png": { ...route, dataRoute: null }, "/_not-found": { ...route, initialStatus: 404 } } },
    { headers: [{ regex: "^/docs$", headers: [{ key: "X-A", value: "1" }] }, { regex: "^/docs$", has: [{}], headers: [{ key: "X-B", value: "1" }] }] },
    () => ({ headers: { "x-nextjs-prerender": "1", "x-next-cache-tags": "t" }, segmentPaths: ["/_tree"] }),
  );
  assert.deepEqual(list, { "/": { headers: { "x-nextjs-prerender": "1" }, segments: ["/_tree"] }, "/docs": { headers: { "x-a": "1", "x-nextjs-prerender": "1" }, segments: ["/_tree"] } });
});
