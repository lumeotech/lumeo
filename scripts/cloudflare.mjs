// Build and deploy Lumeo to Cloudflare Workers (OpenNext):
//   node scripts/cloudflare.mjs build    -> .open-next/
//   node scripts/cloudflare.mjs deploy   -> build, then `wrangler deploy`
//   node scripts/cloudflare.mjs preview  -> build, then run it locally in workerd (wrangler dev)
// NEXT_PUBLIC_* values are inlined at build time, so they are read from wrangler.jsonc "vars" and passed to the build.
import { spawnSync } from "node:child_process";
import { cpSync, readFileSync } from "node:fs";

const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8").replace(/^\s*\/\/.*$/gm, "").replace(/,(\s*[}\]])/g, "$1"));
const publicVars = Object.fromEntries(Object.entries(config.vars ?? {}).filter(([k]) => k.startsWith("NEXT_PUBLIC_")));
const env = { ...process.env, ...publicVars, CF_BUILD: "1", NEXT_TELEMETRY_DISABLED: "1" };

function run(cmd) {
  console.log(`\n> ${cmd}`);
  const r = spawnSync(cmd, { stdio: "inherit", shell: true, env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const task = process.argv[2];
if (!["build", "deploy", "preview"].includes(task)) {
  console.error("Use: node scripts/cloudflare.mjs <build|deploy|preview>");
  process.exit(1);
}
run("node scripts/ocr-assets.mjs");
run("node scripts/scene-embed.mjs");
run("npx opennextjs-cloudflare build");
// The installed app's service worker gets this build's version, so a deploy drops the old caches (update 25).
run("node scripts/sw-version.mjs");
// The prerendered pages and the 404, where cloudflare/memory-cache.ts reads them. OpenNext copies them only for its own
// cache by name; without this every fresh isolate rendered each page again, over the CPU limit of Workers Free (1102).
cpSync(".open-next/cache", ".open-next/assets/cdn-cgi/_next_cache", { recursive: true });
// Pages that never change between builds are served without the app server (cloudflare/static-pages.ts).
run("node scripts/static-pages.mjs");
if (task === "deploy") run("npx wrangler deploy");
if (task === "preview") run("npx wrangler dev --port 8787");
