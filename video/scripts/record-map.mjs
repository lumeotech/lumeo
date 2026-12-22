// Records the takes of the map film (MapFilm.tsx) on the live /map: a real Chrome on the GPU (the city is WebGL), a
// drawn pointer, the DevTools screencast resampled to 30 fps at 2x. Takes and the picture the page saves go to <out dir>
// (public/map/, not committed); crops, timings and where the pointer stopped go to ../src/map-takes.json, with the kit
// colors of every project on the map (from /api/map) for the end card. It also measures the frame rate of the live city.
// Usage: node record-map.mjs <playwright-core dir> <chrome exe> <ffmpeg exe> <out dir> [only: city,hover,search,fps] [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, only = "", base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
const want = (n) => !only || only.split(",").includes(n);
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/map-takes.json", import.meta.url));
const saved = fs.existsSync(JSONFILE) ? JSON.parse(fs.readFileSync(JSONFILE, "utf8")) : { takes: {} };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Never stop on or name these in the film: the collab partner (Lumeo's own posts leave its name out), and names that read as trading hype.
const SKIP = /idlex|moon|chad|pump|gem\b|100x|degen|rich|money|cash|stonk|stock|fund|yield|wealth|tendies|cabal|grift|bull|hood/i;

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const dress = () => {
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)", filter: "drop-shadow(0 2px 4px rgba(0,0,0,.5))" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
};
/** Hides the contract-address chip in the header (the end card shows it). */
const hideCa = (page) => page.evaluate(() => { const at = (e) => /0x[0-9a-f]{4}/i.test(e.textContent ?? ""); for (const e of [...document.querySelectorAll("header *")].filter((e) => !e.children.length && at(e))) (e.closest("button,a,div") ?? e).parentElement.style.visibility = "hidden"; });
/** Puts the map's canvas at the top of the window, under the header. */
const frameCanvas = (page) => page.evaluate(() => { const c = document.querySelector("main canvas"); scrollTo(0, c.getBoundingClientRect().top + scrollY - 76); });

async function open(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  await page.addInitScript(dress);
  // Once with everything loaded, so the logos come from the browser's cache when the take loads the page again.
  await page.goto(`${base}/map`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await page.getByText(/projects · drag to turn/).waitFor({ timeout: 60_000 });
  await wait(4000);
  return { ctx, page };
}

/** Screencasts `run` into <name>.mp4 (30 fps, 2x). `mark` notes the frame something happens on. */
async function record({ ctx, page }, name, run, extra = {}) {
  const { width, height } = page.viewportSize(), cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: width * 2, maxHeight: height * 2 });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(300);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast"); await cdp.detach();
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${width * 2}:${height * 2}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-crf", "14", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved.takes[name] = { width, height, end: n, ...marks, ...extra };
  const inside = frames.filter((f) => f.t > t0 && f.t < t1), gaps = inside.slice(1).map((f, i) => f.t - inside[i].t);
  console.log(name, (t1 - t0).toFixed(1), "s,", (inside.length / (t1 - t0)).toFixed(1), "screencast fps, longest gap", Math.max(...gaps).toFixed(2), JSON.stringify(saved.takes[name]));
}
const glide = async (page, from, to, ms) => { const t0 = Date.now(); for (;;) { const t = Math.min(1, (Date.now() - t0) / ms), k = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2; await page.mouse.move(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k); if (t >= 1) return; await wait(16); } };
const cardText = (page) => page.evaluate(() => document.querySelector('section[aria-label="The map"] > div[aria-hidden="true"]')?.textContent ?? "");
/** The page's own frame rate over `ms`, from requestAnimationFrame: median and 10th-percentile fps. */
const fps = (page, ms = 4000) => page.evaluate((ms) => new Promise((ok) => { const t = []; let last = performance.now(); const end = last + ms; const f = (now) => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else { t.sort((a, b) => a - b); ok({ median: +(1000 / t[t.length >> 1]).toFixed(1), slow10: +(1000 / t[Math.floor(t.length * 0.9)]).toFixed(1), frames: t.length }); } }; requestAnimationFrame(f); }), ms);

