// Records the update 39 clips (a kit from your link) and the two stills of its video on the live site, the same way as
// record-update36.mjs: a real browser, a visible pointer, the DevTools screencast resampled to 30 fps, 1920 x 1080.
// Home: paste lumeo.technology into "Build my kit"; Studio opens the review (logos, colors with their source, fonts,
// a post in the kit with its checks); save it and write the first post. Then an X handle (@lumeotechnology).
// Lumeo's own site and handle are used so no other brand appears in the video.
// Usage: node record-update39.mjs <chrome exe> <ffmpeg exe> <out dir> <stills dir> [base url]
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [exe, ffmpeg, out, stills, base = "https://lumeo.technology"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stills, { recursive: true });
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--hide-scrollbars", "--window-size=1600,900"] });
const page = await b.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });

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

const REVIEW = '[role="dialog"][aria-labelledby="link-kit-title"]';
const FIELD = 'input[placeholder="yoursite.com or @handle"]';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const glide = (x, y, steps = 24) => page.mouse.move(x, y, { steps });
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
async function hover(h, ms = 1400) {
  await h.evaluate((e) => e.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  await wait(500);
  const bb = await h.boundingBox();
  await glide(bb.x + Math.min(bb.width / 2, 120), bb.y + bb.height / 2, 30);
  await wait(ms);
}
const typeSlow = (text) => page.keyboard.type(text, { delay: 70 });
const reviewReady = () => page.waitForFunction((sel) => document.querySelector(sel)?.textContent?.includes("Check your kit"), { timeout: 60_000 }, REVIEW);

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
  console.log("clip", mp4, `${(count / 30).toFixed(1)} s from ${frames.length} painted frames; frames kept in ${dir}`);
}
const still = async (file) => { await page.screenshot({ path: path.join(stills, file), type: "jpeg", quality: 92 }); console.log("still", file); };

// A fresh visitor: no kits yet, so Studio's guide opens.
await page.goto(base, { waitUntil: "networkidle2", timeout: 120_000 });
await page.evaluate(() => localStorage.clear());
await page.goto(base, { waitUntil: "networkidle2", timeout: 120_000 });
await wait(1500);
await glide(1500, 820, 4);
await wait(600);

await record("b39-site", async () => {
  await wait(1000);
  await press(await page.waitForSelector(FIELD, { visible: true }), 400);
  await typeSlow("lumeo.technology");
  await wait(700);
  await press(await byText("button", "Build my kit"), 0);
  await reviewReady();
  await wait(1800);
  // The logo choices, each color with where it came from, the fonts, then the post and its checks.
  await hover(await byText(`${REVIEW} button`, "Header logo"), 1600);
  for (const t of ["Background", "Text", "Primary", "Accent"]) await hover(await byText(`${REVIEW} button[role="radio"]`, t), 1000);
  await hover(await byText(`${REVIEW} p`, "Headlines"), 1600);
  await hover(await byText(`${REVIEW} p`, "Passes the six"), 1800);
  await still("u39-open.jpg");
  await press(await byText(`${REVIEW} button`, "Save to my kits"), 1800);
  // Save focuses the sentence: the first post, in the new kit.
  await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control");
  await typeSlow("Update 39 is live: a kit from your link");
  await wait(2800);
});
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
await glide(1550, 860, 4);
await wait(1200);
await still("u39-end.jpg");
await record("b39-x", async () => {
  const fields = await page.$$(FIELD);
  await press(fields[fields.length - 1], 400);
  await typeSlow("@lumeotechnology");
  await wait(500);
  // The "Build my kit" button of the same form.
  const go = await fields[fields.length - 1].evaluateHandle((i) => i.form.querySelector('button[type="submit"]'));
  await press(go.asElement(), 0);
  await reviewReady();
  await wait(1500);
  await hover(await byText(`${REVIEW} li`, "From X"), 2200);
  await hover(await byText(`${REVIEW} button`, "Profile picture"), 1600);
  await hover(await byText(`${REVIEW} p`, "Passes the six"), 2000);
});

await b.close();
