// Copies the pages Next prerendered for good (no revalidation) next to the static assets, with the headers the app
// server would send, so cloudflare/static-pages.ts can answer them without starting that server. Run after
// `opennextjs-cloudflare build` (scripts/cloudflare.mjs does): writes .open-next/assets/_pages/ and .open-next/pages.js.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

/** { "/docs": { headers, segments } } for every page that is the same until the next build. */
export function staticPages(prerender, routes, metaOf) {
  const pages = {};
  for (const [path, r] of Object.entries(prerender.routes)) {
    // `initialStatus` and /_not-found, /_global-error: error pages belong to the app server, which knows the real routes.
    if (r.initialRevalidateSeconds !== false || !r.dataRoute || path.startsWith("/_") || r.initialStatus) continue;
    const meta = metaOf(path);
    const headers = {};
    for (const h of routes.headers ?? []) if (!h.has && !h.missing && new RegExp(h.regex).test(path)) for (const { key, value } of h.headers) headers[key.toLowerCase()] = value;
    for (const [k, v] of Object.entries(meta.headers ?? {})) if (k !== "x-next-cache-tags") headers[k] = v;
    pages[path] = { headers, segments: meta.segmentPaths ?? [] };
  }
  return pages;
}

/** "/" is stored as "index", "/hub/robinhood" as "hub/robinhood". */
export const fileOf = (path) => (path === "/" ? "index" : path.slice(1));

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const app = ".next/server/app/", out = ".open-next/assets/_pages/";
  const json = (f) => JSON.parse(readFileSync(f, "utf8"));
  const pages = staticPages(json(".next/prerender-manifest.json"), json(".next/routes-manifest.json"), (p) => json(`${app}${fileOf(p)}.meta`));
  if (!pages["/"]) throw new Error("static-pages: the home page is not prerendered any more, so nothing would be served without the app server");
  rmSync(out, { recursive: true, force: true });
  // .txt, because the assets service redirects *.html to the address without the extension.
  const copy = (from, to) => { if (!existsSync(app + from)) throw new Error(`static-pages: ${app}${from} is missing`); mkdirSync(dirname(out + to), { recursive: true }); cpSync(app + from, out + to); };
  for (const [path, { segments }] of Object.entries(pages)) {
    const f = fileOf(path);
    copy(`${f}.html`, `${f}/html.txt`);
    copy(`${f}.rsc`, `${f}/rsc.txt`);
    for (const s of segments) copy(`${f}.segments${s}.segment.rsc`, `${f}/segments${s}.txt`);
  }
  writeFileSync(".open-next/pages.js", `export default ${JSON.stringify(pages)};\nexport const buildId = ${JSON.stringify(readFileSync(".next/BUILD_ID", "utf8").trim())};\n`);
  console.log(`static-pages: ${Object.keys(pages).length} pages are served without the app server`);
}
