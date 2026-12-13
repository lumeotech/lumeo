// Six brands, six GPU scenes: exports each one's video from Studio itself, and saves the scene before and after the kit's colors.
// node scripts/record-scenes.mjs <playwright dir> <dir with wave.png, peaks.png, ... as a node returned them> [base url]
// The pictures are handed to Studio in place of the job's answer, so no job is filed and no access code is needed.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const [, , pw, pics, base = "http://localhost:3131"] = process.argv, out = path.resolve(import.meta.dirname, "../public/scenes");
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
const sharp = createRequire(path.resolve(import.meta.dirname, "../../package.json"))("sharp");
const TAKES = [
  ["wave", null, "Staking is live: lock once, earn every block"], ["peaks", "Midnight", "We passed 10,000 builders"], ["agate", "Paper", "Verified builds are here"],
  ["canyon", "Neon", "Partner week starts Monday"], ["dunes", "Forest", "Community call on Friday"], ["stairs", "Lime", "The roadmap is out"],
];
const id = "0x" + "0".repeat(64), browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu"] });
for (const [scene, kit, text] of TAKES) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })).newPage();
  page.setDefaultTimeout(60_000);
  await page.route("**/api/compute/status", (r) => r.fulfill({ json: { mode: "live", renderer: "gpu-nodes", models: [{ id: "sd15", nodesOnline: 1 }], nodesOnline: 1 } }));
  await page.route("**/api/generate", (r) => r.fulfill({ json: { mode: "live", provider: "gpu-nodes", id, status: "queued", seed: 2, job: {} } }));
  await page.route(`**/api/generate/${id}`, (r) => r.fulfill({ json: { status: "verified", done: true, imageUrl: "/a-scene.png", model: "sd15", receipt: null } }));
  await page.route("**/a-scene.png", (r) => r.fulfill({ body: fs.readFileSync(path.join(pics, `${scene}.png`)), contentType: "image/png" }));
  await page.goto(`${base}/studio`, { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await page.locator("#sentence").fill(text);
  if (kit) {
    await page.getByRole("button", { name: /^Brand kit/ }).last().click();
    await page.getByRole("button", { name: `Add the ${kit} kit` }).click();
    await page.waitForTimeout(800);
  }
  await page.getByRole("button", { name: /Team access code/ }).click();
  await page.locator("#access").fill("recording");
  const auto = await page.getByRole("radio", { name: /^Auto/ }).innerText();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "New variation" }).first().click();
  const picture = page.locator('#studio-canvas svg image[href^="blob:"]').first();
  await picture.waitFor({ state: "attached" });
  const png = await picture.evaluate(async (el) => { const b = new Uint8Array(await (await fetch(el.getAttribute("href"))).arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); });
  await sharp(Buffer.from(png, "base64")).jpeg({ quality: 90 }).toFile(path.join(out, `${scene}-color.jpg`));
  await sharp(path.join(pics, `${scene}.png`)).jpeg({ quality: 90 }).toFile(path.join(out, `${scene}.jpg`));
  await page.getByRole("radio", { name: /video/i }).or(page.getByRole("button", { name: /^Video$/i })).first().click();
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: 280_000 }), page.getByRole("button", { name: /^Download video/i }).first().click()]);
  await file.saveAs(path.join(out, `${scene}.mp4`));
  console.log(scene, kit ?? "Lumeo", auto, file.suggestedFilename(), fs.statSync(path.join(out, `${scene}.mp4`)).size);
  await page.context().close();
}
await browser.close();
