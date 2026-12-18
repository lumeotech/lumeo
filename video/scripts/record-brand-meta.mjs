// The live easiest path for the brand meta explainer (BrandMeta.tsx), Lumeo's own site as the link: the "Start with your
// logo" field on the home page (one picture per typed character), the kit it reads, Studio after "Save to my kits" and
// its All formats view.
// Every capture leaves out the site header and its CA chip. Nothing is downloaded.
// node scripts/record-brand-meta.mjs <playwright dir> [base url]
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const LINK = "lumeo.technology";
const [, , pw, base = "https://lumeo.technology"] = process.argv, out = path.resolve(import.meta.dirname, "../public/brand-meta");
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })).newPage();
const shot = (name, clip) => page.screenshot({ path: path.join(out, `${name}.jpg`), clip, type: "jpeg", quality: 90 });

await page.goto(base, { waitUntil: "networkidle" });
const field = page.locator('input[placeholder*="@handle"]').first();
await field.scrollIntoViewIfNeeded();
await page.waitForTimeout(800);
const box = await field.boundingBox(), clip = { x: box.x - 140, y: box.y - 190, width: 740, height: 300 };
for (let i = 0; i <= LINK.length; i++) {
  await field.fill(LINK.slice(0, i));
  await page.mouse.move(0, 0);
  await shot(`type-${String(i).padStart(2, "0")}`, clip);
}
const started = Date.now();
await page.getByRole("button", { name: /Build my kit/i }).first().click();
const dialog = page.getByRole("dialog").first();
await dialog.getByText(/Passes the six brand checks/i).waitFor({ timeout: 30_000 });
await page.waitForTimeout(2500);
console.log("kit after", (Date.now() - started) / 1000, "s:", (await dialog.innerText()).split("\n")[0]);
const d = await dialog.boundingBox();
await shot("kit", { x: d.x, y: d.y, width: d.width, height: d.height });

await dialog.getByRole("button", { name: /Save to my kits/i }).click();
await page.waitForTimeout(4000);
const dl = page.getByRole("button", { name: /Download/i }).first();
await dl.scrollIntoViewIfNeeded();
await page.waitForTimeout(1500);
const b = await dl.boundingBox();
console.log("download button", b);
await shot("studio", { x: 0, y: 72, width: 1600, height: 928 });
await page.getByRole("button", { name: /^All formats$/i }).or(page.getByRole("tab", { name: /^All formats$/i })).first().click();
await page.waitForTimeout(3500);
await shot("formats", { x: 0, y: 72, width: 1600, height: 928 });
fs.writeFileSync(path.join(out, "download.json"), JSON.stringify({ x: b.x, y: b.y - 72, width: b.width, height: b.height }));
await browser.close();
