// Sample posts for the wall and the ring of the WeekRecap video, and the four looks: each one is a PNG or a video the live
// Studio exported, with the kit's logo cast in 3D. node scripts/record-week-recap.mjs <playwright dir> [base url]
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const [, , pw, base = "https://lumeo.technology"] = process.argv, out = path.resolve(import.meta.dirname, "../public/week-recap");
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core"), sharp = createRequire(path.resolve(import.meta.dirname, "../../package.json"))("sharp");
const POSTS = [
  ["lumeo-sq", null, "Chrome", /Square post/, "We shipped all week"], ["midnight-sq", "Midnight", "Liquid", /Square post/, "Season two starts now"], ["candy-sq", "Candy", "Holo", /Square post/, "Meet the new app"],
  ["ocean-sq", "Ocean", "Chrome", /Square post/, "Docs are live"], ["lime-st", "Lime", "Chrome", /Story/, "The roadmap is out"], ["sunset-st", "Sunset", "Liquid", /Story/, "We are hiring"],
  ["neon-st", "Neon", "Chrome", /Story/, "Partner week starts Monday"], ["forest-st", "Forest", "Holo", /Story/, "Community call on Friday"], ["mono-sq", "Mono", "Chrome", /Square post/, "Version two is here"],
  ["cast-lime", "Lime", "Liquid", /Post image/, "The roadmap is out"], ["cast-signal", "Signal", "Chrome", /Post image/, "We passed 10,000 builders"], ["cast-neon", "Neon", "Holo", /Post image/, "Partner week starts Monday"],
  ["cast-paper", "Paper", "Satin", /Post image/, "Verified builds are here"], ["cast-forest", "Forest", "Liquid", /Post image/, "Community call on Friday"],
  ["look-chrome", null, "Chrome", "video", "We shipped all week"], ["look-liquid", "Forest", "Liquid", "video", "Community call on Friday"], ["look-satin", "Paper", "Satin", "video", "Verified builds are here"], ["look-holo", "Candy", "Holo", "video", "Meet the new app"],
  ["paper-sq", "Paper", "Liquid", /Square post/, "Verified builds are here"], ["signal-st", "Signal", "Satin", /Story/, "We passed 10,000 builders"],
];
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu"] });
for (const [id, kit, look, format, text] of POSTS) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })).newPage();
  page.setDefaultTimeout(40_000);
  try {
    await page.goto(`${base}/studio`);
    await page.waitForTimeout(3500);
    await page.locator("#sentence").fill(text);
    if (kit) {
      await page.getByRole("button", { name: /^Brand kit/ }).last().click();
      await page.getByRole("button", { name: `Add the ${kit} kit` }).click();
      await page.waitForTimeout(900);
    }
    if (format !== "video") {
      await page.getByRole("button", { name: /^Format/ }).first().click();
      await page.locator("button[aria-pressed]", { hasText: format }).first().click();
      await page.waitForTimeout(500);
      await page.keyboard.press("Escape");
    }
    await page.getByRole("button", { name: /^Cast/ }).first().click();
    await page.getByRole("button", { name: look, exact: true }).click();
    await page.locator('#studio-canvas svg image[href^="blob:"]').first().waitFor({ state: "attached" });
    await page.waitForTimeout(2500);
    if (format === "video") {
      await page.getByRole("radio", { name: /video/i }).first().click();
      const [clip] = await Promise.all([page.waitForEvent("download", { timeout: 280_000 }), page.getByRole("button", { name: /^Download video/i }).first().click()]);
      await clip.saveAs(path.join(out, `${id}.mp4`));
      console.log(id, clip.suggestedFilename());
      continue;
    }
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download PNG/ }).first().click()]);
    await sharp(fs.readFileSync(await file.path())).resize({ width: 900, withoutEnlargement: true }).jpeg({ quality: 90 }).toFile(path.join(out, `${id}.jpg`));
    console.log(id, file.suggestedFilename());
  } catch (e) { console.log(id, "FAILED", e.message.slice(0, 200)); await page.screenshot({ path: path.join(process.env.TEMP ?? ".", `fail-${id}.png`) }); }
  finally { await page.context().close(); }
}
await browser.close();
