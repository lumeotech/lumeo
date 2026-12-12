// Makes the calls the MCP film shows and saves the answers as they came: one refusal (an X banner), then the same
// sentence as a 16:9 post in every ready-made kit. The film reads its words, checks and pictures from these files only.
// Run: node scripts/mcp-calls.mjs [origin]  ->  ../brand/x/mcp-fun-fact/v2/calls.json and one PNG per returned image.
// The origin defaults to the live site; pass http://localhost:3107 for a local build. The pictures are captures of the
// returned links in Edge, so they need playwright-core: PLAYWRIGHT_CORE=<path to playwright-core>.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";

const origin = process.argv[2] ?? "https://lumeo.technology", endpoint = `${origin}/api/mcp`, dir = new URL("../../brand/x/mcp-fun-fact/v2/", import.meta.url);
const text = "The new mobile app is open to every workspace on the free plan";
const KITS = ["midnight", "paper", "neon", "forest", "signal", "sunset", "ocean", "mono", "candy", "lime"];

let id = 0;
async function call(args) {
  const request = { jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name: "make_post", arguments: args } };
  const at = new Date().toISOString(), r = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify(request) });
  return { at, status: r.status, request, response: await r.json() };
}

const refused = await call({ text, kit: "midnight", look: "poster", format: "x-banner" });
if (!refused.response.result.isError) throw new Error("the X banner was expected to be refused");
const passed = [];
for (const kit of KITS) passed.push(await call({ text, kit, look: "poster", format: "post-16x9" }));

mkdirSync(dir, { recursive: true });
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const b = await chromium.launch({ channel: "msedge" }), page = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.25 });
for (const c of passed) {
  const { image, checks } = c.response.result.structuredContent, kit = c.request.params.arguments.kit;
  if (checks.length !== 6 || !checks.every((x) => x.pass)) throw new Error(`${kit}: not six passing checks`);
  const r = await page.goto(image, { waitUntil: "networkidle" });
  c.image = { status: r.status(), type: r.headers()["content-type"], layout: r.headers()["x-lumeo-layout"] };
  await page.waitForTimeout(500);
  await page.screenshot({ path: new URL(`${kit}.png`, dir).pathname.slice(1) });
}
await b.close();
writeFileSync(new URL("calls.json", dir), JSON.stringify({ endpoint, refused, passed }, null, 2) + "\n");
console.log(`${endpoint}: 1 refused, ${passed.length} passed`);
