// Records the clips for the Radar Page video (RadarPage.tsx) from /radar, the app-shell version with the Live trace,
// Latest catch, the case file and By original. Same capture as record-radar.mjs: a real browser, a drawn pointer, the
// DevTools screencast resampled to 30 fps, 1920 x 1080.
// p-trace: the page at rest; waits (up to WAIT_MIN minutes) until a launch arrives in the Live trace while the page is
//          open, and keeps the 8 s before and the 6 s after it ("1 new", the row sliding in, the countdown).
// p-latest: the pointer over Latest catch.
// p-case: a case file (the verdict and both logos), then closed: Latest catch, or the card named CASE.
// p-byorig: By original, the gallery scrolled to the group named GROUP (or just down the groups).
// Every real name in the picture is checked by eye before use: verify/ gets each flagged card of the first screens
// (both logos side by side). ONLY=p-latest,p-case records just those clips.
// Usage: node record-radar-page.mjs <playwright-core dir> <browser exe> <ffmpeg exe> <out dir> <stills dir> [base url] [add url]
// [add url] is for a timing test on a local server with sample data only: it is called once to make a launch arrive.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const [pw, exe, ffmpeg, out, stills, base = "https://lumeo.technology", addUrl] = process.argv.slice(2);
const WAIT_MIN = Number(process.env.WAIT_MIN ?? 20);
const { CASE, GROUP, ONLY, AVOID } = process.env;
// AVOID=a,b: names that must not be in the first rows of the trace (a doubtful flag, a name unfit for a brand video).
const avoid = (AVOID ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const want = (name) => !ONLY || ONLY.split(",").includes(name);
const { chromium } = createRequire(import.meta.url)(pw);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stills, { recursive: true });
const b = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars"] });
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2 });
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
  // The dev-server badge (local timing tests only) stays out of the picture.
  const add = () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none !important}"; document.head.appendChild(s); };
  if (document.head) add(); else addEventListener("DOMContentLoaded", add);
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const glide = (x, y, steps = 24) => page.mouse.move(x, y, { steps });
async function press(loc, pause = 300) {
  const bb = await loc.boundingBox();
  await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await wait(150);
  await page.mouse.down(); await wait(60); await page.mouse.up();
  await wait(pause);
}
/** Smooth-scrolls the gallery column (it scrolls on its own, not the window). */
const scrollMain = async (by, ms) => { await page.evaluate((by) => document.querySelector("main").scrollBy({ top: by, behavior: "smooth" }), by); await wait(ms); };

