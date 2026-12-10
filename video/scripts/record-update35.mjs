// Records the update 35 clips (On brand, with proof, on the Hub) and the two stills of its video, the same way as
// record-buildlog.mjs: a real browser, a visible pointer, the DevTools screencast resampled to 30 fps, 1920 x 1080.
// No project has published a Hub yet, so this runs against the demo Hub of a local preview (next dev without a
// database: /b/demo) after real posts were added to it (WETH mints on Robinhood Chain, read from the chain), and the
// video's badge says so.
// Usage: node record-update35.mjs <chrome exe> <ffmpeg exe> <out dir> <stills dir> [base url]
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [exe, ffmpeg, out, stills, base = "http://localhost:3135"] = process.argv.slice(2);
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
  // The header's contract-address chip and the dev-mode badge are left out of the picture; nothing else changes.
  const css = 'div:has(> span > [aria-label="Copy contract address"]),div:has(> span > [aria-label="Contract address not published yet"]){display:none !important} nextjs-portal{display:none !important}';
  const add = () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); };
  if (document.head) add(); else addEventListener("DOMContentLoaded", add);
});

const TRUST = 'section[aria-labelledby="trust"]';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const glide = (x, y, steps = 24) => page.mouse.move(x, y, { steps });
async function center(sel) {
  const h = await page.waitForSelector(sel, { visible: true });
  const bb = await h.boundingBox();
  return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, h };
}
async function click(sel, pause = 300) {
  const c = await center(sel);
  await glide(c.x, c.y);
  await wait(120);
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

// Warm up (the first dev compile is slow), then wait for the panel's counts.
await page.goto(`${base}/b/demo`, { waitUntil: "networkidle2" });
await page.waitForFunction(() => /posts on brand/.test(document.getElementById("trust")?.closest("section")?.textContent ?? ""), { timeout: 60_000 });
await page.goto(`${base}/b/demo`, { waitUntil: "networkidle2" });
await page.waitForFunction(() => /posts on brand/.test(document.getElementById("trust")?.closest("section")?.textContent ?? ""), { timeout: 60_000 });

await record("b35-trust", async () => {
  await glide(1200, 300);
  await wait(1200);
  await scrollTo("#trust");
  await wait(1500);
  // Posts on brand: the six checks, the check that fails most, the last 30 days.
  const trend = await center('[role="img"][aria-label^="Last 30 days"]');
  await glide(trend.x - 260, trend.y - 120);
  await wait(900);
  await glide(trend.x + 300, trend.y + 4, 30);
  await wait(1800);
  // Posts with proof: each one links to its /p page.
  const links = await page.$$(`${TRUST} a[href^="/p/"]`);
  for (const l of links.slice(0, 3)) {
    const bb = await l.boundingBox();
    await glide(bb.x + bb.width * 0.55, bb.y + bb.height / 2, 18);
    await wait(700);
  }
  await wait(900);
  // What it measures, in plain words.
  await click(`${TRUST} details summary`, 400);
  await scrollTo(`${TRUST} details`, 280);
  await wait(3200);
});

await record("b35-card", async () => {
  await scrollTo(`${TRUST} details`, 120);
  await wait(800);
  await page.evaluate(() => { const d = document.querySelector(`section[aria-labelledby="trust"] details`); if (d) d.open = false; });
  await scrollTo('svg[aria-label*="Measured by Lumeo"]', 260);
  await wait(1600);
  await click('button[aria-pressed="false"]', 1600);
  await click('button[aria-pressed="false"]', 1200);
  const png = await page.$$("button");
  for (const h of png) if ((await h.evaluate((e) => e.textContent)).includes("Copy embed HTML")) { const bb = await h.boundingBox(); await glide(bb.x + bb.width / 2, bb.y + bb.height / 2); await wait(400); await page.mouse.down(); await wait(60); await page.mouse.up(); }
  await wait(2600);
});

// Stills for the title and end frames: the panel, and the card.
await scrollTo("#trust", 70);
await glide(1700, 900, 4);
await wait(800);
await still("u35-open.jpg");
await scrollTo('svg[aria-label*="Measured by Lumeo"]', 160);
await wait(800);
await still("u35-end.jpg");

await b.close();
