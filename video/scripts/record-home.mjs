// Records the clip and the two stills for the "new home" video on the live site, the same way as the other recorders:
// a real browser at 1600 x 900 (x1.2), a visible pointer, the DevTools screencast resampled to 30 fps and written at
// 1920 x 1080. A fresh visitor lands on /, opens More in the navbar, then scrolls the page top to bottom: the kit, the
// proof, use cases, trailer, status, and the closing call. The header's CA chip is hidden, as in every recording.
// Prints the time of each step, which src/HomeNew.tsx cuts its sections at.
// Needs playwright-core and Edge. Usage: node record-home.mjs <ffmpeg exe> <out dir> <stills dir> [base url]
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [ffmpeg, out, stills, base = "https://lumeo.technology"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stills, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", args: ["--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2 });
const page = await ctx.newPage();

await page.addInitScript(() => {
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)", filter: "drop-shadow(0 2px 4px rgba(0,0,0,.5))" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      Object.assign(r.style, { position: "fixed", left: `${e.clientX - 18}px`, top: `${e.clientY - 18}px`, width: "36px", height: "36px", borderRadius: "50%", border: "2px solid rgba(255,138,92,.9)", zIndex: "2147483646", pointerEvents: "none", transition: "transform .45s ease-out, opacity .45s ease-out" });
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; });
      setTimeout(() => r.remove(), 500);
    }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
  const css = 'div:has(> span > [aria-label="Copy contract address"]),div:has(> span > [aria-label="Contract address not published yet"]){display:none !important} nextjs-portal{display:none !important}';
  const add = () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); };
  if (document.head) add(); else addEventListener("DOMContentLoaded", add);
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function glide(x, y, steps = 26) { await page.mouse.move(x, y, { steps }); }
async function click(x, y) { await glide(x, y); await wait(120); await page.mouse.down(); await wait(60); await page.mouse.up(); }
const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
/** Scrolls smoothly to `y` over `ms`, eased, one frame at a time. */
async function scrollTo(y, ms) {
  await page.evaluate(([to, dur]) => new Promise((done) => {
    const from = scrollY, t0 = performance.now();
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const step = (now) => { const t = Math.min(1, (now - t0) / dur); scrollTo(0, from + (to - from) * ease(t)); t < 1 ? requestAnimationFrame(step) : done(); };
    requestAnimationFrame(step);
  }), [y, ms]);
}
const topOf = (sel) => page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top + scrollY, sel);

const marks = [];
let t0 = 0;
const mark = (name) => { const t = +((Date.now() - t0) / 1000).toFixed(2); marks.push([name, t]); console.log(`mark ${t.toFixed(2)} ${name}`); };

async function record(name, run) {
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null);
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const start = Date.now() / 1000;
  t0 = Date.now();
  await wait(400);
  try { await run(); } finally {
    await wait(700);
    await cdp.send("Page.stopScreencast");
    await cdp.detach();
  }
  const end = Date.now() / 1000;
  const dir = path.join(out, `${name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const count = Math.round((end - start) * 30);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const t = start + i / 30;
    while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
    fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64"));
  }
  const mp4 = path.join(out, `${name}.mp4`);
  execFileSync(ffmpeg, ["-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", mp4]);
  console.log("clip", mp4, `${(count / 30).toFixed(1)} s from ${frames.length} painted frames`);
}
const still = async (file) => { await page.screenshot({ path: path.join(stills, file), type: "jpeg", quality: 92 }); console.log("still", file); };

// Warm the cache once, so the recorded visit shows the hero's entrance and not the network.
await page.goto(`${base}/`, { waitUntil: "networkidle", timeout: 120_000 });
await page.evaluate(() => document.fonts.ready);
await wait(1500);
await still("uhome-open.jpg");

await record("rh-home", async () => {
  await page.goto(`${base}/`, { waitUntil: "networkidle", timeout: 120_000 });
  mark("hero");
  await wait(2200);
  const start = await center(page.getByRole("link", { name: /Start with your logo/ }));
  await glide(start.x, start.y, 40);
  await wait(1400);
  mark("nav");
  const uc = await center(page.locator('header nav[aria-label="Main"] a', { hasText: "Use cases" }));
  await glide(uc.x, uc.y, 36);
  await wait(500);
  const more = page.locator('header nav[aria-label="Main"] button', { hasText: "More" });
  const m = await center(more);
  await click(m.x, m.y);
  await wait(700);
  const items = page.locator('[data-slot="popover-content"] a');
  for (const i of [0, 1, 4]) { const p = await center(items.nth(i)); await glide(p.x, p.y, 18); await wait(450); }
  // Close it with a click on empty space, so the More button keeps no focus ring for the rest of the clip.
  await click(1240, 300);
  await wait(500);
  await glide(1180, 620, 24);
  mark("kit");
  await scrollTo(await topOf("#how") - 72, 1600);
  await wait(3800);
  mark("proof");
  await scrollTo(await topOf("#what") - 72, 1400);
  await wait(2600);
  await scrollBy(560, 1500);
  await wait(1600);
  mark("cases");
  await scrollTo(await topOf("#use-cases") - 72, 1400);
  await wait(2400);
  mark("rest");
  await scrollTo(await topOf("#trailer") - 72, 1400);
  await wait(1400);
  await scrollTo(await topOf("#status") - 72, 1400);
  await wait(1600);
  mark("close");
  await scrollTo(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - 520), 1600);
  await wait(800);
  const open = await center(page.getByRole("link", { name: /Open Studio/ }).last());
  await glide(open.x, open.y, 40);
  await wait(2200);
  mark("end");
});
await still("uhome-end.jpg");
fs.writeFileSync(path.join(out, "rh-home-marks.json"), JSON.stringify(Object.fromEntries(marks), null, 1));
await browser.close();

async function scrollBy(dy, ms) { await scrollTo(await page.evaluate(() => scrollY) + dy, ms); }