const W = 1280, H = 1000;
if (want("city") || want("hover") || want("search")) {
  const s = await open(W, H), { page } = s;
  saved.hubs = await page.evaluate(() => fetch("/api/map").then((r) => r.json()).then((j) => j.hubs.map((h) => ({ c: h.colors, claimed: h.claimed }))));
  const canvas = async () => page.locator("main canvas").boundingBox();
  // 1. The page loads and the camera comes down onto the city; it turns on its own, then the pointer drags it round.
  if (want("city")) {
    // The live list is held back until the page is framed and the take is rolling, so the take has the camera coming down.
    let release; const gate = new Promise((r) => { release = r; });
    await page.route("**/api/map", async (route) => { await gate; await route.continue(); });
    await page.reload({ waitUntil: "load" });
    await page.locator("main canvas").waitFor(); await wait(1200); await hideCa(page); await frameCanvas(page); await wait(400); await frameCanvas(page);
    await page.mouse.move(W - 140, H - 40);
    await record(s, "city", async (mark) => {
      await wait(300); release();
      await page.getByText(/projects · drag to turn/).waitFor({ timeout: 30_000 }); mark("loaded"); await hideCa(page);
      await wait(3000);
      const c = await canvas(), a = { x: c.x + c.width * 0.62, y: c.y + c.height * 0.58 }, b = { x: c.x + c.width * 0.36, y: c.y + c.height * 0.55 };
      await glide(page, { x: W - 140, y: H - 40 }, a, 700); mark("grab");
      await page.mouse.down(); await glide(page, a, b, 1500); await page.mouse.up(); mark("let");
      await wait(1200);
    }, { canvas: await canvas() });
    await page.unroute("**/api/map");
  } else { await hideCa(page); await frameCanvas(page); await page.mouse.move(W / 2, 300); await page.mouse.down(); await glide(page, { x: W / 2, y: 300 }, { x: W / 2 - 300, y: 320 }, 900); await page.mouse.up(); await wait(1500); }
  // 2. Hover: find three towers off the middle (by name on the hover card), then glide through them.
  if (want("hover")) {
    const c = await canvas(), found = new Map();
    for (let y = 0.3; y <= 0.8; y += 0.05) for (let x = 0.18; x <= 0.82; x += 0.03) {
      const p = { x: Math.round(c.x + c.width * x), y: Math.round(c.y + c.height * y) };
      await page.mouse.move(p.x, p.y); await wait(110);
      const t = await cardText(page), name = t.split("Robinhood Chain Hub")[0].trim();
      if (name && !SKIP.test(name) && !found.has(name)) found.set(name, { ...p, t });
    }
    console.log("hoverable:", [...found.keys()].join(" | "));
    // Three far apart, left to right across the middle band.
    const pts = [...found.entries()].filter(([, p]) => p.y > c.y + c.height * 0.38 && p.y < c.y + c.height * 0.72);
    const want3 = [0.3, 0.5, 0.7].map((k) => pts.reduce((best, e) => (Math.abs(e[1].x - (c.x + c.width * k)) < Math.abs(best[1].x - (c.x + c.width * k)) ? e : best)));
    console.log("hover take:", want3.map(([n, p]) => `${n} @${p.x},${p.y}`).join(" | "));
    await page.mouse.move(c.x + c.width * 0.12, c.y + c.height * 0.85); await wait(400);
    await record(s, "hover", async (mark) => {
      let at = { x: c.x + c.width * 0.12, y: c.y + c.height * 0.85 };
      for (const [i, [, p]] of want3.entries()) { await glide(page, at, p, 650); at = p; mark(`on${i}`); await wait(1100); }
      await wait(200);
    }, { canvas: c, names: want3.map(([n]) => n) });
  }
  // 3. Search a project, the camera flies to it, then save its picture.
  if (want("search")) {
    const box = page.locator("#map-search"), b = await box.boundingBox(), c = await canvas();
    await page.mouse.move(c.x + c.width * 0.6, c.y + c.height * 0.5); await wait(300);
    await record(s, "search", async (mark) => {
      await glide(page, { x: c.x + c.width * 0.6, y: c.y + c.height * 0.5 }, { x: b.x + 120, y: b.y + b.height / 2 }, 700);
      await box.click(); mark("type");
      for (const ch of "pons") { await page.keyboard.type(ch); await wait(150); }
      await wait(700); mark("enter");
      await page.keyboard.press("Enter"); await wait(2600); mark("card");
      const pic = page.getByRole("button", { name: "Picture" }), pb = await pic.boundingBox();
      await glide(page, { x: b.x + 120, y: b.y + b.height / 2 }, { x: pb.x + pb.width / 2, y: pb.y + pb.height / 2 }, 800);
      const got = page.waitForEvent("download", { timeout: 30_000 });
      await pic.click(); mark("save");
      const d = await got; await d.saveAs(path.join(out, "picture.png")); console.log(d.suggestedFilename(), "saved");
      await wait(900);
    }, { canvas: c, search: b });
  }
  // The count the takes show (the live list can move by one between loads), for the opening's headline.
  saved.count = Number((await page.getByText(/projects · drag to turn/).textContent()).match(/\d+/)[0]);
  console.log("count on screen", saved.count, "hubs", saved.hubs.length);
  await s.ctx.close();
}
// 4. The live city's frame rate: a desktop window, and a phone-sized one with the CPU slowed 4x.
if (want("fps")) {
  const s = await open(W, H); await frameCanvas(s.page); await wait(1500);
  const desktop = await fps(s.page);
  await s.ctx.close();
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), page = await ctx.newPage();
  await page.goto(`${base}/map`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await page.getByText(/\d+ projects/).waitFor({ timeout: 60_000 }); await frameCanvas(page); await wait(3000);
  const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const phone = await fps(page);
  await ctx.close();
  saved.fps = { desktop, phone4xCpu: phone, at: new Date().toISOString() };
  console.log("fps", JSON.stringify(saved.fps));
}
await browser.close();
fs.writeFileSync(JSONFILE, JSON.stringify(saved));
