// Records the two takes of SizeWeek.tsx on the live /design editor, one take each at the speed it happened: "sizes"
// (Export > Every size, Update sizes, Download every size with the MP4s) and "week" (Write > A week of posts from a brief
// of Lumeo's own week, the review strip, Write again on one day, Download the week). Nothing on the site is answered or
// changed by this script; the AI writes the week on the live server. The contract chip stays out of sight.
// Writes public/size-week/<take>.mp4 (1920 x 1080, 30 fps), <take>.json (seconds into the clip of each step) and the
// downloaded ZIPs (<take>.zip). Needs playwright-core and Chrome.
// Usage: node scripts/record-size-week.mjs <dir with node_modules/playwright-core> [sizes|week]
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const [pw, only] = process.argv.slice(2), SITE = "https://lumeo.technology", FPS = 30;
const { chromium } = createRequire(`${pw}/x.js`)("playwright-core");
const out = fileURLToPath(new URL("../public/size-week/", import.meta.url)), ffmpeg = fileURLToPath(new URL("../node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe", import.meta.url));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--hide-scrollbars"] });

/** Lumeo's own week (true facts from the commits of 13-19 December), the brief typed into the planner. */
export const BRIEF = [
  "One design now comes out in every size",
  "Every size makes 1:1, 4:5, 9:16 and 16:9 copies of one frame",
  "Each copy is laid out again for its shape, not stretched",
  "7 material looks now work as layers on the canvas",
  "Any design plays as a brand video on a timeline",
  "Every frame runs 6 checks before it can be downloaded",
].join("\n");

/** Runs in the page: a pointer people can see, and the contract out of sight (the editor has no site header). */
const dress = () => {
  const hide = () => {
    for (const b of document.querySelectorAll("button,a,p,span,code")) if (/^(CA)?\s*0x5be7/i.test(b.textContent.trim()) && b.textContent.length < 60) b.style.visibility = "hidden";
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

async function take(name, ready, run) {
  if (only && only !== name) return;
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, acceptDownloads: true })).newPage();
  page.setDefaultTimeout(30000);
  await page.addInitScript(dress);
  await page.goto(SITE + "/design", { waitUntil: "load", timeout: 120000 });
  await page.waitForTimeout(8000);
  const wait = (ms) => page.waitForTimeout(ms);
  const glide = async (target) => { await target.scrollIntoViewIfNeeded(); const b = await target.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 24 }); };
  const click = async (target) => { await glide(target); await wait(160); await target.click(); };
  const scrollTo = async (target, top = 90) => { await target.evaluate((e, top) => { let p = e.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; p?.scrollTo({ top: p.scrollTop + e.getBoundingClientRect().top - p.getBoundingClientRect().top - top, behavior: "smooth" }); }, top); await wait(800); };
  const marks = {};
  const h = { page, wait, glide, click, scrollTo, button: (n) => page.getByRole("button", { name: n, exact: typeof n === "string" }).first(), mark: (k) => { marks[k] = +(Date.now() / 1000 - t0).toFixed(2); console.log(name, k, marks[k]); } };
  await page.mouse.move(900, 420);
  await ready(h);
  const cdp = await page.context().newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080 });
  await wait(250);
  const t0 = Date.now() / 1000;
  await run(h);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  const dir = `${out}${name}-frames`;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
  const n = Math.round((t1 - t0) * FPS);
  for (let i = 0, j = 0; i < n; i++) { while (frames[j + 1]?.t <= t0 + i / FPS) j++; writeFileSync(`${dir}/${String(i).padStart(5, "0")}.jpg`, Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", String(FPS), "-i", `${dir}/%05d.jpg`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", "-g", "15", `${out}${name}.mp4`]);
  rmSync(dir, { recursive: true, force: true });
  writeFileSync(`${out}${name}.json`, JSON.stringify(marks, null, 1));
  console.log(name, (t1 - t0).toFixed(2), "s", n, "frames from", frames.length, "painted");
  await page.context().close();
}

