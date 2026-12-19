// Records the takes of the two /design films (CanvasVideo.tsx, BrandMaterials.tsx) on the live site: a real Chrome on the
// GPU (the materials are WebGL), a drawn pointer, the DevTools screencast resampled to 30 fps, 1920 x 1080 (a 1600 x 900
// window at 1.2x). Each film is one fresh browser (a design starts empty), its takes in order on the same page.
// Only the block's X and Y are typed; a download the export starts is refused. The editor has no contract chip, and any text
// that is the contract address would be hidden all the same.
// Also writes stills/: the live tiles of the seven looks and four finishes in the Lumeo sample kit, and a still per take.
// Usage: node record-canvas-materials.mjs <playwright-core dir> <chrome exe> <ffmpeg exe> <out dir> [a|b]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const [pw, exe, ffmpeg, out, only] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
const stills = path.join(out, "stills");
fs.mkdirSync(stills, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const dress = () => {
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
  const hide = () => { for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden"; };
  new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => { mount(); hide(); }); else { mount(); hide(); }
};

async function open() {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2, acceptDownloads: false });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20_000);
  await page.addInitScript(dress);
  await page.goto("https://lumeo.technology/design", { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await wait(3500);
  await page.mouse.move(840, 470);
  const glide = (x, y, steps = 26) => page.mouse.move(x, y, { steps });
  const to = async (loc) => { const b = await loc.boundingBox(); await glide(b.x + b.width / 2, b.y + b.height / 2); await wait(140); };
  const press = async (loc, pause = 400) => { await to(loc); await page.mouse.down(); await wait(60); await page.mouse.up(); await wait(pause); };
  /** A native select: the pointer goes to it, the value changes (headless shows no drop-down). */
  const choose = async (loc, value, pause = 600) => { await to(loc); await page.mouse.down(); await page.mouse.up(); await loc.selectOption(value); await wait(pause); };
  const btn = (name, exact = true) => page.getByRole("button", { name, exact }).first();
  const radio = (name) => page.getByRole("radio", { name, exact: true }).first();
  return { ctx, page, glide, to, press, choose, btn, radio };
}

/** Screencasts `run` into <name>.mp4 (30 fps) and saves a still of its last picture. */
async function record(page, name, run) {
  const cdp = await page.context().newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080 });
  await wait(400);
  const t0 = Date.now() / 1000;
  await run();
  await wait(500);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast"); await cdp.detach();
  const dir = path.join(out, `${name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const n = Math.round((t1 - t0) * 30);
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-g", "30", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  await page.screenshot({ path: path.join(stills, `${name}.jpg`), type: "jpeg", quality: 90, timeout: 8000 }).catch(() => console.log("no still for", name));
  console.log(name, (t1 - t0).toFixed(1), "s,", frames.length, "painted");
}

/** Film A: two frames become two scenes; motion per layer, a pixel wipe, music, Export MP4. */
if (!only || only === "a") {
  const { ctx, page, glide, to, press, choose, btn, radio } = await open();
  await record(page, "a-frames", async () => {
    await wait(700);
    await press(radio("New frame"), 700);
    await press(btn("Add a frame in the Badge layout"), 1600);
    await press(page.getByRole("button", { name: "Close panel" }).first(), 900);
    await press(btn("Video"), 2400);
  });
  await record(page, "a-motion", async () => {
    await press(page.getByRole("list", { name: "Scenes" }).getByRole("button").first(), 700);
    await choose(page.getByRole("combobox", { name: "Headline enters with" }), "type", 700);
    await to(page.getByRole("combobox", { name: "Logo enters with" })); await wait(900);
    await press(btn("Play"), 3600);
    if (await btn("Pause").count()) await btn("Pause").click();
  });
  await record(page, "a-scenes", async () => {
    await press(page.getByRole("list", { name: "Scenes" }).getByRole("button").filter({ hasText: /^2\./ }), 800);
    await choose(page.getByRole("combobox", { name: "Transition into this scene" }), "pixel", 800);
    await choose(page.getByRole("combobox", { name: "Music" }), "pulse", 800);
    // play across the cut into scene 2
    const scrub = page.getByRole("slider", { name: "Scrub" }), b = await scrub.boundingBox();
    await glide(b.x + b.width * 0.36, b.y + b.height / 2); await page.mouse.down(); await glide(b.x + b.width * 0.4, b.y + b.height / 2, 6); await page.mouse.up(); await wait(300);
    await press(btn("Play"), 3800);
  });
  await record(page, "a-export", async () => {
    await press(btn("Export MP4"), 300);
    const end = Date.now() + 25_000;
    while (Date.now() < end && /Making the video/.test(await page.locator("section[aria-label=Video]").innerText())) await wait(250);
    await wait(1500);
  });
  await ctx.close();
}

/** Film B: the Materials rail (looks, Shuffle), the kit logo in 3D, a kit switch, the contrast check and Auto-fix. */
if (!only || only === "b") {
  const { ctx, page, glide, to, press, btn, radio } = await open();
  await record(page, "b-looks", async () => {
    await press(btn("Materials"), 1200);
    for (const n of ["Twist", "Fluted glass", "Silk"]) { await to(btn(`Add ${n}`)); await wait(200); }
    await press(btn("Add Silk"), 2600);
    await press(page.getByRole("button", { name: /^Shuffle ·/ }).first(), 2200);
    await press(page.getByRole("button", { name: /^Shuffle ·/ }).first(), 2200);
  });
  // the live tiles, for the film's own pictures
  for (const n of ["Silk", "Fluted glass", "Twist", "Orbit", "Pillars", "Tiles", "Pixels", "Chrome", "Liquid", "Satin", "Holo"]) {
    const url = await page.locator(`canvas[aria-label="${n} in this kit"]`).first().evaluate((c) => c.toDataURL("image/png"));
    fs.writeFileSync(path.join(stills, `tile-${n.toLowerCase().replace(" ", "-")}.png`), Buffer.from(url.split(",")[1], "base64"));
  }
  await record(page, "b-logo", async () => {
    await press(radio("Block"), 600);
    await press(btn("Add Chrome"), 3800);
    await page.keyboard.press("Shift+1"); await wait(1200);
    for (const f of ["Liquid", "Holo"]) await press(page.getByRole("radiogroup", { name: "Finish" }).getByRole("radio", { name: f }), 2600);
  });
  await record(page, "b-kit", async () => {
    // only kits in the first rows of the library (the rest need a scroll); each material draws again, one at a time
    for (const k of ["Sunset", "Neon"]) {
      await press(page.getByRole("button", { name: /^Brand kit:/ }), 700);
      await press(page.locator("[role=dialog]").first().getByText(k, { exact: true }), 300);
      if (await page.locator("[role=dialog]").count()) await page.keyboard.press("Escape");
      await wait(7500);
    }
  });
  await ctx.close();
}
/** Film B, last take: the 3D logo block laid over the words fails Text contrast, and Auto-fix moves it clear. Set up off camera. */
if (!only || only === "b" || only === "bfix") {
  const { ctx, page, to, press, btn, radio } = await open();
  await press(btn("Materials"), 6000); await press(btn("Add Silk"), 4000);
  await press(radio("Block"), 400); await press(btn("Add Chrome"), 5000);
  await page.keyboard.press("Shift+1"); await wait(1500);
  const field = (k) => page.locator("input").filter({ has: page.locator("xpath=.") }).and(page.locator(`xpath=//input[preceding-sibling::*[1][normalize-space()="${k}"]]`)).first();
  await record(page, "b-fix", async () => {
    for (const [k, v] of [["X", "120"], ["Y", "330"]]) { await to(field(k)); await field(k).click(); await field(k).fill(v); await page.keyboard.press("Enter"); await wait(900); }
    await wait(800);
    await press(radio("Checks"), 2200);
    await press(btn("Auto-fix"), 2800);
  });
  await ctx.close();
}
await browser.close();
