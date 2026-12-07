// Records the Build log clips (tech-update series) against production: a real browser drives the live studio,
// with a visible pointer and typing. Each clip is saved as MP4 (H.264, 30 fps, 1920 x 1080). Downloads are saved to
// <out dir>/downloads so the real exported files can be shown.
// Usage: node record-buildlog.mjs <chrome exe> <ffmpeg exe> <out dir> <logo svg> [base url] [clip names, comma-separated]
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [exe, ffmpeg, out, logoFile, base = "https://lumeo.technology", only] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--hide-scrollbars", "--window-size=1600,900"] });
const page = await b.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });

// A visible pointer and click ripple, drawn in the page (headless screenshots carry no OS cursor).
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
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let mx = 800, my = 450;
async function glide(x, y, steps = 22) {
  await page.mouse.move(x, y, { steps });
  mx = x; my = y;
}
async function box(target) {
  const h = typeof target === "string" ? await page.waitForSelector(target, { visible: true }) : target;
  await h.evaluate((e) => e.scrollIntoView({ block: "nearest", inline: "nearest" }));
  await wait(150);
  return { h, bb: await h.boundingBox() };
}
async function click(target, pause = 250) {
  const { bb } = await box(target);
  await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await wait(120);
  await page.mouse.down(); await wait(60); await page.mouse.up();
  await wait(pause);
}
/** The first visible button or radio whose text (or aria-label) starts with `t`. */
async function byText(t, scope = "button,[role=radio],[role=tab]") {
  const hs = await page.$$(scope);
  for (const h of hs) {
    const ok = await h.evaluate((e, t) => {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const s = (e.getAttribute("aria-label") ?? "") + "|" + e.textContent.trim();
      return s.split("|").some((x) => x.startsWith(t));
    }, t);
    if (ok) return h;
  }
  throw new Error(`no visible control "${t}"`);
}
const clickText = async (t, pause, scope) => click(await byText(t, scope), pause);
async function typeInto(sel, text, delay = 45, clear = true) {
  await click(sel, 100);
  if (clear) { await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace"); }
  await page.keyboard.type(text, { delay });
}
async function scrollTo(sel, offset = 90) {
  await page.evaluate((sel, offset) => {
    const el = document.querySelector(sel);
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - offset, behavior: "smooth" });
  }, sel, offset);
  await wait(700);
}

/**
 * Records a clip over the DevTools screencast: every painted frame arrives with its timestamp, and the clip is then
 * resampled to an exact 30 fps (each output frame shows the latest painted frame at that moment).
 */
async function record(name, run) {
  if (only && !only.split(",").includes(name)) return;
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

// The studio header carries a contract-address chip; the series never shows a contract address, so that one chip is
// left out of the recording (display: none). Nothing else on the page is changed.
await page.evaluateOnNewDocument(() => {
  const css = 'div:has(> span > [aria-label="Copy contract address"]){display:none !important}';
  const add = () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); };
  if (document.head) add(); else addEventListener("DOMContentLoaded", add);
});

const downloads = path.join(out, "downloads");
fs.mkdirSync(downloads, { recursive: true });
const browserCdp = await b.target().createCDPSession();
await browserCdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: path.resolve(downloads), eventsEnabled: true });

/** A clean studio: storage cleared, the sample kit, scrolled to step 1 like the demo. */
async function fresh() {
  await page.goto(base + "/studio", { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await wait(1500);
  await scrollTo("#kit-select", 215);
  await glide(900, 500, 1);
}
const textOnPage = (re) => page.evaluate((src) => new RegExp(src).test(document.body.innerText), re.source);
async function until(re, ms) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await textOnPage(re)) return true; await wait(250); }
  return false;
}
const want = (name) => !only || only.split(",").includes(name);

/* ---------- #7 colors from your logo ---------- */
if (want("b7-logo")) {
  await fresh();
  await record("b7-logo", async () => {
    await clickText("New kit", 500);
    await typeInto('input[aria-label="Kit name"]', "My brand", 70);
    const drop = await page.$('input[aria-label="Upload a logo (SVG or PNG)"]');
    const zone = await drop.evaluateHandle((e) => e.closest("label") ?? e.parentElement);
    const { bb } = await box(zone);
    await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await wait(400);
    await drop.uploadFile(logoFile);
    await wait(1800);
    await clickText("Apply", 2200);
    const first = await page.$("#studio-canvas button[aria-pressed]");
    const f = await box(first);
    await glide(f.bb.x + f.bb.width * 0.6, f.bb.y + f.bb.height * 0.5);
    await wait(1200);
    await clickText("Write it myself", 400);
    await typeInto("#sentence", "Your logo sets the colors", 45);
    await page.keyboard.press("Tab");
    await wait(1600);
    await glide(f.bb.x + f.bb.width * 0.5, f.bb.y + f.bb.height * 0.45);
    await wait(1400);
  });
  console.log("contrast after apply:", await page.evaluate(() => [...document.querySelectorAll("*")].map((e) => e.textContent.trim()).find((t) => /^\d+(\.\d)?:1$/.test(t))));
}

/* ---------- #8 batch: a week in one ZIP ---------- */
const WEEK = [
  "The AI art director is live in the studio",
  "Your brand kit, set once: logo, colors, type",
  "Eight formats from one sentence",
  "Batch: a week of posts in one ZIP",
  "Six brand checks and Auto-fix in the editor",
  "Short video, made in your browser",
  "API v1: the layout engine over HTTP",
];
if (want("b8-batch")) {
  await fresh();
  await record("b8-batch", async () => {
    await clickText("Batch", 700);
    await typeInto("#batch", WEEK.join("\n"), 16);
    await wait(1800);
    const pass = await until(/7 of 7 pass every check/, 8000);
    console.log("7 of 7 pass:", pass);
    await wait(1000);
    await clickText("Download ZIP", 400);
    const done = await until(/Downloaded \d+ images as one ZIP/, 150000);
    console.log("zip downloaded:", done);
    await wait(2200);
  });
  console.log("downloads:", fs.readdirSync(downloads));
}

await b.close();
