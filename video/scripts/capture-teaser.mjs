// Captures the current Studio for the teaser: the kit panel, the batch view, the editor and its AI assistant.
// The AI answers are a fixed sample served locally (no model call), so the panel can be shown before AI is switched on.
// Usage: node capture-teaser.mjs <chrome exe> <out dir> [base url]
import puppeteer from "puppeteer-core";
import path from "node:path";

const [exe, out, base = "http://localhost:3108"] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--hide-scrollbars", "--force-prefers-reduced-motion"] });
const page = await b.newPage();
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
await page.setRequestInterception(true);
page.on("request", (r) => {
  const u = r.url();
  if (u.endsWith("/api/ai/brief") && r.method() === "GET") return r.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: true }) });
  if (u.endsWith("/api/ai/assist")) return r.respond({ status: 200, contentType: "application/json", body: JSON.stringify({
    reply: "Strong hierarchy and on brand. The headline can lead harder.", score: 84,
    suggestions: [
      { title: "Lead with accent", why: "An accent headline lifts the news.", ops: [], headline: null, support: null, headlineColor: "accent" },
      { title: "Center the composition", why: "A calm layout suits a release note.", ops: [{ target: "headline", action: "align", dx: null, dy: null, k: null, align: "center" }, { target: "support", action: "align", dx: null, dy: null, k: null, align: "center" }, { target: "logo", action: "align", dx: null, dy: null, k: null, align: "center" }], headline: null, support: null, headlineColor: null },
    ] }) });
  r.continue();
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const btn = async (t) => { for (const h of await page.$$("button")) if ((await h.evaluate((e) => (e.getAttribute("aria-label") ?? "") + "|" + e.textContent.trim())).split("|").some((x) => x.startsWith(t))) return h; throw new Error("no " + t); };
const click = async (t) => { const h = await btn(t); await h.evaluate((e) => e.scrollIntoView({ block: "center" })); await h.click(); await wait(300); };
const shot = async (sel, name) => { const el = await page.$(sel); await el.screenshot({ path: path.join(out, name) }); console.log("shot", name); };

await page.goto(base + "/studio", { waitUntil: "load" });
await page.evaluate(() => { localStorage.clear(); });
await page.reload({ waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await wait(1200);

// A navy and mint kit named Orbit, with its own logo.
await click("New kit");
const name = await page.$('input[aria-label="Kit name"]');
await name.click({ clickCount: 3 }); await name.type("Orbit");
await (await page.$('input[aria-label="Upload a logo (SVG or PNG)"]')).uploadFile(path.resolve(out, "orbit-logo.svg"));
await wait(600);
for (const [role, hex] of [["Background", "#0E1B3D"], ["Accent", "#3DDC97"], ["Text", "#F2F5FA"]]) {
  const h = await page.$(`input[aria-label="${role} hex value"]`);
  await h.click({ clickCount: 3 }); await h.type(hex);
}
await page.evaluate(() => document.activeElement.blur());
await click("Mesh");
const ta = await page.$("#sentence");
await ta.click({ clickCount: 3 }); await page.keyboard.press("Backspace");
await ta.type("Orbit 2.0 is live: sync is 40% faster");
await page.evaluate(() => document.activeElement.blur());
await wait(500);
await page.evaluate(() => { document.querySelector("header").style.visibility = "hidden"; });
await page.evaluate(() => window.scrollTo(0, 0));
await wait(300);
{ const bb = await (await page.$("main aside")).boundingBox(); await page.screenshot({ path: path.join(out, "kit.png"), clip: { x: bb.x, y: bb.y, width: bb.width, height: Math.min(bb.height, 820) } }); console.log("shot kit.png"); }
await page.evaluate(() => { document.querySelector("header").style.visibility = ""; });
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: path.join(out, "studio.png") });

await click("Batch");
await page.evaluate(() => { const t = document.querySelector("#batch"); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set; set.call(t, "Orbit 2.0 is live: sync is 40% faster\nCommunity call this Friday\nNew: shared workspaces\nRoadmap for Q1 is out\nWeekend update: three fixes shipped\nOffice hours every Tuesday"); t.dispatchEvent(new Event("input", { bubbles: true })); });
await wait(600);
await shot("#studio-canvas", "batch.png");

await click("This format");
await click("Open in editor");
await page.waitForSelector("[role=dialog]");
await wait(500);
await click("Headline");
await wait(400);
await page.screenshot({ path: path.join(out, "editor.png") });
await click("AI assistant");
await click("Review my design");
await page.waitForFunction(() => document.body.innerText.includes("Lead with accent"));
await wait(500);
await page.screenshot({ path: path.join(out, "editor-ai.png") });
await b.close();
console.log("done");
