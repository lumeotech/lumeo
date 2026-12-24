// Records the take of the "logo in sound" film (RealScopeFilm.tsx): /scope with a made-up kit (Mezzo: an m whose middle leg
// stops halfway, as mezzo means half). Play, then Rotate, then the kit's own color; then the page saves its WAV and its
// video. The WAV's first samples go into ../src/real-scope-takes.json, so the film's own beam draws from the same sound, and
// real-scope-music.mjs plays the WAV itself. The site header is hidden and cropped off. Clips and files go to <out dir>
// (public/rec/real/, not committed).
// Usage: node record-real-scope.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "http://localhost:3341"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), W = 1280, H = 720, DPR = 1.5, saved = {};
const HEAD = 64, MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><path fill="none" stroke="#FF9F1C" stroke-width="34" d="M35 182V83a32.5 32.5 0 0 1 65 0v48M100 83a32.5 32.5 0 0 1 65 0v99"/></svg>`;
const KIT = { id: "kit_mezzo", name: "Mezzo", colors: ["#0B1014","#FF9F1C","#F4F1EA","#2EC4B6"], useExtra: true, logo: { src: `data:image/svg+xml;base64,${Buffer.from(MARK).toString("base64")}`, aspect: 1, name: "mezzo.svg" }, display: "display", body: "text" };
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
  await page.goto(`${base}/scope`, { waitUntil: "networkidle", timeout: 180_000 }).catch(() => null);
  const play = page.getByRole("button", { name: "Play the logo" }), save = async (button, file, timeout) => { const dl = page.waitForEvent("download", { timeout }); await button.click(); const f = await dl; await f.saveAs(path.join(out, file)); return { name: f.suggestedFilename(), bytes: fs.statSync(path.join(out, file)).size }; };
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("WAV") && !b.disabled), null, { timeout: 60_000 });
  await wait(1500); await page.mouse.move(1000, 620);
  await record("scope", async (mark) => {
    await wait(500);
    mark("play"); await press(play, 18); await wait(2600);
    mark("scroll"); for (let k = 0; k < 14; k++) { await page.mouse.wheel(0, 32); await wait(24); } await wait(250);
    mark("rotate"); await press(page.getByRole("radio", { name: "Rotate" }), 24); await wait(3200);
    mark("color"); await press(page.getByRole("radio", { name: "Kit color" }), 20); await wait(2600);
  });
  await page.getByRole("button", { name: "Stop" }).click(); await wait(800);
  saved.mp4 = await save(page.getByRole("button", { name: "Video" }), "scope-saved.mp4", 240_000);
  await page.getByRole("radio", { name: "Still" }).click(); await page.getByRole("radio", { name: "Green" }).click(); await wait(800);
  saved.wav = await save(page.getByRole("button", { name: "WAV", exact: true }), "scope-saved.wav", 60_000);
  // Two trips of the beam from the saved file: left, right, left, right…, 16-bit, 48 kHz.
  const wav = fs.readFileSync(path.join(out, "scope-saved.wav")), hz = +/(\d+)hz/.exec(saved.wav.name)[1], n = Math.round(wav.readUInt32LE(24) / hz);
  saved.hz = hz; saved.trip = Array.from({ length: n * 2 }, (_, i) => +(wav.readInt16LE(44 + i * 2) / 32768).toFixed(3));
  console.log(saved.mp4, saved.wav, hz, n);
} catch (e) { await page.screenshot({ path: path.join(out, "scope-fail.png") }); throw e;
} finally {
  fs.writeFileSync(fileURLToPath(new URL("../src/real-scope-takes.json", import.meta.url)), JSON.stringify(saved, null, 1) + "\n");
  await browser.close();
}
