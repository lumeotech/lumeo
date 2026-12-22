// Records the takes of the First look film (LookFilm.tsx) on the live site: a real Chrome, a drawn pointer, the DevTools
// screencast resampled to 30 fps at 2x. One run goes through the whole loop in a fresh profile: in /design the starter
// frame gets a dull button by Talk to edit, the frame goes to /look (the button comes 5th), the first glance plays, the
// fix goes back to /design, the frame comes back as the after, and the before/after card is saved. Clips and card.png go
// to <out dir> (public/look/, not committed); crops and timings go to ../src/look-takes.json.
// Usage: node record-look.mjs <playwright-core dir> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/look-takes.json", import.meta.url));
const saved = { takes: {} };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const dress = () => {
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)", filter: "drop-shadow(0 2px 4px rgba(0,0,0,.5))" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
  // No share sheet in a headless browser: the card is downloaded, as on a desktop.
  Object.defineProperty(navigator, "canShare", { value: () => false });
  // The saved card is kept here as well, so the film can show the file the page made.
  const make = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (b) => { if (b instanceof Blob && b.type === "image/png") { const r = new FileReader(); r.onload = () => { window.__card = r.result; }; r.readAsDataURL(b); } return make(b); };
  HTMLAnchorElement.prototype.click = new Proxy(HTMLAnchorElement.prototype.click, { apply(fn, a, args) { if (a.download) window.__name = a.download; return Reflect.apply(fn, a, args); } });
  // The contract address chip in the header is hidden: the end card shows it.
  const hide = () => { for (const e of document.querySelectorAll("header *")) if (!e.children.length && /^(CA|Incoming)$/.test(e.textContent?.trim() ?? "")) { const chip = e.closest("button,a,div")?.parentElement; if (chip) chip.style.visibility = "hidden"; } };
  new MutationObserver(hide).observe(document, { subtree: true, childList: true });
};

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
const page = await ctx.newPage();
page.setDefaultTimeout(30_000);
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 200)); });
await page.addInitScript(dress);
const box = async (loc) => { const b = await loc.boundingBox(); return b && { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; };
const glide = async (loc, steps = 24) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); };
const press = async (loc, steps = 24) => { await glide(loc, steps); await wait(120); await page.mouse.down(); await wait(70); await page.mouse.up(); };

/** Screencasts `run` into <name>.mp4 (30 fps, 2x). `mark` notes the frame something happens on. */
async function record(name, run, extra = {}) {
  const { width, height } = page.viewportSize(), cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: width * 2, maxHeight: height * 2 });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(300);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast").catch(() => null); await cdp.detach().catch(() => null);
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${width * 2}:${height * 2}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-crf", "14", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved.takes[name] = { width, height, end: n, ...marks, ...extra };
  console.log(name, (t1 - t0).toFixed(1), "s,", frames.length, "frames,", JSON.stringify(saved.takes[name]));
}

const say = async (text) => {
  const input = page.getByPlaceholder("Say or type a change");
  await input.click(); await input.fill(text); await input.press("Enter"); await wait(1600);
};
const exportTab = () => page.getByRole("radiogroup", { name: "Right panel" }).getByText("Export", { exact: true });
const lookButton = () => page.getByRole("button", { name: "Check what people see first" });
const pictures = () => page.locator('main img[alt$="with the estimated order of attention marked"]');
/** Waits on /look for the estimate, puts the play bar at the top of the view and returns where the pictures are. */
async function atLook(n) {
  await page.waitForURL("**/look");
  await page.getByRole("list", { name: "Estimated order" }).nth(n - 1).waitFor();
  await wait(1200);
  await page.evaluate(() => { const b = [...document.querySelectorAll("main button")].find((x) => x.textContent.includes("Play the first glance")); scrollTo(0, b.getBoundingClientRect().top + scrollY - 96); /* under the sticky header */ });
  await wait(600);
}

