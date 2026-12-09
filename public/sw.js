/*
 * Lumeo's service worker (update 25): just enough to make Lumeo an installable app, nothing that could serve an old
 * page. Rules (tested in tests/pwa.test.ts):
 * - Pages are never cached. A page always comes from the network; only when the network fails does the offline page
 *   show ("Lumeo needs a connection"). So after a deploy no page can point at chunks that are gone.
 * - Cached: Next's content-hashed files under /_next/static/ (a new deploy gives new names) and the app shell files in
 *   SHELL. Nothing else: never /api, never a proof page (/p/…), never /chart, never another site (chain endpoints,
 *   fonts, AI), never anything but GET.
 * - VERSION is stamped at build time (scripts/sw-version.mjs) with the build id. A new deploy is a new service worker:
 *   it takes over at once and drops every cache of the old one.
 */
const VERSION = "__LUMEO_SW_VERSION__";
const CACHE = `lumeo-${VERSION}`;
const OFFLINE = "/offline.html";
const SHELL = [OFFLINE, "/manifest.webmanifest", "/lumeo-icon.svg", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png", "/icons/icon-96.png", "/icons/apple-touch-icon.png"];
const MAX_ENTRIES = 400;

/** What the worker does with a request: "static" (cache first), "page" (network, offline page on failure) or "pass" (not touched). */
function route(url, method, mode, origin) {
  if (method !== "GET") return "pass";
  const u = new URL(url);
  if (u.origin !== origin) return "pass";
  if (u.pathname.startsWith("/api/") || u.pathname === "/api" || u.pathname.startsWith("/p/") || u.pathname === "/sw.js") return mode === "navigate" ? "page" : "pass";
  if (mode === "navigate") return "page";
  if (u.search) return "pass";
  if (u.pathname.startsWith("/_next/static/") || SHELL.includes(u.pathname)) return "static";
  return "pass";
}

async function trim(cache) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) await cache.delete(k);
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Cloudflare answers /offline.html with a redirect to /offline, and a redirected response cannot answer a page
    // navigation: keep a clean copy of the page instead.
    const res = await fetch(OFFLINE, { cache: "reload" });
    if (!res.ok) throw new Error("the offline page is missing");
    await cache.put(OFFLINE, new Response(await res.blob(), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }));
    await cache.addAll(SHELL.filter((p) => p !== OFFLINE));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("lumeo-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const how = route(req.url, req.method, req.mode, self.location.origin);
  if (how === "page") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE).then((r) => r || Response.error())));
  } else if (how === "static") {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok && res.type === "basic") event.waitUntil(cache.put(req, res.clone()).then(() => trim(cache)));
        return res;
      }),
    );
  }
});
