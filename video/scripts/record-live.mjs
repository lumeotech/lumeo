// Records the five takes of LiveDemo.tsx on the live site: one take each, at the speed it happened, nothing answered or
// changed by this script. Only left out of sight: the site header with its contract chip, and the GPU provider's link.
// Each clip is 1920 x 1080, 60 fps (a 1120 x 630 window, so the page is readable on a phone).
// Needs playwright-core and Chrome. Usage: node scripts/record-live.mjs <playwright dir> [clip names, comma-separated]
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const [pw, only] = process.argv.slice(2), SITE = "https://lumeo.technology", FPS = 60;
const { chromium } = createRequire(`${pw}/x.js`)("playwright-core");
const out = fileURLToPath(new URL("../public/live/", import.meta.url)), ffmpeg = fileURLToPath(new URL("../node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe", import.meta.url));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--hide-scrollbars"] });

/** Runs in the page: a pointer people can see, and the contract out of sight. */
const dress = () => {
  const hide = () => {
    const home = document.querySelector('a[aria-label="Lumeo home"]'), header = home?.closest("header");
    if (header && !location.pathname.startsWith("/studio")) header.style.display = "none";
    for (const b of document.querySelectorAll("button,a,p,span,code")) {
      if (/^(CA)?\s*0x5be7/i.test(b.textContent.trim()) && b.textContent.length < 60) b.style.visibility = "hidden";
      if (b.tagName === "A" && /Explorer/.test(b.textContent)) b.style.visibility = "hidden";
    }
  };
  new MutationObserver(hide).observe(document, { childList: true, subtree: true });
  addEventListener("DOMContentLoaded", () => {
    hide();
    const c = document.createElement("div");
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    c.style.cssText = "position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);filter:drop-shadow(0 2px 4px rgba(0,0,0,.5))";
    document.documentElement.append(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 5}px,${e.clientY - 3}px)`; }, true);
  });
};

async function take(name, path, ready, run) {
  if (only && !only.split(",").includes(name)) return;
  const page = await (await browser.newContext({ viewport: { width: 1120, height: 630 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(30000);
  await page.addInitScript(dress);
  await page.goto(SITE + path, { waitUntil: "networkidle" }).catch(() => {});
  await page.waitForTimeout(1500);
  const wait = (ms) => page.waitForTimeout(ms);
  const glide = async (target) => { await target.scrollIntoViewIfNeeded(); const b = await target.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 30 }); };
  const click = async (target) => { await glide(target); await wait(140); await target.click(); };
  const scrollTo = async (target, top = 24) => { await target.evaluate((e, top) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - top, behavior: "smooth" }), top); await wait(700); };
  const h = { page, wait, glide, click, scrollTo, button: (n) => page.getByRole("button", { name: n }).first() };
  await page.mouse.move(700, 420);
  await ready(h);
  const cdp = await page.context().newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 93, maxWidth: 1920, maxHeight: 1080 });
  await wait(250);
  const t0 = Date.now() / 1000;
  await run(h);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  const dir = `${out}${name}-frames`;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
  const n = Math.round((t1 - t0) * FPS);
  for (let i = 0, j = 0; i < n; i++) { while (frames[j + 1]?.t <= t0 + i / FPS) j++; writeFileSync(`${dir}/${String(i).padStart(5, "0")}.jpg`, Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", String(FPS), "-i", `${dir}/%05d.jpg`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "15", "-g", "30", `${out}${name}.mp4`]);
  rmSync(dir, { recursive: true, force: true });
  console.log(name, (t1 - t0).toFixed(2), "s", n, "frames from", frames.length, "painted");
  await page.context().close();
}

await take("kit", "/studio", async () => {}, async ({ page, wait, click, button }) => {
  const field = page.locator("form", { has: page.getByRole("button", { name: "Build my kit" }) }).locator("input").first();
  await click(field); await page.keyboard.type("lumeo.technology", { delay: 45 });
  await click(button("Build my kit"));
  await page.getByText("Check your kit, then save it").waitFor();
  await wait(2600);
  await click(button("Save to my kits")); await wait(2000);
});
await take("poster", "/studio", async () => {}, async ({ page, wait, click, button }) => {
  await click(page.locator("#sentence")); await page.keyboard.press("Control+a");
  await page.keyboard.type("Orbit 2.0 is live: sync is 40% faster", { delay: 45 }); await wait(700);
  await click(page.getByRole("button", { name: /^Brand kit(?!:)/ }).first()); await wait(500);
  for (const n of ["Ocean", "Candy", "Forest", "Signal"]) { await click(page.getByRole("button", { name: `Add the ${n} kit` })); await wait(1150); }
});
await take("colors", "/hub/robinhood", async ({ page, scrollTo }) => { await scrollTo(page.getByRole("heading", { name: "Projects", exact: true })); }, async ({ page, wait, click }) => {
  await wait(700);
  for (const n of ["Orange", "Green", "Purple", "Pink"]) { await click(page.getByRole("button", { name: n, exact: true })); await wait(1700); }
});
await take("check", "/check", async () => {}, async ({ page, wait, click, button }) => {
  await click(page.locator("main input:not([type=file])").first()); await page.keyboard.type("@lumeotechnology", { delay: 55 });
  await click(page.getByRole("button", { name: "Check", exact: true }));
  await page.getByText("This is Lumeo's own account").waitFor();
  await wait(3200);
});
await take("receipt", "/compute/r/0x76c378712a738e5153769ed4a68c12828e17177f4cdd5712970f7aa0d9efb629", async ({ page }) => { await page.evaluate(() => scrollTo(0, 190)); }, async ({ wait, click, button }) => {
  await wait(1400);
  await click(button(/Check the hash/)); await wait(4200);
});
await browser.close();
