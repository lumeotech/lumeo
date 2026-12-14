// The cards of the SelfReported video, taken from the live Studio at three to seven times screen size: a typed Milestone with its
// Self-reported badge, a Stats card read from the chain with its QR, and the Milestone as a story in six languages.
// node scripts/record-self-reported.mjs <playwright dir> [names, comma-separated] [base]
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const [, , pw, only, base = "https://lumeo.technology"] = process.argv, out = path.resolve(import.meta.dirname, "../public/self-reported");
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core"), sharp = createRequire(path.resolve(import.meta.dirname, "../../package.json"))("sharp");
const CARDS = [
  ["typed", "Milestone"], ["chain", "Stats"],
  ["es", "Milestone", "Forest", "Spanish"], ["ko", "Milestone", "Neon", "Korean"], ["ar", "Milestone", "Paper", "Arabic"],
  ["ja", "Milestone", "Signal", "Japanese"], ["hi", "Milestone", "Lime", "Hindi"], ["de", "Milestone", "Candy", "German"],
];
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu"] });
for (const [id, type, kit, lang] of CARDS.filter(([id]) => !only || only.split(",").includes(id))) {
  const page = await (await browser.newContext({ viewport: { width: 1700, height: lang ? 1400 : 1000 }, deviceScaleFactor: lang ? 3 : 7 })).newPage();
  page.setDefaultTimeout(60_000);
  await page.goto(`${base}/studio`);
  await page.waitForTimeout(3500);
  if (kit) {
    await page.getByRole("button", { name: /^Brand kit/ }).last().click();
    await page.getByRole("button", { name: `Add the ${kit} kit` }).click();
  }
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: /^Card/ }).first().click();
  await page.getByRole("radio", { name: type, exact: true }).click();
  await page.waitForTimeout(800);
  if (type === "Stats") {
    await page.getByText("Use WETH as an example").click();
    await page.getByRole("radio", { name: /hour/i }).click();
    await page.getByRole("button", { name: "Read the chain" }).click();
    await page.getByText("Open the proof page").first().waitFor({ timeout: 180_000 });
  }
  if (lang) {
    await page.getByRole("radio", { name: "9:16 story" }).click();
    const box = page.locator('section[aria-label="Languages"]:visible');
    for (const on of await box.locator('button[aria-pressed="true"].rounded-full').all().then((all) => Promise.all(all.map((x) => x.textContent())))) if (on !== lang) await box.getByRole("button", { name: on, exact: true }).click();
    if ((await box.getByRole("button", { name: lang, exact: true }).getAttribute("aria-pressed")) !== "true") await box.getByRole("button", { name: lang, exact: true }).click();
    const row = box.locator(`button[aria-pressed][aria-label^="${lang}:"]`);
    for (let i = 0; i < 3 && await row.isDisabled(); i++) {
      await box.getByRole("button", { name: /^Translate into/ }).click();
      await page.waitForTimeout(12_000);
    }
    await row.click();
  }
  await page.waitForTimeout(6000); // the figure counts up first
  const stage = await page.evaluateHandle(() => {
    const area = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; };
    return [...document.querySelectorAll('section[aria-label="Layouts"] svg')].sort((a, b) => area(b) - area(a))[0];
  });
  const shot = await stage.asElement().screenshot();
  await sharp(shot).jpeg({ quality: 92 }).toFile(path.join(out, `${id}.jpg`));
  const { width, height } = await sharp(shot).metadata();
  console.log(id, kit ?? "Lumeo sample", lang ?? "", `${width}x${height}`, (await stage.asElement().textContent()).slice(0, 110));
  await page.context().close();
}
await browser.close();
process.exit();
