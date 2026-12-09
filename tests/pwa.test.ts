import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { installWay } from "../src/lib/pwa.ts";
// @ts-expect-error: a plain .mjs build script
import { PLACEHOLDER, stamp } from "../scripts/sw-version.mjs";

const ORIGIN = "https://lumeo.technology";
const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));

/** Width and height from a PNG's IHDR. */
function pngSize(path: string): [number, number] {
  const b = readFileSync(path);
  assert.equal(b.toString("ascii", 1, 4), "PNG", `${path} is a PNG`);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

test("manifest: an installable standalone app with the brand's colors, and nothing about a token", () => {
  assert.equal(manifest.name, "Lumeo");
  assert.equal(manifest.short_name, "Lumeo");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/studio");
  assert.equal(manifest.scope, "/");
  assert.ok(manifest.id);
  assert.equal(manifest.theme_color, "#0b0a0a");
  assert.equal(manifest.background_color, "#0b0a0a");
  const words = JSON.stringify([manifest.name, manifest.short_name, manifest.description, manifest.shortcuts, manifest.screenshots.map((s: { label: string }) => s.label)]);
  assert.ok(!/token|ticker|vault|tokenomic|burn|\$[A-Z]/i.test(words) && !/LUMEO/.test(words), words);
});

test("manifest: 192, 512 and maskable icons, shortcuts and screenshots exist at the sizes they claim", () => {
  const icons = manifest.icons as { src: string; sizes: string; purpose: string }[];
  for (const want of ["192x192", "512x512"]) assert.ok(icons.some((i) => i.sizes === want && i.purpose === "any"), want);
  assert.ok(icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable"));
  const files = [...icons, ...manifest.shortcuts.flatMap((s: { icons: { src: string; sizes: string }[] }) => s.icons), ...manifest.screenshots];
  for (const f of files) {
    const path = `public${f.src}`;
    assert.ok(existsSync(path), path);
    assert.equal(pngSize(path).join("x"), f.sizes, path);
  }
  assert.deepEqual(manifest.shortcuts.map((s: { url: string }) => s.url), ["/studio", "/design", "/check"]);
  assert.ok(manifest.screenshots.some((s: { form_factor: string }) => s.form_factor === "wide"));
  assert.ok(manifest.screenshots.some((s: { form_factor: string }) => s.form_factor === "narrow"));
  assert.ok(existsSync("public/icons/apple-touch-icon.png") && pngSize("public/icons/apple-touch-icon.png").join("x") === "180x180");
});

/** The service worker run in a sandbox, with a fake network and cache storage. */
function loadSw(network: (url: string) => Response | Promise<Response>) {
  const stores = new Map<string, Map<string, Response>>();
  const puts: string[] = [];
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!;
    return {
      match: async (r: Request | string) => m.get(typeof r === "string" ? new URL(r, ORIGIN).href : r.url)?.clone(),
      put: async (r: Request | string, res: Response) => { const u = typeof r === "string" ? new URL(r, ORIGIN).href : r.url; puts.push(u); m.set(u, res); },
      addAll: async (urls: string[]) => { for (const u of urls) m.set(new URL(u, ORIGIN).href, new Response("shell")); },
      keys: async () => [...m.keys()].map((u) => new Request(u)),
      delete: async (r: Request) => m.delete(r.url),
    };
  };
  const handlers: Record<string, (e: unknown) => void> = {};
  const self = {
    location: new URL(ORIGIN),
    addEventListener: (t: string, f: (e: unknown) => void) => { handlers[t] = f; },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  const caches = {
    open, keys: async () => [...stores.keys()], delete: async (n: string) => stores.delete(n),
    match: async (r: string) => { for (const n of stores.keys()) { const hit = await (await open(n)).match(r); if (hit) return hit; } return undefined; },
  };
  const ctx = vm.createContext({ self, caches, URL, Request, Response, Promise, fetch: async (r: Request | string) => network(typeof r === "string" ? new URL(r, ORIGIN).href : r.url) });
  vm.runInContext(readFileSync("public/sw.js", "utf8"), ctx);
  /** Dispatches a fetch; resolves with the response, or null when the worker leaves the request alone. */
  const fetchEvent = async (url: string, init: { method?: string; mode?: string } = {}) => {
    let answered = null as Promise<Response> | null;
    const waits: Promise<unknown>[] = [];
    const request = Object.assign(new Request(url, { method: init.method ?? "GET" }), {});
    Object.defineProperty(request, "mode", { value: init.mode ?? "cors" });
    handlers.fetch({ request, respondWith: (p: Promise<Response>) => { answered = p; }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    const res = answered ? await answered : null;
    await Promise.all(waits);
    return res;
  };
  const lifecycle = async (t: "install" | "activate") => { const waits: Promise<unknown>[] = []; handlers[t]({ waitUntil: (p: Promise<unknown>) => waits.push(p) }); await Promise.all(waits); };
  return { route: ctx.route as (u: string, m: string, mode: string, o: string) => string, fetchEvent, lifecycle, stores, puts };
}

test("service worker rules: only hashed static files and the shell are cached; /api, proof pages and other sites never", () => {
  const { route } = loadSw(() => new Response("x"));
  const r = (path: string, mode = "cors", method = "GET") => route(path.startsWith("http") ? path : ORIGIN + path, method, mode, ORIGIN);
  assert.equal(r("/_next/static/chunks/app/page-3f2a.js"), "static");
  assert.equal(r("/_next/static/media/font.woff2"), "static");
  assert.equal(r("/icons/icon-192.png"), "static");
  assert.equal(r("/offline.html"), "static");
  for (const p of ["/api/proof/0xabc", "/api/ai/brief", "/api/v1/formats", "/api", "/p/0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13", "/chart?t=0x1&a=1", "/studio?_rsc=1x", "/sw.js", "/ocr/eng.traineddata", "/badge/verified-dark.svg"]) {
    assert.equal(r(p), "pass", p);
  }
  for (const p of ["/studio", "/design", "/p/0xabc", "/chart?t=0x1", "/api/vault"]) assert.equal(r(p, "navigate"), "page", p);
  assert.equal(r("/_next/static/chunks/a.js", "cors", "POST"), "pass");
  assert.equal(r("https://robinhood.drpc.org/"), "pass");
  assert.equal(r("https://fonts.gstatic.com/s/x.woff2"), "pass");
});

test("service worker: pages come from the network and are never stored; offline shows the offline page", async () => {
  let online = true;
  const sw = loadSw((url) => {
    if (!online) throw new TypeError("offline");
    const offline = url.endsWith("/offline.html");
    const res = new Response(url.includes("/_next/") ? "chunk" : offline ? "<html>needs a connection</html>" : "<html>page</html>", { status: 200 });
    Object.defineProperty(res, "type", { value: "basic" }); // a same-origin answer, as in a browser
    // Cloudflare serves /offline.html through a redirect to /offline.
    if (offline) Object.defineProperty(res, "redirected", { value: true });
    return res;
  });
  await sw.lifecycle("install");
  assert.deepEqual(sw.puts, [`${ORIGIN}/offline.html`], "install keeps a clean copy of the offline page");
  sw.puts.length = 0;
  const page = await sw.fetchEvent(`${ORIGIN}/studio`, { mode: "navigate" });
  assert.equal(await page!.text(), "<html>page</html>");
  const proof = await sw.fetchEvent(`${ORIGIN}/p/0xabc`, { mode: "navigate" });
  assert.equal(await proof!.text(), "<html>page</html>");
  assert.equal(await sw.fetchEvent(`${ORIGIN}/api/ai/brief`), null, "an API call is left to the browser");
  assert.deepEqual(sw.puts, [], "no page and no API answer was stored");
  const chunk = `${ORIGIN}/_next/static/chunks/app-1a2b.js`;
  assert.equal(await (await sw.fetchEvent(chunk))!.text(), "chunk");
  assert.deepEqual(sw.puts, [chunk], "a hashed chunk is kept");
  online = false;
  const off = await sw.fetchEvent(`${ORIGIN}/design`, { mode: "navigate" });
  assert.equal(off!.redirected, false, "a redirected response would fail the navigation");
  assert.equal(await off!.text(), "<html>needs a connection</html>", "the precached offline page");
  assert.equal(await (await sw.fetchEvent(chunk))!.text(), "chunk", "a kept chunk still loads offline");
});

test("service worker: a new version drops the old caches, so no old chunk outlives a deploy", async () => {
  const sw = loadSw(() => new Response("chunk", { status: 200 }));
  // Stand-in for basic (same-origin) responses: the fake network's responses have type "default".
  sw.stores.set("lumeo-old-build", new Map([[`${ORIGIN}/_next/static/chunks/old.js`, new Response("old")]]));
  sw.stores.set("someone-else", new Map());
  await sw.lifecycle("install");
  await sw.lifecycle("activate");
  const names = [...sw.stores.keys()];
  assert.ok(!names.includes("lumeo-old-build"));
  assert.ok(names.includes("someone-else"), "caches that are not Lumeo's are left alone");
  assert.deepEqual(names.filter((n) => n.startsWith("lumeo-")), [`lumeo-${PLACEHOLDER}`]);
});

test("the build stamps the worker's version exactly once", () => {
  const src = readFileSync("public/sw.js", "utf8");
  const out = stamp(src, "AbC123-lx9");
  assert.ok(out.includes('const VERSION = "AbC123-lx9";'));
  assert.ok(!out.includes(PLACEHOLDER));
  assert.throws(() => stamp(out, "again-1234"), /exactly once/);
  assert.throws(() => stamp(src, "bad version!"), /bad version/);
  assert.match(readFileSync("scripts/cloudflare.mjs", "utf8"), /opennextjs-cloudflare build"\);\s*\n(\/\/.*\n)?run\("node scripts\/sw-version\.mjs"\)/);
});

test("install button: a real prompt where offered, steps on Safari, nothing on Firefox or once installed", () => {
  const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const SAFARI_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const FIREFOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";
  const CHROME_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  assert.equal(installWay(CHROME, 0, false, true), "prompt");
  assert.equal(installWay(CHROME, 0, false, false), "none", "no offer yet (or already installed)");
  assert.equal(installWay(CHROME_MAC, 0, false, false), "none");
  assert.equal(installWay(SAFARI_MAC, 0, false, false), "safari-mac");
  assert.equal(installWay(SAFARI_MAC, 5, false, false), "ios", "an iPad asks for the desktop site");
  assert.equal(installWay(IPHONE, 5, false, false), "ios");
  assert.equal(installWay(FIREFOX, 0, false, false), "none");
  assert.equal(installWay(CHROME, 0, true, true), "none", "already running as the app");
});
