// Pictures for HomeFilm.tsx from the live home page: its own window after each word of the sentence (word-00 is empty of
// new words: the page's own line), the same post in the five kits, the footer in its five kits, and a real proof page.
// The footer's contract address is hidden here; the film shows it once, on the end card.
// Needs playwright-core, sharp and Edge. Usage: node record-home-film.mjs <playwright dir> [base url]
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const [pw, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(`${pw}/x.js`)("playwright-core");
const out = fileURLToPath(new URL("../public/home-film/", import.meta.url));
const SAY = "Our new homepage is live: you can type in it";
const TX = "0x6d1bc1b692e01ec2edc5740f4ea09de233f9eb8e46b31a59a9a032c3982532de";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", args: ["--hide-scrollbars"] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2, reducedMotion: "reduce" })).newPage();
page.setDefaultTimeout(120000);
const save = async (el, name, quality = 88) => writeFileSync(`${out}${name}.webp`, await sharp(await el.screenshot()).webp({ quality }).toBuffer());
await page.goto(`${base}/`, { waitUntil: "load" });
await page.addStyleTag({ content: "header,nextjs-portal{display:none!important}textarea{caret-color:transparent!important;outline:0!important}" });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1500);
const win = page.locator("#top div:has(> div > div > div > label[for=hero-line])").last(), box = await win.boundingBox();
const line = page.locator("#hero-line"), words = SAY.split(" ");
for (let i = 1; i <= words.length; i++) { await line.fill(words.slice(0, i).join(" ")); await page.waitForTimeout(350); await save(win, `word-${String(i).padStart(2, "0")}`); }
for (const k of ["Midnight", "Paper", "Neon", "Forest", "Sunset"]) { await page.locator("#top fieldset label", { hasText: k }).click(); await page.mouse.move(5, 5); await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(700); await save(win, `kit-${k.toLowerCase()}`); }
const foot = page.locator("footer.kit-footer");
await foot.evaluate((f) => { for (const e of f.querySelectorAll("button")) e.closest("div").style.visibility = "hidden"; });
const spots = {};
for (const k of ["lumeo", "midnight", "neon", "forest", "sunset"]) {
  await foot.locator(`[value=${k}]`).check({ force: true });
  await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(900);
  await save(foot, `foot-${k}`);
  spots[k] = await foot.evaluate((f, k) => { const r = f.getBoundingClientRect(), q = f.querySelector(`[value=${k}] + span`).getBoundingClientRect(); return [q.x + q.width / 2 - r.x, q.y + q.height / 2 - r.y]; }, k);
}
spots.icon = await foot.evaluate((f) => { const r = f.getBoundingClientRect(), q = f.querySelector("svg image").getBoundingClientRect(); return [q.x + q.width / 2 - r.x, q.y + q.height / 2 - r.y, q.width]; });
await page.goto(`${base}/p/${TX}`, { waitUntil: "load" });
await page.addStyleTag({ content: "header,nextjs-portal{display:none!important}" });
await page.waitForTimeout(2500);
writeFileSync(`${out}proof.webp`, await sharp(await page.screenshot()).webp({ quality: 88 }).toBuffer());
console.log(JSON.stringify({ window: [box.width, box.height], footer: await foot.count(), spots }));
console.log((await page.locator("main, body").first().innerText()).slice(0, 900));
await browser.close();
