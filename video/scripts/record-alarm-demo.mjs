// Pictures for AlarmDemo.tsx from the live site, one per step of turning on Brand alarm, and where each button sits.
// The pages and their words are the live ones. Only the answers to the claim and to the alarm switch are made here, so
// nothing is claimed or changed on the site: every POST is answered in this script and never sent.
// The contract address and the owner key are hidden in the pictures.
// Needs playwright-core, sharp and Edge. Usage: node scripts/record-alarm-demo.mjs <playwright dir> [base url]
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const [pw, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(`${pw}/x.js`)("playwright-core");
const out = fileURLToPath(new URL("../public/alarm-demo/", import.meta.url));
const TOKEN = "0x5be717bedbd31be918e7ba830da24b851055454d";
mkdirSync(out, { recursive: true });
const { project } = await (await fetch(`${base}/api/chain-hub/${TOKEN}`)).json();
const claimed = { ...project, claim: { method: "dns", subject: "lumeo.technology", at: new Date().toISOString() } };
let on = false, isClaimed = false;
const browser = await chromium.launch({ channel: "msedge", args: ["--hide-scrollbars"] });
const page = await (await browser.newContext({ viewport: { width: 1180, height: 760 }, deviceScaleFactor: 2, reducedMotion: "reduce" })).newPage();
page.setDefaultTimeout(60000);
await page.route("**/api/**", async (route) => {
  const r = route.request(), json = (body) => route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  if (r.method() === "GET") return isClaimed && r.url().includes(`/api/chain-hub/${TOKEN}`) ? json({ project: claimed, alikes: [], live: null }) : route.continue();
  const body = JSON.parse(r.postData() || "{}");
  if (body.action === "claim") { isClaimed = true; return json({ project: claimed }); }
  if (body.action === "alarm") return json({ ok: true, on, link: on ? null : "https://t.me/LumeoTechBot" });
  return route.abort();
});
const HIDE = `nextjs-portal,header:has(nav){display:none!important} input{caret-color:transparent!important} *{scroll-behavior:auto!important}`;
const tidy = async () => {
  await page.addStyleTag({ content: HIDE });
  await page.evaluate((token) => {
    for (const e of document.querySelectorAll("button,a,span,div")) if (/0x5be7/i.test(`${e.getAttribute("aria-label") ?? ""} ${e.title ?? ""}`) && e.children.length < 6) e.style.display = "none";
    const short = `${token.slice(0, 6)}…${token.slice(-4)}`;
    for (const b of document.querySelectorAll("button,a")) if (b.textContent.includes(short) && b.textContent.length < 60) b.style.display = "none";
    // The film is about the name, so the market figures stay out of it.
    for (const p of document.querySelectorAll("p,span")) if (/24h volume/.test(p.textContent) && p.textContent.length < 60) p.style.visibility = "hidden";
    const figure = [...document.querySelectorAll("header div")].find((d) => /^Volume, 24 hours/.test(d.textContent)); if (figure) figure.style.display = "none";
    for (const t of document.querySelectorAll("svg text, svg tspan")) if (/0x5be7/i.test(t.textContent)) t.textContent = "";
    for (const c of document.querySelectorAll("code")) {
      if (/^[A-Za-z0-9_-]{24,}$/.test(c.textContent)) c.textContent = "•".repeat(43); // the owner key
      if (c.textContent.includes("lumeo-claim=")) c.textContent = c.textContent.replace(/lumeo-claim=0x\w+;key=\w+/, "lumeo-claim=0x…;key=…");
    }
  }, TOKEN);
};
const spots = {};
const shot = async (name, targets = {}) => {
  await tidy(); await page.mouse.move(2, 2); await page.waitForTimeout(350);
  for (const [k, el] of Object.entries(targets)) { const b = await el.boundingBox(); spots[k] = [b.x, b.y, b.width, b.height].map(Math.round); }
  writeFileSync(`${out}${name}.webp`, await sharp(await page.screenshot()).webp({ quality: 90 }).toBuffer());
  if ((await page.locator("body").innerText()).toLowerCase().includes("5be717bed")) console.log("CA text on the page in", name);
};
const top = (el, y) => el.evaluate((e, y) => window.scrollTo(0, window.scrollY + e.getBoundingClientRect().top - y), y);

await page.goto(`${base}/hub/robinhood`, { waitUntil: "load" });
await page.waitForTimeout(2500);
const search = page.locator("input[type=search]");
await top(search, 130);
await shot("find-0", { search });
for (const [i] of [..."Lumeo"].entries()) { await search.fill("Lumeo".slice(0, i + 1)); await page.waitForTimeout(500); await page.evaluate(() => document.activeElement?.blur()); await shot(`find-${i + 1}`); }
await shot("find-5", { row: page.locator(`a[href*="${TOKEN}"]`).first() });

await page.goto(`${base}/hub/robinhood/${TOKEN}`, { waitUntil: "load" });
const claim = page.getByRole("button", { name: "Claim this brand" }).first();
await claim.waitFor(); await page.waitForTimeout(3000);
await top(claim, 220);
await shot("page", { claim });
await claim.click();
const panel = page.locator("section#claim"); await panel.waitFor(); await page.waitForTimeout(600);
await top(panel, 46);
await shot("claim", { key: page.getByRole("button", { name: "Key file" }), site: panel.getByRole("tab").nth(0), x: panel.getByRole("tab").nth(1), wallet: panel.getByRole("tab").nth(2), record: panel.locator("code").nth(2), check: page.getByRole("button", { name: "Check and claim" }) });
await page.getByRole("button", { name: "Check and claim" }).click();
await page.getByText("Claimed by the team.").waitFor();
await page.getByRole("button", { name: "Cancel" }).or(page.getByRole("button", { name: "Close" })).first().click().catch(() => {});
await page.waitForTimeout(800);
await top(page.getByText("Claimed by the team."), 90);
await shot("claimed", { note: page.locator("[role=note]").first() });
const alarm = page.locator("section[aria-labelledby=alarm]"), connect = page.getByRole("link", { name: "Connect Telegram" });
await connect.waitFor(); await top(alarm, 230);
await shot("alarm-off", { connect, off: connect.locator("xpath=ancestor::div[@aria-live]") });
on = true;
await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
const turn = page.getByRole("button", { name: "Turn off" }); await turn.waitFor(); await top(alarm, 230);
await shot("alarm-on", { on: turn.locator("xpath=ancestor::div[@aria-live]") });
writeFileSync(new URL("../src/alarm-demo-spots.json", import.meta.url), `${JSON.stringify(spots)}\n`);
console.log(JSON.stringify(spots));
await browser.close();