/** Screencast `run`; with `keep` = [from, to] seconds (negative = from the end), only that stretch is written. */
async function record(name, run, keep) {
  if (!want(name)) return;
  const cdp = await ctx.newCDPSession(page);
  let frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    // A long wait keeps only the last 16 s in memory.
    if (keep && frames.length > 60 && frames[frames.length - 1].t - frames[0].t > 16) frames = frames.filter((x) => x.t > f.metadata.timestamp - 16);
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null);
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  let t0 = Date.now() / 1000;
  await wait(400);
  try { await run(); } finally {
    await wait(700);
    await cdp.send("Page.stopScreencast");
    await cdp.detach();
  }
  const t1 = Date.now() / 1000;
  if (keep) t0 = Math.max(frames[0].t, t1 + keep);
  const dir = path.join(out, `${name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true });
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

const TRACE = 'aside[aria-label="Live trace"]:visible';
const HERO = 'section[aria-label="Latest catch"] button';

await page.goto(`${base}/radar`, { waitUntil: "networkidle", timeout: 120_000 });
await wait(2000);
await glide(1000, 700, 4);
await still("page-top.jpg");

// 1. The trace, until a launch arrives while the page is open (the page reads the radar again every 60 s). With AVOID,
// first waits (reloading each minute) until none of those names is in the first 10 rows.
if (want("p-trace") && avoid.length) {
  const deadline = Date.now() + WAIT_MIN * 60_000;
  for (;;) {
    const names = await page.locator(`${TRACE} ol > li`).evaluateAll((ls) => ls.slice(0, 10).map((l) => l.innerText));
    if (!names.some((t) => avoid.some((a) => t.includes(a)))) break;
    if (Date.now() > deadline) throw new Error("the avoided names stayed in the trace");
    await wait(60_000);
    await page.reload({ waitUntil: "networkidle" }); await wait(2000); await glide(1000, 700, 4);
  }
  console.log("trace clear of", avoid.join(", "));
}
let arrived = false;
await record("p-trace", async () => {
  await glide(1380, 420, 40);
  if (addUrl) setTimeout(() => fetch(addUrl).catch(() => null), 3000);
  const end = Date.now() + WAIT_MIN * 60_000;
  while (Date.now() < end) {
    if (/\bnew\b/.test(await page.locator(`${TRACE} h2 + span`).innerText())) { arrived = true; break; }
    await wait(500);
  }
  await wait(6000);
}, -14);
console.log(arrived ? "a launch arrived during the take" : `no launch arrived in ${WAIT_MIN} min: p-trace shows the countdown only`);
await still("page-trace.jpg");

// What the trace and Latest catch show, for the check by eye.
const verify = path.join(stills, "verify");
fs.mkdirSync(verify, { recursive: true });
fs.writeFileSync(path.join(verify, "hero.txt"), await page.locator(HERO).innerText());
await page.locator(HERO).screenshot({ path: path.join(verify, "00-hero.png") });
const cards = page.locator("main ul > li");
for (let i = 0; i < Math.min(16, await cards.count()); i++) {
  await cards.nth(i).scrollIntoViewIfNeeded(); await wait(250);
  await cards.nth(i).screenshot({ path: path.join(verify, `card-${String(i + 1).padStart(2, "0")}.png`) });
}
await page.evaluate(() => document.querySelector("main").scrollTo({ top: 0 })); await wait(800);

// 2. Latest catch, 3. a case file.
await record("p-latest", async () => {
  await glide(900, 700, 20); await wait(600);
  const bb = await page.locator(HERO).boundingBox();
  await glide(bb.x + bb.width * 0.3, bb.y + bb.height * 0.45, 40); await wait(1400);
  await glide(bb.x + bb.width * 0.78, bb.y + bb.height * 0.5, 40); await wait(1800);
  await glide(bb.x + bb.width * 0.62, bb.y + bb.height * 0.62, 30); await wait(1600);
});
await record("p-case", async () => {
  await press(CASE ? page.locator("main ul > li button").filter({ hasText: CASE }).first() : page.locator(HERO), 2600);
  await glide(1250, 380, 40); await wait(1500);
  await glide(1450, 380, 30); await wait(1500);
  await still("page-case.jpg");
  await page.keyboard.press("Escape"); await wait(1000);
});

// 4. By original: the copies under what they copied. With GROUP the switch and the scroll happen off camera, so only
// that group (and what follows it) is ever in the picture.
if (GROUP && want("p-byorig")) {
  await press(page.getByRole("button", { name: "By original" }), 1600);
  const by = await page.evaluate((g) => {
    const h = [...document.querySelectorAll("main h2")].find((x) => x.textContent.trim() === g);
    return h ? h.getBoundingClientRect().top - document.querySelector("main").getBoundingClientRect().top - 24 : null;
  }, GROUP);
  if (by == null) throw new Error(`no group named ${GROUP}`);
  await page.evaluate((by) => document.querySelector("main").scrollBy({ top: by }), by); await wait(1500);
}
await record("p-byorig", async () => {
  if (GROUP) {
    await glide(300, 420, 30); await wait(900);
    await glide(900, 420, 40); await wait(900);
    await glide(560, 560, 40); await wait(1200);
    await glide(1100, 560, 40); await wait(1400);
  } else {
    await press(page.getByRole("button", { name: "By original" }), 1600);
    await glide(700, 640, 30);
    await scrollMain(520, 1900);
    await scrollMain(560, 1900);
  }
  await wait(900);
  await still("page-byorig.jpg");
});

await b.close();
