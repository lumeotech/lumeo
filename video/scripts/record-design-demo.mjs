// Pictures for DesignDemo.tsx from the live editor: one picture of the whole window for every second character of the
// sentence as it is typed in Write (public/design-demo/type-00.jpg ...), and the same post in eight languages, translated
// by the editor's own AI and downloaded as a ZIP. No GPU: /api/generate is blocked. Makes one AI text request.
// Needs playwright-core and Edge. Usage: node record-design-demo.mjs <out dir> [base url]
// Then unzip <out dir>/languages.zip and save its PNGs as public/design-demo/<language>.webp, 1000 px wide.
import { chromium } from "playwright-core";
import fs from "node:fs";

const [out, base = "https://www.lumeo.technology"] = process.argv.slice(2);
const SAY = "Our new editor is live: 7 layouts from one sentence";
const LANGS = ["Spanish", "French", "German", "Japanese", "Korean", "Chinese (Simplified)", "Hindi", "Arabic"];
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", args: ["--hide-scrollbars"] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5, acceptDownloads: true, reducedMotion: "reduce" })).newPage();
await page.route("**/api/generate**", (r) => r.abort());
await page.goto(`${base}/design`, { waitUntil: "load", timeout: 180000 });
await page.waitForTimeout(7000);
await page.locator('aside[aria-label="Properties"] select').filter({ has: page.locator('option[value="bands"]') }).selectOption("bands");
await page.click("#dz-say");
await page.fill("#dz-say", "");
await page.waitForTimeout(600);
let n = 0;
const shot = () => page.screenshot({ path: `${out}/type-${String(n++).padStart(2, "0")}.jpg`, type: "jpeg", quality: 88 });
await shot();
for (let i = 0; i < SAY.length; i += 2) {
  await page.keyboard.type(SAY.slice(i, i + 2));
  await page.waitForTimeout(260);
  await shot();
}
await page.click('nav[aria-label="Panels"] button:has-text("Languages")');
await page.waitForTimeout(500);
const panel = page.locator('aside[aria-label="Panel"]');
for (const b of await panel.locator('button[aria-pressed="true"]').all()) await b.click().catch(() => {});
for (const l of LANGS) { const b = panel.locator("button", { hasText: l }).first(); if ((await b.getAttribute("aria-pressed")) !== "true") await b.click(); }
await panel.locator('button:has-text("Translate into")').click();
await page.waitForFunction(() => [...document.querySelectorAll('aside[aria-label="Panel"] input[lang]')].filter((x) => x.value).length >= 16, null, { timeout: 90000 }).catch(() => {});
console.log((await panel.locator("input[lang]").evaluateAll((x) => x.map((e) => `${e.lang}: ${e.value}`))).join("\n"));
await panel.locator('button:has-text("Make")').last().click();
await page.waitForTimeout(6000);
await page.screenshot({ path: `${out}/languages.jpg`, type: "jpeg", quality: 88 });
console.log((await panel.innerText()).split("\n").filter((x) => /fit|fail|shorter/i.test(x)).join(" | "));
const [zip] = await Promise.all([page.waitForEvent("download", { timeout: 90000 }), panel.locator('button:has-text("Download every language")').click()]);
await zip.saveAs(`${out}/languages.zip`);
await browser.close();
