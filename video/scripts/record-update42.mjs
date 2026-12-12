// Records the update 42 clips (check a PnL screenshot) and the stills of its video on the live site, the same way as
// record-update39.mjs: a real browser, a visible pointer, the DevTools screencast resampled to 30 fps, 1920 x 1080.
// /check: the real Lumeo PnL card goes in and matches the chain; then the same card with its figures edited (real QR
// kept) goes in and is caught, figure by figure. Both cards are in brand/x/updates-40-48/.
// Usage: node record-update42.mjs <chrome exe> <ffmpeg exe> <out dir> <stills dir> <real png> <edited png> [base url]
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [exe, ffmpeg, out, stills, realPng, editedPng, base = "https://lumeo.technology"] = process.argv.slice(2);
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
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
  // The header's contract-address chip is left out of the picture (the CA goes on the end card); nothing else changes.
  const css = 'div:has(> span > [aria-label="Copy contract address"]),div:has(> span > [aria-label="Contract address not published yet"]){display:none !important} nextjs-portal{display:none !important}';
  const add = () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); };
  if (document.head) add(); else addEventListener("DOMContentLoaded", add);
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const glide = (x, y, steps = 24) => page.mouse.move(x, y, { steps });
let t0 = 0;
const mark = (what) => console.log(`  ${((Date.now() / 1000 - t0)).toFixed(1)} s  ${what}`);
/** The first visible element matching `sel` whose text starts with `text`. */
async function byText(sel, text, timeout = 120_000) {
  const h = await page.waitForFunction((sel, text) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().startsWith(text) && e.getBoundingClientRect().width > 0), { timeout }, sel, text);
  return h.asElement();
}
async function hover(h, ms = 1400) {
  await h.evaluate((e) => e.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  await wait(500);
  const bb = await h.boundingBox();
  await glide(bb.x + Math.min(bb.width / 2, 160), bb.y + bb.height / 2, 30);
  await wait(ms);
}
/** Puts a card in the drop zone, as a visitor picking the file would. */
async function drop(file) {
  const zone = await page.waitForSelector("label:has(> input[type=file])", { visible: true });
  await zone.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "smooth" }));
  await wait(600);
  const bb = await zone.boundingBox();
  await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await wait(300);
  const input = await page.$('input[aria-label="Pick an image to check"]');
  await input.uploadFile(file);
  mark(`dropped ${path.basename(file)}`);
}

async function record(name, run) {
  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null);
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const start = Date.now() / 1000;
  t0 = start;
  console.log(name);
  await wait(400);
  try { await run(); } finally {
    await wait(700);
    await cdp.send("Page.stopScreencast");
    await cdp.detach();
  }
  const end = Date.now() / 1000;
  const dir = path.join(out, `${name}-frames`);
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
/** The verdict rows: each figure the image reads against the chain's. */
const rows = async () => page.$$eval("[aria-live=polite] li", (ls) => ls.map((l) => l.textContent.trim()));

await page.goto(`${base}/check`, { waitUntil: "networkidle2", timeout: 120_000 });
await wait(1500);
await glide(1400, 200, 4);
await wait(500);

await record("b42-real", async () => {
  await wait(1200);
  await drop(realPng);
  const ok = await byText("[aria-live=polite] p", "Matches the chain");
  mark("Matches the chain");
  console.log("  rows:", JSON.stringify(await rows()));
  await hover(ok, 1800);
  for (const li of await (await ok.evaluateHandle((e) => e.parentElement)).$$("li")) await hover(li, 1500);
  await wait(800);
});
await still("u42-real.jpg");

await record("b42-edited", async () => {
  await wait(800);
  await drop(editedPng);
  const no = await byText("[aria-live=polite] p", "Doesn't match the chain");
  mark("Doesn't match the chain");
  console.log("  rows:", JSON.stringify(await rows()));
  await hover(no, 1800);
  for (const li of await (await no.evaluateHandle((e) => e.parentElement)).$$("li")) await hover(li, 1600);
  await wait(800);
});
await glide(1560, 860, 10);
await wait(800);
await still("u42-edited.jpg");

await b.close();
