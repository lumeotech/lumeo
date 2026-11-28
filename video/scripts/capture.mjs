// Drives Lumeo Studio and captures each state for the demo video, with the cursor target of every step.
// The page stays scrolled to the top for every shot except the last, so the video does not jump.
// Usage: node capture.mjs <chrome exe> <logo svg> <out dir> <url>
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";

const [exe, logo, out, url] = process.argv.slice(2);
const W = 1920, H = 1080;
const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--hide-scrollbars", "--force-prefers-reduced-motion"] });
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: "networkidle0" });
await page.evaluate(() => document.fonts.ready);
for (const f of fs.readdirSync(out)) if (f.endsWith(".png") || f === "shots.json") fs.unlinkSync(path.join(out, f));

const shots = [];
const top = () => page.evaluate(() => window.scrollTo(0, 0));
async function findButton(text) {
  for (const h of await page.$$("button")) if ((await h.evaluate((e) => e.textContent.trim())).startsWith(text)) return h;
  throw new Error("no button " + text);
}
const rectOf = (h) => h.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) }; });
async function shot(name, handle, caption, keepScroll = false) {
  if (!keepScroll) await top();
  await new Promise((r) => setTimeout(r, 300));
  const target = handle ? await rectOf(handle) : null;
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  shots.push({ name, target, caption });
  console.log("shot", name);
}

await shot("00-start", null, "Lumeo Studio");

const logoBtn = await findButton("lumeo-icon.svg");
await (await page.$('input[type="file"]')).uploadFile(logo);
await new Promise((r) => setTimeout(r, 700));
await shot("01-logo", logoBtn, "Drop in your logo");

for (const [i, [role, hex]] of [["Background", "#0E1B3D"], ["Accent", "#3DDC97"], ["Text", "#F2F5FA"]].entries()) {
  const h = await page.$(`input[aria-label="${role} hex value"]`);
  await h.click({ clickCount: 3 });
  await h.type(hex, { delay: 10 });
  await page.evaluate(() => document.activeElement.blur());
  await shot(`02-color-${i}`, h, "Set your colors");
}

const fmt = await findButton("X banner");
await fmt.click();
await shot("03-format", fmt, "Pick a format");

const ta = await page.$("#sentence");
await ta.click({ clickCount: 3 });
await page.keyboard.press("Backspace");
const line = "Orbit 2.0 is live: faster sync for every team";
for (let i = 3; i <= line.length; i += 3) {
  await ta.type(line.slice(i - 3, i), { delay: 0 });
  await shot(`04-type-${String(i).padStart(2, "0")}`, ta, "Write one sentence");
}
if (line.length % 3) { await ta.type(line.slice(line.length - (line.length % 3))); await shot("04-type-zz", ta, "Write one sentence"); }
await page.evaluate(() => document.activeElement.blur());
await shot("05-checked", await page.$("button[aria-pressed='true'] .overflow-hidden, main button[aria-pressed='true']"), "Checked before you download");

const allTab = await findButton("All formats");
await allTab.click();
await new Promise((r) => setTimeout(r, 500));
await shot("06-all", allTab, "Every format at once");

const dl = await findButton("Download all");
await dl.evaluate((e) => e.scrollIntoView({ block: "center" }));
await new Promise((r) => setTimeout(r, 400));
await dl.hover();
await shot("07-download", dl, "Download every PNG", true);

fs.writeFileSync(path.join(out, "shots.json"), JSON.stringify(shots, null, 2));
await browser.close();
console.log("done", shots.length);
