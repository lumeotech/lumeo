// Records the takes of the GIF and sticker film (GifStickers.tsx) on /design: a real Chrome on the GPU (the glossy turn is
// WebGL), a drawn pointer, the DevTools screencast resampled to 30 fps at 2560 x 1440 (a 1280 x 720 window at 2x, so the
// film can go close). The design is typed off camera. Every file the film plays is one the page gave: the GIF and the six
// stickers are saved to files/ as downloaded (the GIF also as MP4, for Remotion). Timings and file sizes go to ../src/gif-stickers-takes.json.
// The contract address for the end card is read from the live site's header chip into ca.txt, whatever the base is.
// Usage: node record-gif-stickers.mjs <playwright-core dir> <chrome exe> <ffmpeg exe> <out dir> [base, default https://lumeo.technology]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const [pw, exe, ffmpeg, out, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
const files = path.join(out, "files");
fs.rmSync(files, { recursive: true, force: true }); fs.mkdirSync(files, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const dress = () => {
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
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
};

const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, acceptDownloads: true });

// The contract address, from the live site only.
const home = await ctx.newPage();
await home.goto("https://lumeo.technology", { waitUntil: "domcontentloaded", timeout: 60_000 });
const ca = /0x[0-9a-fA-F]{40}/.exec(await home.locator("header").first().evaluate(async (h) => { await new Promise((r) => setTimeout(r, 4000)); return h.outerHTML; }))?.[0];
if (ca) fs.writeFileSync(path.join(out, "ca.txt"), ca); else console.log("the live header has no contract address in it");
await home.close();

const page = await ctx.newPage();
page.setDefaultTimeout(20_000);
await page.addInitScript(dress);
await page.goto(`${base}/design`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
await wait(3500);
const glide = (x, y, steps = 24) => page.mouse.move(x, y, { steps });
const to = async (loc) => { const b = await loc.boundingBox(); await glide(b.x + b.width / 2, b.y + b.height / 2); await wait(120); };
const press = async (loc, pause = 400) => { await to(loc); await page.mouse.down(); await wait(60); await page.mouse.up(); await wait(pause); };
const btn = (name) => page.getByRole("button", { name, exact: true }).first();
const radio = (name, group) => (group ? page.getByRole("radiogroup", { name: group, exact: true }) : page).getByRole("radio", { name, exact: true }).first();

/** Screencasts `run` into <name>.mp4 (30 fps) and a still of its last picture. */
async function record(name, run) {
  const cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 2560, maxHeight: 1440 });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(400);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast"); await cdp.detach();
  const dir = path.join(out, `${name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const n = Math.round((t1 - t0) * 30);
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  fs.copyFileSync(path.join(dir, `${String(n - 1).padStart(5, "0")}.jpg`), path.join(out, `${name}.jpg`));
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=2560:1440:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  takes[name] = { ...marks, end: n };
  console.log(name, (t1 - t0).toFixed(1), "s,", frames.length, "painted, frames:", JSON.stringify(marks));
}
const sizes = {}, takes = {};
/** Clicks a button that saves a file, and keeps the file. */
async function saves(button, pause = 1200) {
  const got = page.waitForEvent("download", { timeout: 60_000 });
  await press(button, 0);
  const d = await got, name = d.suggestedFilename();
  await d.saveAs(path.join(files, name));
  sizes[name] = fs.statSync(path.join(files, name)).size;
  await wait(pause);
  return name;
}

fs.writeFileSync(path.join(out, "logo.svg"), await (await page.request.get(`${base}/lumeo-icon.svg`)).body()); // for the opening's logo.jpg

// Off camera: two scenes in the sample kit, the first with a Silk block.
const frames = page.getByRole("group", { name: "Frames" }).getByRole("button", { name: /checks pass$/ });
await page.getByLabel("What happened?").fill("New release: GIFs and stickers, made from your kit");
await wait(1200);
await press(page.getByRole("button", { name: /Use the Stack layout/ }), 1500);
await press(radio("New frame"), 500);
await page.getByLabel("What happened?").fill("Community call this Friday at 5 PM: bring your questions");
await wait(1200);
await press(page.getByRole("button", { name: /Add a frame in the Center layout/ }), 2000);
await press(frames.first(), 1200);
await press(btn("Materials"), 1500);
await press(radio("Block"), 500);
await press(btn("Add Silk"), 4500);
await press(page.getByRole("button", { name: "Close panel" }).first(), 900);
await press(btn("Export"), 1500);
await press(frames.first(), 900);
await page.keyboard.press("Shift+2"); await wait(1200);
await page.keyboard.press("Escape"); await wait(600);
const count = await frames.count(), passing = await frames.evaluateAll((l) => l.every((b) => /^(.*): (\d) of \2 /.test(b.getAttribute("aria-label"))));
if (count !== 2 || !passing) throw new Error(`expected two frames that pass, got ${count}`);
await page.screenshot({ path: path.join(out, "setup.jpg"), type: "jpeg", quality: 85 });

const estimate = () => page.getByText(/ s · about /).first().waitFor();
// 1. The video as a GIF: its size is known before it is saved.
await estimate();
await glide(560, 330);
let gifName = "";
await record("gif", async (mark) => {
  await wait(400);
  mark("small"); await press(radio("480 px", "Width"), 500); await estimate(); mark("smallKnown"); await wait(900);
  mark("big"); await press(radio("800 px", "Width"), 500); await estimate(); mark("bigKnown"); await wait(900);
  mark("save"); gifName = await saves(btn("Save GIF"), 1500);
});
execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-i", path.join(files, gifName), "-r", "30", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "12", path.join(files, "video-gif.mp4")]);

// 2. The logo as a sticker: draw in, pulse, glossy turn, on a light and a dark chat.
await glide(1150, 500); await page.mouse.wheel(0, 260);
await wait(600);
await record("motions", async (mark) => {
  mark("draw"); await to(radio("Draw in", "Motion")); await wait(2600);
  mark("pulse"); await press(radio("Pulse", "Motion"), 2400);
  mark("turn"); await press(radio("Glossy turn", "Motion"), 3200);
});
await record("finishes", async (mark) => {
  for (const f of ["Chrome", "Liquid", "Satin", "Holo"]) { await press(radio(f, "Finish"), 250); mark(f); await wait(1900); }
  mark("save"); await saves(btn("Telegram"), 1600);
});

// The other files the film plays, saved off camera.
for (const f of ["Chrome", "Liquid", "Satin"]) { await press(radio(f, "Finish"), 800); await saves(btn("Telegram"), 400); }
for (const k of ["Draw in", "Pulse"]) { await press(radio(k, "Motion"), 800); await saves(btn("Telegram"), 400); }
// Each sticker file as pictures, with its see-through part (libvpx; the default VP9 decoder drops it).
fs.mkdirSync(path.join(files, "frames"), { recursive: true });
for (const f of Object.keys(sizes).filter((n) => n.endsWith(".webm")))
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-c:v", "libvpx-vp9", "-i", path.join(files, f), "-pix_fmt", "rgba", path.join(files, "frames", `${/telegram-(.+)\.webm$/.exec(f)[1]}-%03d.png`)]);
// The film reads its cuts and the file sizes from here, so a new recording needs no edit there.
fs.writeFileSync(new URL("../src/gif-stickers-takes.json", import.meta.url), JSON.stringify({ takes, sizes }, null, 2) + "\n");
console.log(sizes, ca);
await browser.close();
