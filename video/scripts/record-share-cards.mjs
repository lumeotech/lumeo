// Records the clips and stills for the share cards video (deployed 2026-12-11, Worker c2bb8d4a) on the live site, the
// same way as record-update37.mjs: a real browser, a visible pointer, the DevTools screencast resampled to 30 fps,
// 1920 x 1080. Motion is allowed (prefers-reduced-motion: no-preference), so the card's anime.js entrance is recorded.
// Card Studio: typed numbers for a long and a short trade on the share card; Play the motion; Download video.
// Studio: one sentence in the new ad templates.
// Usage: node record-share-cards.mjs <chrome exe> <ffmpeg exe> <out dir> <stills dir> [base url]
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const [exe, ffmpeg, out, stills, base = "https://lumeo.technology"] = process.argv.slice(2);
// ONLY=s-ads (comma list) records only those clips.
const want = (n) => !process.env.ONLY || process.env.ONLY.split(",").includes(n);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stills, { recursive: true });
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--hide-scrollbars", "--window-size=1600,900"] });
const page = await b.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });
await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
const downloads = fs.mkdtempSync(path.join(os.tmpdir(), "share-"));
await (await page.createCDPSession()).send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });

await page.evaluateOnNewDocument(() => {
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
/** The first visible element matching `sel` whose text (or aria-label) starts with `text`. */
async function byText(sel, text, timeout = 60_000) {
  const h = await page.waitForFunction((sel, text) => [...document.querySelectorAll(sel)].find((e) => ((e.getAttribute("aria-label") ?? "").startsWith(text) || e.textContent.trim().startsWith(text)) && e.getBoundingClientRect().width > 0), { timeout }, sel, text);
  return h.asElement();
}
async function press(h, pause = 300) {
  await h.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "smooth" }));
  await wait(700);
  const bb = await h.boundingBox();
  await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await wait(150);
  await page.mouse.down(); await wait(60); await page.mouse.up();
  await wait(pause);
}
async function hover(h, dx = 0.5, dy = 0.5, steps = 30) {
  const bb = await h.boundingBox();
  await glide(bb.x + bb.width * dx, bb.y + bb.height * dy, steps);
}
/** The input (or select) inside the label that starts with `text`. */
const field = async (text) => (await page.waitForFunction((text) => [...document.querySelectorAll("label")].find((l) => l.textContent.trim().startsWith(text) && l.querySelector("input,select"))?.querySelector("input,select"), {}, text)).asElement();
async function retype(text, value) {
  const f = await field(text);
  await press(f, 120);
  await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control");
  await page.keyboard.type(value, { delay: 70 });
  await wait(250);
}
async function choose(text, value) {
  const f = await field(text);
  await press(f, 200);
  await f.select(value);
  await page.keyboard.press("Escape");
  await wait(300);
}

async function record(name, run) {
  const cdp = await page.createCDPSession();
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
    await cdp.send("Page.stopScreencast").catch(() => null);
    await cdp.detach().catch(() => null);
  }
  const t1 = Date.now() / 1000;
  const dir = path.join(out, `${name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir);
  const count = Math.round((t1 - t0) * 30);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const t = t0 + i / 30;
    while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
    fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64"));
  }
  const mp4 = path.join(out, `${name}.mp4`);
  execFileSync(ffmpeg, ["-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", mp4]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("clip", mp4, `${(count / 30).toFixed(3)} s from ${frames.length} painted frames`);
}
const still = async (file) => { await page.screenshot({ path: path.join(stills, file), type: "jpeg", quality: 92 }); console.log("still", file); };
const preview = () => page.waitForSelector('svg[role=img][aria-label*=" card, "]', { visible: true });

if (want("s-pnl") || want("s-motion") || want("s-video")) {
// A clean Card Studio on the PnL card, scrolled so the card and its form share the screen.
const c = await page.createCDPSession();
await c.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
await c.detach();
await page.goto(`${base}/studio?card=pnl`, { waitUntil: "networkidle2", timeout: 120_000 });
await page.evaluate(() => document.fonts.ready);
await wait(2000);
const top = await page.$('[aria-label="Card type"]');
if (top) await top.evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 8 }));
await glide(700, 420, 1);
await wait(800);

// The trade, typed: a 10x long on BTC, then the same pair short.
await record("s-pnl", async () => {
  await press(await byText('[role="tab"]', "Type it"), 900);
  await retype("Token", "BTC");
  await retype("Paid in", "USDT");
  await retype("Entry price", "96400");
  await retype("Exit price", "98950");
  await retype("Amount", "0.5");
  await retype("Held", "6h 12m");
  await choose("Side", "long");
  await retype("Leverage", "10");
  await wait(600);
  await hover(await preview(), 0.3, 0.4, 40);
  await wait(2600);
  await still("u37s-open.jpg");
  await choose("Side", "short");
  await retype("Exit price", "94100");
  await wait(600);
  await hover(await preview(), 0.25, 0.45, 30);
  await wait(2600);
});

// Back to the long, then the motion: replay, and a format change plays it in the new shape.
await choose("Side", "long");
await retype("Exit price", "98950");
await wait(1500);
await record("s-motion", async () => {
  await press(await byText("button", "Play the motion"), 2800);
  await press(await byText('[role="radio"]', "Square"), 2800);
  await press(await byText('[role="radio"]', "16:9"), 600);
  await press(await byText("button", "Play the motion"), 2800);
});

// The same motion, downloaded as a video.
await record("s-video", async () => {
  const btn = await byText("button", "Download video");
  await press(btn, 200);
  await hover(btn, 0.5, 0.5, 4);
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => e.textContent.includes("Download video")) && ![...document.querySelectorAll("button")].some((e) => e.textContent.includes("Drawing the video")), { timeout: 90_000 }).catch(() => null);
  await wait(2200);
});
console.log("downloads", fs.readdirSync(downloads));
}

// Studio: one sentence with a link, in the new ad templates.
await page.goto(`${base}/studio`, { waitUntil: "networkidle2", timeout: 120_000 });
await wait(2000);
if (want("s-ads")) await record("s-ads", async () => {
  const box = await page.waitForSelector("#sentence", { visible: true });
  await press(box, 300);
  await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control");
  await page.keyboard.type("Orbit 2.0 is live: sync in half the time. orbit.app/2", { delay: 50 });
  await wait(1200);
  // The chosen ad template is the first preview: after the first click, scroll up so it and the template buttons
  // share the screen, then click the others where they are.
  await press(await byText("button", "Ribbon"), 600);
  await page.evaluate(() => { const v = document.querySelector('svg[role=img][aria-label*=" "]'); if (v) window.scrollTo({ top: v.getBoundingClientRect().top + scrollY - 110, behavior: "smooth" }); });
  await wait(1400);
  await hover(await page.$('svg[role=img][aria-label*=" "]'), 0.6, 0.5, 30);
  await wait(2200);
  for (const t of ["Two-tone", "Big number", "Color field"]) {
    const h = await byText("button", t);
    await hover(h, 0.5, 0.5, 26);
    await wait(150);
    await page.mouse.down(); await wait(60); await page.mouse.up();
    await wait(2600);
  }
});
await glide(1560, 880, 4);
await wait(600);
await still("u37s-end.jpg");
await b.close();
