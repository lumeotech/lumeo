// Records the /live film (LiveLogo.tsx) on the live site, in two parts that can run side by side:
//   clips  the MP4s the page itself saves (Save video > Save MP4), 1080p at 60 fps, all of our own demo track
//   takes  the page in use, a real Chrome on the GPU with a drawn pointer, clicks placed on the beat
// The page writes its place in the song into its slider on every frame. The takes log that, so the film can put each
// take at its own moment of the song: that is what keeps picture and sound together. Written to live-logo-takes.json.
// The site header, which carries the contract address, is out of the window; the address for the end card is Demo.tsx's,
// and `takes` checks it against the live header.
// Usage: node record-live-logo.mjs <playwright-core dir> <clips|takes> [clip names, comma-separated]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const [pw, part, only] = process.argv.slice(2), URL_ = "https://lumeo.technology/live", BEAT = 60 / 124, BAR = 4 * BEAT;
const { chromium } = createRequire(`${pw}/x.js`)("playwright-core");
const out = fileURLToPath(new URL("../public/live-logo/", import.meta.url)), ffmpeg = fileURLToPath(new URL("../node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe", import.meta.url));
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs in the page: no header, a pointer people can see, and its click ring. */
const dress = () => addEventListener("DOMContentLoaded", () => {
  const s = document.createElement("style");
  s.textContent = 'header:has(a[aria-label="Lumeo home"]){display:none !important}';
  const c = document.createElement("div");
  c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  c.style.cssText = "position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);filter:drop-shadow(0 2px 4px rgba(0,0,0,.5))";
  document.documentElement.append(s, c);
  addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 5}px,${e.clientY - 3}px)`; }, true);
});

async function open(size) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1.5, acceptDownloads: true }), page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  await page.addInitScript(dress);
  await page.goto(URL_, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("[aria-label=Scene] img").length === 5);
  return page;
}
const scene = (page, name) => page.getByRole("radio", { name, exact: true }).click();
/** Puts the song at `t`, as moving the strip does, and lets go of the slider so the page writes to it again. */
const seek = (page, t) => page.locator("input[type=range]").evaluate((e, t) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, String(t)); e.dispatchEvent(new Event("input", { bubbles: true })); e.blur(); }, t);
async function wear(page, kit) {
  if (kit === "Lumeo sample") return;
  await page.locator('[aria-label^="Brand kit"]').click();
  await page.locator(`button[title="${kit}"]`).click();
  await wait(400);
  await page.waitForFunction(() => document.querySelectorAll("[aria-label=Scene] img").length === 5);
}

/** name: kit, scene, shape, where in the song it starts. 15 s each. */
const LATE = 15.9, CLIPS = {
  chrome: ["Lumeo sample", "Chrome", "16:9", LATE], pixels: ["Lumeo sample", "Pixels", "16:9", LATE], glass: ["Lumeo sample", "Glass", "16:9", LATE], tunnel: ["Lumeo sample", "Tunnel", "16:9", LATE], record: ["Lumeo sample", "Record", "16:9", LATE],
  "kit-midnight": ["Midnight", "Chrome", "9:16", LATE], "kit-paper": ["Paper", "Tunnel", "9:16", LATE], "kit-forest": ["Forest", "Glass", "9:16", LATE], "kit-neon": ["Neon", "Pixels", "9:16", LATE], "kit-candy": ["Candy", "Chrome", "9:16", LATE],
  "shape-16x9": ["Midnight", "Tunnel", "16:9", 0], "shape-1x1": ["Midnight", "Tunnel", "1:1", 0], "shape-9x16": ["Midnight", "Tunnel", "9:16", 0],
};
if (part === "clips") for (const [name, [kit, look, shape, from]] of Object.entries(CLIPS)) {
  if (only && !only.split(",").includes(name)) continue;
  const page = await open({ width: 1280, height: 800 }), t = Date.now();
  await wear(page, kit);
  await scene(page, look);
  const play = page.getByRole("button", { name: "Play with sound" });
  await play.click(); await wait(300); await page.getByRole("button", { name: "Pause", exact: true }).click();
  await seek(page, from);
  await page.getByRole("button", { name: "Save video" }).click();
  await page.getByRole("radio", { name: shape, exact: true }).click();
  await page.getByRole("radio", { name: "15 s", exact: true }).click();
  const got = page.waitForEvent("download", { timeout: 180_000 });
  await page.getByRole("button", { name: "Save MP4" }).click();
  await (await got).saveAs(`${out}${name}.mp4`);
  console.log(name, ((Date.now() - t) / 1000).toFixed(0), "s:", await page.locator("p[aria-live=polite]").textContent());
  await page.context().close();
}

const takes = {};
/** Screencasts `run`. `run` gets a clock: at(t) waits until the song is at t seconds. */
async function record(name, page, run) {
  const cdp = await page.context().newCDPSession(page), frames = [];
  // The slider moves in tenths, so the song's exact place is read from the moments it steps.
  await page.evaluate(() => { window.__log = []; let was = null; const e = document.querySelector("input[type=range]"); const f = () => { if (e.isConnected && e.value !== was) { was = e.value; window.__log.push([Date.now() / 1000, +was]); } requestAnimationFrame(f); }; f(); });
  const place = async () => { const l = (await page.evaluate(() => window.__log)).slice(-12), off = l.map(([d, v]) => v - 0.05 - d).sort((a, b) => a - b); return off[off.length >> 1]; };
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1476, maxHeight: 1080 });
  await wait(1500);
  const t0 = Date.now() / 1000;
  let off = null;
  const at = async (t) => { off ??= await place(); await wait(Math.max(0, (t - off) * 1000 - Date.now())); };
  await run(at);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast"); await cdp.detach();
  off ??= await place(); // not after a run that went round the loop
  const dir = `${out}${name}-frames`, n = Math.round((t1 - t0) * 60);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  for (let i = 0, j = 0; i < n; i++) { while (frames[j + 1]?.t <= t0 + i / 60) j++; fs.writeFileSync(`${dir}/${String(i).padStart(5, "0")}.jpg`, Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "60", "-i", `${dir}/%05d.jpg`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "15", "-g", "15", `${out}${name}.mp4`]);
  fs.rmSync(dir, { recursive: true, force: true });
  takes[name] = Math.round((t0 + off) * 1000) / 1000; // the song's place at the take's first frame
  console.log(name, (t1 - t0).toFixed(2), "s from", frames.length, "painted frames, first frame at", takes[name], "s of the song");
}

if (part === "takes") {
  const ca = /CA = "(0x[0-9a-f]{40})"/.exec(fs.readFileSync(new URL("../src/Demo.tsx", import.meta.url), "utf8"))[1];
  const page = await open({ width: 984, height: 720 });
  console.log("the live page carries the end card's address:", (await page.content()).toLowerCase().includes(ca));
  const mid = async (loc, steps = 26) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); };
  const press = async () => { await page.mouse.down(); await wait(50); await page.mouse.up(); };
  await page.mouse.move(520, 300);
  // 1. Play, pressed as bar 8 starts, where the track goes quiet before the drop.
  const play = page.getByRole("button", { name: "Play with sound" });
  await play.click(); await wait(300); await page.getByRole("button", { name: "Pause", exact: true }).click();
  await seek(page, 15.5);
  await page.mouse.move(520, 300); await mid(play); await wait(500);
  await record("play", page, async () => { await wait(700); await press(); await wait(700); await page.mouse.move(700, 250, { steps: 40 }); await wait(4600); });
  await page.screenshot({ path: `${out}play.jpg`, type: "jpeg" });
  // 2. Save video: the three shapes, one on each beat of bar 15.
  await seek(page, 24.5);
  const save = page.getByRole("button", { name: "Save video" });
  await mid(save); await wait(500);
  await record("save", page, async (at) => {
    await at(14.5 * BAR); await press();
    const pill = (s) => page.getByRole("radio", { name: s, exact: true });
    await pill("16:9").waitFor();
    await mid(pill("1:1"), 12); await at(15 * BAR); await press();
    await mid(pill("9:16"), 12); await at(15 * BAR + 2 * BEAT); await press();
    await at(16.4 * BAR);
  });
  await page.screenshot({ path: `${out}save.jpg`, type: "jpeg" });
  fs.writeFileSync(new URL("../src/live-logo-takes.json", import.meta.url), JSON.stringify({ takes, late: LATE }, null, 2) + "\n");
}
await browser.close();