try {
  // 1. In /design: a dull button by Talk to edit, then the frame goes to First look.
  await page.goto(`${base}/design`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await page.getByPlaceholder("Say or type a change").waitFor({ timeout: 90_000 });
  await wait(3000);
  for (const s of ["add a button that says Join now", "make the button much smaller", "use our background color on the button"]) await say(s);
  await page.mouse.move(720, 600, { steps: 6 }); await wait(400);
  saved.takes.canvas = await box(page.locator("canvas").first());
  await record("send", async (mark) => {
    await wait(500);
    await press(exportTab(), 30); await wait(700);
    await lookButton().scrollIntoViewIfNeeded(); await wait(300);
    await glide(lookButton(), 26); await wait(250);
    mark("press"); await page.mouse.down(); await wait(70); await page.mouse.up();
    await page.waitForURL("**/look");
  });

  // 2. /look: the order, then the first glance.
  await atLook(1);
  const one = await box(pictures().first());
  await page.mouse.move(900, 500, { steps: 4 });
  await record("glance", async (mark) => {
    await wait(700);
    await glide(page.getByRole("button", { name: "Play the first glance" }), 26); await wait(200);
    mark("play"); await page.mouse.down(); await wait(70); await page.mouse.up();
    await wait(4200);
  }, { picture: one });

  // 3. The verdict and the fix, and the fix landing in /design.
  await page.evaluate(() => { const v = [...document.querySelectorAll("main p")].find((p) => p.textContent.startsWith("In this estimate")); scrollTo(0, v.getBoundingClientRect().top + scrollY - 330); });
  await wait(700);
  const verdict = await box(page.locator("main p", { hasText: "In this estimate" }).first()), list = await box(page.getByRole("list", { name: "Estimated order" }).first());
  saved.verdict = await page.locator("main p", { hasText: "In this estimate" }).first().textContent();
  saved.fix = await page.locator("main p", { hasText: /^(Raise|Make)/ }).first().textContent();
  await record("fix", async (mark) => {
    await wait(900);
    await glide(page.getByRole("button", { name: "Apply it in Design" }), 30); await wait(300);
    mark("press"); await page.mouse.down(); await wait(70); await page.mouse.up();
    await page.waitForURL("**/design**");
  }, { verdict, list });
  await page.getByPlaceholder("Say or type a change").waitFor({ timeout: 90_000 });
  await wait(1500);
  await record("applied", async () => { await page.mouse.move(700, 520, { steps: 30 }); await wait(2600); }, { canvas: await box(page.locator("canvas").first()) });

  // 4. The frame goes back as the after; both play, and the card is saved.
  if (!(await lookButton().isVisible().catch(() => false))) { await exportTab().click(); await wait(600); }
  await lookButton().scrollIntoViewIfNeeded(); await lookButton().click();
  await atLook(2);
  const two = [await box(pictures().nth(0)), await box(pictures().nth(1))];
  saved.compare = await page.locator("main p.font-heading").first().textContent().catch(() => null);
  await page.mouse.move(900, 500, { steps: 4 });
  let file = null;
  await record("after", async (mark) => {
    await wait(700);
    await glide(page.getByRole("button", { name: "Play the first glance" }), 26); await wait(200);
    mark("play"); await page.mouse.down(); await wait(70); await page.mouse.up();
    await wait(4200);

    await glide(page.getByRole("button", { name: "Save the before/after card" }), 24); await wait(200);
    mark("save"); await page.mouse.down(); await wait(70); await page.mouse.up(); await wait(1200);

    await page.waitForFunction(() => window.__card, null, { timeout: 30_000 });
    const png = await page.evaluate(() => window.__card); file = await page.evaluate(() => window.__name ?? null);
    fs.writeFileSync(path.join(out, "card.png"), Buffer.from(png.split(",")[1], "base64"));
    mark("saved"); await wait(800);
  }, { pictures: two });
  saved.card = file;
} catch (e) { console.error(e); process.exitCode = 1; }
fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n");
console.log("verdict:", saved.verdict, "| fix:", saved.fix, "| compare:", saved.compare, "| card:", saved.card);
await browser.close();
