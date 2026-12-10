// Records the update 36 clips (What is Lumeo) and the two stills of its video on the live site, the same way as
// record-update35.mjs: a real browser, a visible pointer, the DevTools screencast resampled to 30 fps, 1920 x 1080.
// Home: the hero's one-line answer, then the "What is Lumeo" section. Studio: the first-run guide, done step by step
// (upload a logo, write a sentence, download a checked PNG) so each step ticks on camera.
// Usage: node record-update36.mjs <chrome exe> <ffmpeg exe> <out dir> <stills dir> <logo svg> [base url]
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const [exe, ffmpeg, out, stills, logo, base = "https://lumeo.technology"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stills, { recursive: true });
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--hide-scrollbars", "--window-size=1600,900"] });
const page = await b.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });
const downloads = fs.mkdtempSync(path.join(os.tmpdir(), "u36-"));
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

const GUIDE = 'section[aria-label="Getting started"]';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const glide = (x, y, steps = 24) => page.mouse.move(x, y, { steps });
async function center(sel) {
  const h = await page.waitForSelector(sel, { visible: true });
  const bb = await h.boundingBox();
  return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, h };
}
/** The first visible element matching `sel` whose text starts with `text`. */
async function byText(sel, text) {
  const h = await page.waitForFunction((sel, text) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().startsWith(text) && e.getBoundingClientRect().width > 0), { timeout: 30_000 }, sel, text);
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
async function scrollTo(sel, offset = 90) {
  await page.evaluate((sel, offset) => {
    const el = document.querySelector(sel);
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - offset, behavior: "smooth" });
  }, sel, offset);
  await wait(900);
}
const done = () => page.$$eval(`${GUIDE} li`, (ls) => ls.map((l) => !!l.querySelector('[aria-label="Done"]')));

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
    await cdp.send("Page.stopScreencast");
    await cdp.detach();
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
  console.log("clip", mp4, `${(count / 30).toFixed(1)} s from ${frames.length} painted frames`);
}
const still = async (file) => { await page.screenshot({ path: path.join(stills, file), type: "jpeg", quality: 92 }); console.log("still", file); };

// Home: warm up once, then record from a fresh load.
await page.goto(base, { waitUntil: "networkidle2", timeout: 120_000 });
await page.goto(base, { waitUntil: "networkidle2", timeout: 120_000 });
await wait(1500);
await glide(1500, 820, 4);
await wait(600);
await still("u36-open.jpg");

await record("b36-home", async () => {
  await wait(1200);
  const line = await byText("p[data-hero-keep]", "Lumeo is a brand studio");
  const lb = await line.boundingBox();
  await glide(lb.x + 20, lb.y + lb.height / 2 + 4);
  await glide(lb.x + lb.width - 10, lb.y + lb.height / 2 + 4, 40);
  await wait(1600);
  await scrollTo("#what-is", 70);
  await wait(1800);
  // The same three posts: three different kits on the left, one kit on the right.
  for (const t of ["Without a kit", "With Lumeo"]) {
    const h = await byText("#what-is *", t);
    const bb = await h.boundingBox();
    await glide(bb.x + 80, bb.y + 140, 30);
    await wait(1600);
  }
  await scrollTo("#what-is dl", 160);
  await glide(700, 520, 30);
  await wait(3200);
});
await scrollTo("#what-is", 70);
await glide(1550, 860, 4);
await wait(800);
await still("u36-end.jpg");

// Studio: a fresh visitor (no kit, no guide state), so the guide opens.
await page.goto(`${base}/studio`, { waitUntil: "networkidle2", timeout: 120_000 });
await page.evaluate(() => localStorage.clear());
await page.goto(`${base}/studio`, { waitUntil: "networkidle2", timeout: 120_000 });
await page.waitForSelector(GUIDE, { visible: true });
await wait(1200);

await record("b36-studio", async () => {
  await scrollTo(GUIDE, 110);
  await wait(1600);
  // 1. Add your logo.
  const up = await byText(`${GUIDE} button`, "Upload logo");
  const [chooser] = await Promise.all([page.waitForFileChooser(), press(up, 0)]);
  await chooser.accept([logo]);
  await wait(1800);
  const apply = await page.$$eval("button", (bs) => bs.some((x) => x.textContent.trim() === "Apply" && !x.disabled && x.getBoundingClientRect().width > 0));
  if (apply) { await press(await byText("button", "Apply"), 1200); await scrollTo(GUIDE, 110); }
  await wait(1000);
  // 2. Write what happened.
  await scrollTo(GUIDE, 110);
  await press(await byText(`${GUIDE} button`, "Write it"), 1000);
  await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control");
  await page.keyboard.type("Orbit 2.0 is live: sync in half the time", { delay: 55 });
  await wait(1800);
  // 3. Download a checked post.
  await press(await byText("button", "Download PNG"), 2200);
  await scrollTo(GUIDE, 110);
  await glide(900, 300, 30);
  await wait(3200);
});
console.log("guide steps done", await done(), "downloads", fs.readdirSync(downloads));

await b.close();
