// Checks /check on the live site end to end and records the takes of its film (RealCheckFilm.tsx), on Lumeo's own brand
// only: a look-alike account (@lumeotechnoIogy, a capital I for the l), then Lumeo's real account, then the image check
// with the page's own examples (honest and doctored) and a real screenshot file of the doctored one given to the picker.
// Clips go to <out dir> (public/rec/real-check/, not committed); what was checked to ../src/real-check-takes.json.
// Usage: node record-real-check.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dress, open, wait } from "./real-rec.mjs";

const [pw, exe, ffmpeg, out, base = "https://lumeo.technology"] = process.argv.slice(2);
const JSONFILE = fileURLToPath(new URL("../src/real-check-takes.json", import.meta.url));
const { browser, errors, takes, watch, box, record, hand } = await open({ pw, exe, ffmpeg, out });
const FAKE = "@lumeotechnoIogy", REAL = "@lumeotechnology", checks = {};
const clean = (s) => s.replace(/0x[0-9a-fA-F]{40}/g, "<contract>").replace(/\s+/g, " ").trim();

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(45_000);
  watch(page, "check");
  await page.addInitScript(dress, null);
  const { press, scroll } = hand(page);
  await page.goto(`${base}/check`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  const field = page.getByPlaceholder("@account, website, post or contract");
  await field.waitFor({ timeout: 90_000 });
  await wait(1200);
  await scroll(60, 2);
  await page.mouse.move(1100, 300, { steps: 4 });
  const answer = page.locator("[aria-live=polite] section").first();
  const ask = async (q, mark, key) => {
    await press(field, 22); await page.keyboard.press("Control+A"); await wait(120);
    await page.keyboard.type(q, { delay: 70 }); await wait(300);
    mark(key); await press(page.getByRole("button", { name: "Check", exact: true }), 18);
    await page.getByRole("heading", { level: 3 }).waitFor({ timeout: 45_000 }); await wait(2600);
    return clean(await answer.innerText());
  };

  // 1. The look-alike, then the real account.
  await record(page, "brand", async (mark) => {
    await wait(600);
    checks.fake = await ask(FAKE, mark, "fake");
    await page.screenshot({ path: path.join(out, "check-fake.png") });
    checks.real = await ask(REAL, mark, "real");
    await page.screenshot({ path: path.join(out, "check-real.png") });
  }, { field: await box(field) });
  checks.addressAfter = page.url().replace(base, "");

  // 2. The image check: the page's honest example, then the doctored one.
  const image = page.locator("#image");
  const top = await page.evaluate((y) => y + scrollY, (await image.boundingBox()).y);
  await scroll(top - 80, 2); await wait(700);
  const result = page.locator("#image [aria-live=polite]");
  const settle = async () => { await page.waitForFunction(() => { const t = document.querySelector("#image [aria-live=polite]")?.textContent ?? ""; return /The figure on this image must read/.test(t) && !/Reading the chain|Looking for the proof code/.test(t) && /(match|does not|doesn't|wrong|reads)/i.test(t); }, null, { timeout: 90_000 }).catch(() => null); await wait(3500); };
  await record(page, "image", async (mark) => {
    await wait(500);
    mark("honest"); await press(page.getByRole("button", { name: "Check a real one" }), 24); await settle();
    checks.honest = clean(await result.innerText()).slice(0, 700);
    await page.screenshot({ path: path.join(out, "check-honest.png") });
    mark("doctored"); await press(page.getByRole("button", { name: "Check a doctored one" }), 24); await settle();
    checks.doctored = clean(await result.innerText()).slice(0, 700);
    await page.screenshot({ path: path.join(out, "check-doctored.png") });
  }, { image: await box(image) });

  // 3. A real file: the doctored example as it shows on the page, captured to a PNG and given to the picker.
  const shot = path.join(out, "doctored-screenshot.png");
  const shown = page.locator("#image img").first();
  await shown.screenshot({ path: shot });
  await page.getByLabel("Pick an image to check").setInputFiles(shot); await settle();
  checks.fileDropped = clean(await result.innerText()).slice(0, 700);
  await page.screenshot({ path: path.join(out, "check-file.png") });
  checks.signInAsked = await page.getByText(/connect wallet|sign in|log in/i).count();
  await ctx.close();
} catch (e) { console.error(e); process.exitCode = 1; }
fs.writeFileSync(JSONFILE, JSON.stringify({ takes, checks, errors }, null, 1) + "\n");
console.log(JSON.stringify(checks, null, 1), "\nerrors:", errors);
await browser.close();
