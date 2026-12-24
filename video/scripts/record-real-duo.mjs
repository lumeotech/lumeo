// Records the take of the "two in one picture" film (RealDuoFilm.tsx): /duo with a made-up cafe kit (Halfday: an S of two
// half discs, one slid past the other), a message typed for the dark side, the switch flipped, and the PNG saved. The film
// lays that saved PNG over white and black itself. The site header is hidden and its 64 px strip cropped off. Clips go to
// <out dir> (public/rec/real/, not committed); the frame each step happens on goes to ../src/real-duo-takes.json.
// Usage: node record-real-duo.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "http://localhost:3344"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), W = 1280, H = 720, DPR = 1.5, saved = {};
const HEAD = 64, MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><path fill="#C2412D" d="M44 94A62 62 0 0 1 168 94Z M32 106H156A62 62 0 0 1 32 106Z"/></svg>`;
const KIT = { id: "kit_halfday", name: "Halfday", colors: ["#F7F1E6", "#C2412D", "#1B1512", "#E9B44C"], useExtra: true, logo: { src: `data:image/svg+xml;base64,${Buffer.from(MARK).toString("base64")}`, aspect: 1, name: "halfday.svg" }, display: "display", body: "text" };
const STORE = JSON.stringify({ kits: [KIT], activeId: KIT.id, doc: { text: "", formatId: "post-16x9", style: "glow" } });

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H + HEAD }, deviceScaleFactor: DPR, acceptDownloads: true });
await ctx.addInitScript((store) => {
  if (!location.protocol.startsWith("http")) return;
  if (!localStorage.getItem("lumeo.kits.v2")) localStorage.setItem("lumeo.kits.v2", store);
  const mount = () => {
    const st = document.createElement("style"); st.textContent = "nextjs-portal{display:none!important}header:has(a[aria-label='Lumeo home']){visibility:hidden!important}"; document.documentElement.appendChild(st);
    const c = document.createElement("div");
    c.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
}, STORE);
const page = await ctx.newPage();
page.setDefaultTimeout(8_000);
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));

const glide = async (loc, steps = 24) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); };
const press = async (loc, steps = 24) => { await glide(loc, steps); await wait(120); await page.mouse.down(); await wait(60); await page.mouse.up(); };
async function record(name, run) {
  const cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, maxWidth: W * DPR, maxHeight: (H + HEAD) * DPR });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(300);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast").catch(() => null); await cdp.detach().catch(() => null);
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=1920:${(H + HEAD) * DPR}:flags=lanczos,crop=1920:1080:0:${HEAD * DPR},format=yuv420p`, "-c:v", "libx264", "-crf", "12", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved[name] = { end: n, ...marks };
  console.log(name, frames.length, "frames,", JSON.stringify(saved[name]));
}

try {
  const ready = () => page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Save the PNG") && !b.disabled), null, { timeout: 60_000 });
  await page.goto(`${base}/duo`, { waitUntil: "networkidle", timeout: 180_000 }).catch(() => null);
  await ready(); await wait(1200);
  const words = page.locator("#duo-words"), flip = page.getByRole("switch", { name: "Dark page" });
  await words.fill("Open"); await wait(400); await ready(); if (await flip.getAttribute("aria-checked") === "true") await flip.click(); await words.blur(); await wait(1500);
  await page.mouse.move(640, 420);
  await record("duo", async (mark) => {
    await wait(700);
    mark("flip"); await press(flip, 20); await wait(1700);
    mark("word"); await press(words, 24); await page.keyboard.press("End"); await page.keyboard.type(" till late", { delay: 90 }); await wait(300); await ready(); mark("made"); await wait(1500);
    mark("back"); await press(flip, 26); await wait(1700);
    mark("again"); await page.mouse.down(); await page.mouse.up(); await wait(1600);
  });
  const dl = page.waitForEvent("download"); await page.getByRole("button", { name: "Save the PNG" }).click(); const f = await dl, to = path.join(out, "duo-saved.png"); await f.saveAs(to);
  saved.png = { name: f.suggestedFilename(), bytes: fs.statSync(to).size };
  saved.says = (await page.locator("dl").innerText()).replace(/\n+/g, " / ");
  console.log(saved);
} catch (e) { await page.screenshot({ path: path.join(out, "duo-fail.png") }); throw e;
} finally {
  fs.writeFileSync(fileURLToPath(new URL("../src/real-duo-takes.json", import.meta.url)), JSON.stringify(saved, null, 1) + "\n");
  await browser.close();
}