const exportTab = (page) => page.locator('button:text-is("Export")').last();
const download = async (page, button, file) => {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 180000 }), button.click()]);
  await dl.saveAs(`${out}${file}`);
};

await take("sizes", async ({ page, wait, button }) => {
  // Before the take: the sample design with one material on it (the logo in 3D), so each size has a block to place.
  await button("Materials").click(); await wait(800);
  await page.getByRole("button", { name: /Chrome/ }).first().click(); await wait(10000);
  await button("Close panel").click(); await wait(800);
  await page.keyboard.press("Shift+1"); await wait(1200);
}, async ({ page, wait, click, scrollTo, button, mark }) => {
  await wait(800);
  await click(exportTab(page)); await wait(900);
  const make = page.getByRole("button", { name: /^Make \d size/ });
  await scrollTo(make, 60); await wait(500);
  mark("make"); await click(make); await wait(1400);
  await page.keyboard.press("Shift+1"); await wait(2600); mark("made");
  // The original fills the canvas once picked in the strip; its headline and support line are edited in place there.
  await click(page.getByRole("button", { name: /^Post image:/ })); await wait(1400);
  mark("type");
  for (const [x, y, words] of [[290, 333, "One design."], [287, 500, "Every size."]]) {
    await page.mouse.move(x, y, { steps: 20 }); await wait(200); await page.mouse.dblclick(x, y); await wait(500);
    await page.keyboard.press("Control+a"); await page.keyboard.type(words, { delay: 80 }); await wait(400); await page.keyboard.press("Escape"); await wait(600);
  }
  await wait(600); mark("typed");
  const update = page.getByRole("button", { name: /Update sizes from the original/ });
  await scrollTo(update, 220); await wait(400);
  mark("update"); await click(update); await wait(1200);
  await page.keyboard.press("Shift+1"); await wait(2400); mark("updated");
  const box = page.locator('label:has-text("With the video") input');
  await click(box); await wait(700);
  mark("download"); await download(page, page.getByRole("button", { name: /Download every size/ }), "sizes.zip"); mark("zip");
  await wait(1500);
});

await take("week", async ({ page, wait, scrollTo }) => {
  await page.locator("summary", { hasText: "A week of posts" }).click(); await wait(900);
  await scrollTo(page.locator("#wk-brief"), 70); await wait(600);
}, async ({ page, wait, click, scrollTo, button, mark }) => {
  await wait(600);
  mark("brief"); await click(page.locator("#wk-brief"));
  await page.keyboard.type(BRIEF, { delay: 16 }); await wait(600); mark("typed");
  await scrollTo(button(/Make the week/), 260);
  await click(page.getByRole("button", { name: "Spanish", exact: true })); await wait(700);
  mark("make"); await click(button(/Make the week/));
  await page.getByText(/days pass every check/).waitFor({ timeout: 90000 }); mark("week");
  await wait(2200);
  const strip = page.locator('section[aria-label="Your week"]'), cards = strip.locator("li");
  await click(cards.nth(0).getByRole("tab", { name: "es" })); await wait(1800); mark("es");
  await click(cards.nth(0).getByRole("tab", { name: "en" })); await wait(600);
  await strip.locator("ol").evaluate((e) => e.scrollTo({ left: e.scrollWidth, behavior: "smooth" })); await wait(2600); mark("sunday");
  await strip.locator("ol").evaluate((e) => e.scrollTo({ left: 0, behavior: "smooth" })); await wait(1400);
  const wed = cards.nth(2);
  writeFileSync(`${out}week-before.txt`, await wed.innerText());
  mark("redo"); await click(wed.getByRole("button", { name: /Write again/ })); await wait(800);
  await page.waitForFunction(() => !document.querySelector('section[aria-label="Your week"] .animate-spin'), null, { timeout: 60000 });
  mark("redone"); await wait(2200);
  writeFileSync(`${out}week-after.txt`, await wed.innerText());
  mark("download"); await download(page, button("Download the week"), "week.zip"); mark("zip");
  await wait(1500);
});
await browser.close();
