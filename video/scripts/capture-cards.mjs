// Captures the live Studio card pages (updates 31 to 33) as stills for the light ad visuals.
// Usage: node scripts/capture-cards.mjs <chrome exe> <out dir> [base url]
import puppeteer from "puppeteer-core";
import path from "node:path";

const [exe, out, base = "https://lumeo.technology"] = process.argv.slice(2);
const pages = ["pnl", "stats", "leaderboard", "countdown", "partnership", "milestone", "recap"];
const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--hide-scrollbars", "--force-prefers-reduced-motion"] });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1.5 });
for (const card of pages) {
  await page.goto(`${base}/studio?card=${card}`, { waitUntil: "networkidle0", timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 2500));
  await page.screenshot({ path: path.join(out, `${card}.png`) });
  console.log("shot", card);
}
await browser.close();
