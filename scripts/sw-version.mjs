// Stamps the service worker with this build's id (update 25), so every deploy ships a new worker that drops the old
// caches. Run after `opennextjs-cloudflare build` (scripts/cloudflare.mjs does): rewrites .open-next/assets/sw.js.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const PLACEHOLDER = "__LUMEO_SW_VERSION__";

export function stamp(source, version) {
  if (!/^[\w.-]{4,80}$/.test(version)) throw new Error(`sw-version: bad version "${version}"`);
  if (source.split(PLACEHOLDER).length !== 2) throw new Error("sw-version: the service worker must hold the version placeholder exactly once");
  return source.replace(PLACEHOLDER, version);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const file = ".open-next/assets/sw.js";
  if (!existsSync(file)) throw new Error(`sw-version: ${file} is missing (public/sw.js not copied by the build?)`);
  const id = existsSync(".next/BUILD_ID") ? readFileSync(".next/BUILD_ID", "utf8").trim() : "";
  const version = `${id || "build"}-${Date.now().toString(36)}`;
  writeFileSync(file, stamp(readFileSync(file, "utf8"), version));
  console.log(`sw-version: ${file} is version ${version}`);
}
