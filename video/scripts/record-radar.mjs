// Records the Copycat radar demo clips from the live /radar page (real launches, real calls), the same way as
// record-update46.mjs: a real browser, a visible pointer, the DevTools screencast resampled to 30 fps, 1920 x 1080.
// r-counts: the four counts of the last 24 hours, one tapped as a filter and cleared again.
// r-filter: the Flagged tab, Last hour, then a search typed into the box.
// r-open: a flagged launch opened in the side panel, its logo next to the logo it copied, then closed.
// Usage: node record-radar.mjs <playwright-core dir> <browser exe> <ffmpeg exe> <out dir> <stills dir> [base url]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [pw, exe, ffmpeg, out, stills, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(import.meta.url)(pw);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stills, { recursive: true });
const b = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars"] });
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2 });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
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
  // The header's contract-address chip is left out of the picture (the CA goes on the end card); nothing else changes.
  const css = 'div:has(> span > [aria-label="Copy contract address"]),div:has(> span > [aria-label="Contract address not published yet"]){display:none !important} nextjs-portal{display:none !important}';
  const add = () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); };
  if (document.head) add(); else addEventListener("DOMContentLoaded", add);
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const glide = (x, y, steps = 24) => page.mouse.move(x, y, { steps });
async function press(loc, pause = 300) {
  await loc.scrollIntoViewIfNeeded();
  await wait(500);
  const bb = await loc.boundingBox();
  await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await wait(150);
  await page.mouse.down(); await wait(60); await page.mouse.up();
  await wait(pause);
}
async function hover(loc, ms = 1400) {
  const bb = await loc.boundingBox();
  await glide(bb.x + Math.min(bb.width / 2, 160), bb.y + bb.height / 2, 30);
  await wait(ms);
}
/** Smooth-scrolls the window so the i-th `sel` sits `top` px below the viewport top. */
async function scrollTo(sel, top = 90, ms = 1400, i = 0) {
  await page.evaluate(([sel, top, i]) => { const e = document.querySelectorAll(sel)[i]; scrollTo({ top: e.getBoundingClientRect().top + scrollY - top, behavior: "smooth" }); }, [sel, top, i]);
  await wait(ms);
}

async function record(name, run) {
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null);
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const t0 = Date.now() / 1000;
  await wait(400);
  try { await run(); } finally {
    await wait(700);
    await cdp.send("Page.stopScreencast");
    await cdp.detach();
  }
  const t1 = Date.now() / 1000;
  const dir = path.join(out, `${name}-frames`);
  fs.mkdirSync(dir, { recursive: true });
  const count = Math.round((t1 - t0) * 30);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const t = t0 + i / 30;
    while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
    fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64"));
  }
  const mp4 = path.join(out, `${name}.mp4`);
  execFileSync(ffmpeg, ["-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", mp4]);
  console.log("clip", mp4, `${(count / 30).toFixed(1)} s from ${frames.length} painted frames`);
}
const still = async (file) => { await page.screenshot({ path: path.join(stills, file), type: "jpeg", quality: 92 }); console.log("still", file); };


const STATS = '[aria-label^="Launches of the last 24 hours"] button';
const TABS = '[role="group"][aria-label="Show"] button';
const ROWS = 'section[aria-label="Launches"] li button[aria-expanded]';
const typeSlow = async (text) => { for (const ch of text) { await page.keyboard.type(ch); await wait(170); } };

await page.goto(`${base}/radar`, { waitUntil: "networkidle", timeout: 120_000 });
await wait(2000);
await glide(1450, 820, 4);
await still("radar-top.jpg");

await record("r-counts", async () => {
  await wait(900);
  for (let i = 0; i < 4; i++) await hover(page.locator(STATS).nth(i), 650);
  await press(page.locator(STATS).nth(0), 2200);
  await press(page.locator(STATS).nth(0), 1500);
});

await record("r-filter", async () => {
  await wait(700);
  await press(page.locator(TABS).nth(0), 2000);
  await press(page.locator("button", { hasText: /^Last hour$/ }).first(), 2000);
  await press(page.locator("button", { hasText: /^Last hour$/ }).first(), 900);
  await press(page.locator(TABS).nth(2), 900);
  await press(page.locator("#radar-q"), 500);
  await typeSlow("robo");
  await wait(2200);
  await page.fill("#radar-q", "");
  await wait(800);
});

await record("r-open", async () => {
  await wait(700);
  await press(page.locator(TABS).nth(0), 1200);
  await press(page.locator(ROWS).nth(1), 3800);
  await glide(1220, 360, 30);
  await wait(1800);
  await page.keyboard.press("Escape");
  await wait(1100);
});

await still("radar-open.jpg");
await b.close();
