// The live /for/base page for the multichain launch video (MultichainLaunch.tsx): its headline and contract field, one
// picture per typed character, the site header (and its CA chip) left out. The address is made up, so nothing is submitted.
// node scripts/record-multichain.mjs <playwright dir> [base url]
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

export const ADDRESS = "0x8f3a92b1e7d40c95b3e6f21d8a7c4b90e15ac41d";
const [, , pw, base = "https://lumeo.technology"] = process.argv, out = path.resolve(import.meta.dirname, "../public/multichain");
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2.5 })).newPage();
await page.goto(`${base}/for/base`);
await page.waitForTimeout(4000);
const field = page.getByRole("textbox").first(), clip = { x: 228, y: 104, width: 700, height: 340 };
await field.click();
for (let i = 0; i <= ADDRESS.length; i++) {
  await field.fill(ADDRESS.slice(0, i));
  await page.mouse.move(0, 0);
  await page.screenshot({ path: path.join(out, `type-${String(i).padStart(2, "0")}.jpg`), clip, type: "jpeg", quality: 90 });
}
console.log(ADDRESS.length + 1, "pictures");
await browser.close();
