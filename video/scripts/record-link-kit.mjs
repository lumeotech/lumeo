// The cards in the link-kit video, as Studio's link screen shows them for lumeo.technology.
// From video/: node scripts/record-link-kit.mjs <folder with playwright-core> <studio with the old posts> <studio with the new ones>
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
const [dir, before, now] = process.argv.slice(2), out = "public/link-kit", link = "lumeo.technology";
const { chromium } = createRequire(resolve(dir, "package.json"))("playwright-core");
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu"] });
/** The card on show, alone on the page at 1600 x 900. Without its scene, whose place stays empty for the video to draw in. */
async function card(p, file, bare) {
  await p.evaluate((bare) => {
    const svg = [...document.querySelectorAll('[role="dialog"] svg[viewBox="0 0 1600 900"]')].sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0], c = svg.cloneNode(true);
    if (bare) c.querySelectorAll("image").forEach((x) => { if (/^blob:|\/materials\//.test(x.getAttribute("href"))) x.remove(); });
    c.id = "shot"; c.style.cssText = "position:fixed;left:0;top:0;width:1600px;height:900px;z-index:2147483647";
    const hide = document.createElement("style"); hide.id = "hide"; hide.textContent = "html,body{background:transparent!important}body>*:not(#shot),body>*:not(#shot) *{visibility:hidden!important}";
    document.head.append(hide); document.body.append(c);
  }, bare);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/${file}.png`, omitBackground: true, clip: { x: 0, y: 0, width: 1600, height: 900 } });
  await p.evaluate(() => { document.getElementById("hide").remove(); document.getElementById("shot").remove(); });
}
for (const [site, name] of [[before, "before"], [now, "now"]]) {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await p.goto(`${site}/studio`, { timeout: 120_000 });
  await p.waitForTimeout(6000);
  const field = p.getByPlaceholder(/yoursite/).first();
  if (!(await field.isVisible().catch(() => false))) await p.getByText("New here?").first().click();
  await field.fill(link);
  await p.getByRole("button", { name: /Build my kit/ }).first().click();
  await p.getByText("Check your kit, then save it").waitFor({ timeout: 60_000 });
  await p.waitForTimeout(6000);
  await card(p, name, name === "now");
  await p.close();
}
await b.close();
