// Records the takes of the /pyramid film (RealPyramidFilm.tsx): a real Chrome, a drawn pointer, the DevTools screencast
// resampled to 30 fps. /pyramid was not deployed when this was made, so it runs against a local dev server; no address
// bar is ever on screen, and the site header (it carries the contract-address chip) is hidden and cropped off.
// The brand kit is made up (Avra: an A whose crossbar floats free of its legs). Two contexts: a phone (390 x 844 at 2x)
// playing the loop full screen, and a desktop (1280 x 720 at 1.5x) using the maker: the cut template and the video
// loop are saved, and the saved files are kept next to the clips. Clips go to <out dir> (public/rec/real-pyramid/, not
// committed); the frame each step happens on goes to ../src/real-pyramid-takes.json.
// Usage: node record-real-pyramid.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "http://localhost:3322"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/real-pyramid-takes.json", import.meta.url));
const saved = { takes: {}, files: {}, uploads: [] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HEAD = 64;

const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#39D5FF" d="M50 6 92 94H72L50 40 28 94H8z"/><rect x="41" y="70" width="18" height="8" rx="1.5" fill="#39D5FF"/></svg>`;
export const AVRA = { id: "kit_avra", name: "Avra", colors: ["#0B0F1A", "#39D5FF", "#F3F6FB", "#9B6BFF"], useExtra: true, logo: { src: `data:image/svg+xml;base64,${Buffer.from(MARK).toString("base64")}`, aspect: 1, name: "avra.svg" }, display: "display", body: "text" };
const STORE = JSON.stringify({ kits: [AVRA], activeId: AVRA.id, doc: { text: "", formatId: "post-16x9", style: "glow" } });

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const dress = (store) => {
  if (store && !localStorage.getItem("lumeo.kits.v2")) localStorage.setItem("lumeo.kits.v2", store);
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
      Object.assign(r.style, { position: "fixed", left: `${e.clientX - 18}px`, top: `${e.clientY - 18}px`, width: "36px", height: "36px", borderRadius: "50%", border: "2px solid rgba(57,213,255,.9)", zIndex: "2147483646", pointerEvents: "none", transition: "transform .45s ease-out, opacity .45s ease-out" });
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; });
      setTimeout(() => r.remove(), 500);
    }, true);
  };
  // No contract address: the site header is made invisible, and its strip is cropped off; the dev-tools badge too.
  const hide = () => {
    const home = document.querySelector('a[aria-label="Lumeo home"]');
    for (let e = home; e && e !== document.body; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === "fixed" || p === "sticky") { e.style.setProperty("visibility", "hidden", "important"); break; }
    }
    for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x[0-9a-f]{6}/i.test(e.textContent ?? "")) e.style.visibility = "hidden";
    for (const e of document.querySelectorAll("nextjs-portal")) e.style.display = "none";
  };
  new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => { mount(); hide(); }); else { mount(); hide(); }
};

async function context(viewport, dpr) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, acceptDownloads: true, reducedMotion: "no-preference" });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  await ctx.addInitScript(dress, STORE);
  await ctx.addInitScript(() => { try { Object.defineProperty(navigator, "canShare", { value: () => false }); } catch {} });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 200)); });
  page.on("request", (r) => { const n = r.postDataBuffer()?.length ?? 0; if (n) saved.uploads.push(`${r.method()} ${r.url().replace(base, "").slice(0, 80)} ${n} bytes`); });
  return { ctx, page };
}

/** Screencasts `run` into <name>.mp4, `crop` px cut off the top. `mark` notes the frame something happens on. */
async function record(ctx, page, name, run, { crop = 0 } = {}) {
  const { width, height } = page.viewportSize(), dpr = await page.evaluate(() => devicePixelRatio);
  const cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, maxWidth: width * dpr, maxHeight: height * dpr });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(400);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast").catch(() => null); await cdp.detach().catch(() => null);
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  const W = width * dpr, H = (height - crop) * dpr;
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${width * dpr}:${height * dpr}:flags=lanczos,crop=${W}:${H}:0:${crop * dpr},format=yuv420p`, "-c:v", "libx264", "-crf", "12", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved.takes[name] = { end: n, w: W, h: H, ...marks };
  console.log(name, (t1 - t0).toFixed(1), "s,", frames.length, "frames,", JSON.stringify(saved.takes[name]));
}

const ready = (page) => page.waitForFunction(() => !!document.querySelector("canvas[role=img]") && !/Cutting the logo/.test(document.body.innerText), null, { timeout: 120_000 });

try {
  // 1. The phone: the loop, full screen, as it plays under the pyramid.
  {
    const { ctx, page } = await context({ width: 390, height: 844 }, 2);
    await page.goto(`${base}/pyramid?kit=${AVRA.id}`, { waitUntil: "networkidle", timeout: 180_000 }).catch(() => null);
    await ready(page); await wait(800);
    await page.getByRole("button", { name: "Full screen" }).click();
    await page.addStyleTag({ content: '[aria-label="Leave full screen"]{opacity:0!important}' });
    await page.mouse.move(-10, -10);
    await wait(600);
    await record(ctx, page, "phone", async () => { await wait(10_500); });
    await ctx.close();
  }

  // 2. The maker on a desktop: the live loop, the cut template, the video loop.
  {
    const { ctx, page } = await context({ width: 1280, height: 720 + HEAD }, 1.5);
    const files = [];
    page.on("download", async (d) => { const to = path.join(out, d.suggestedFilename()); files.push(d.saveAs(to).then(() => to)); });
    await page.goto(`${base}/pyramid`, { waitUntil: "networkidle", timeout: 180_000 }).catch(() => null);
    await ready(page); await wait(1200);
    await page.mouse.move(640, 420, { steps: 2 });
    const glide = async (loc, steps = 24) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); };
    const press = async (loc, steps = 24) => { await glide(loc, steps); await wait(140); await page.mouse.down(); await wait(70); await page.mouse.up(); };
    /** Smoothly scrolls the side column so `loc` sits `offset` px below its top. */
    const column = async (loc, offset, ms = 800) => loc.evaluate(async (e, [o, ms]) => {
      const col = e.closest(".lg\\:overflow-y-auto"), to = col.scrollTop + e.getBoundingClientRect().top - col.getBoundingClientRect().top - o, from = col.scrollTop, n = Math.round(ms / 16);
      for (let i = 1; i <= n; i++) { col.scrollTop = from + ((to - from) * (1 - Math.cos((i / n) * Math.PI))) / 2; await new Promise((r) => setTimeout(r, 16)); }
    }, [offset, ms]);

    await record(ctx, page, "maker", async (mark) => {
      await wait(1600);
      mark("scroll"); await column(page.getByText("The pyramid", { exact: true }), 24, 900); await wait(300);
      mark("tablet"); await press(page.getByRole("radio", { name: "Tablet" }), 22); await wait(700);
      mark("phone"); await press(page.getByRole("radio", { name: "Phone" }), 14); await wait(600);
      mark("template"); await press(page.getByRole("button", { name: /Cut template/ }), 22);
      await wait(1600);
    }, { crop: HEAD });

    await record(ctx, page, "video", async (mark) => {
      await wait(500);
      mark("scroll"); await column(page.getByText("Save the loop", { exact: true }), 24, 800); await wait(300);
      mark("wide"); await press(page.getByRole("radio", { name: "Wide" }), 22); await wait(500);
      mark("save"); await press(page.getByRole("button", { name: /Video loop/ }), 22);
      await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Video loop" && !b.disabled), null, { timeout: 120_000 });
      mark("saved"); await wait(1800);
    }, { crop: HEAD });
    saved.copy = await page.evaluate(() => [...document.querySelectorAll("main li, main p")].map((e) => e.innerText).filter((t) => /cm|second loop/.test(t)));
    for (const to of await Promise.all(files)) saved.files[path.basename(to)] = fs.statSync(to).size;
    await ctx.close();
  }

  // 3. The saved template as it prints (A4 at 5 px per mm), and a frame of the saved video.
  {
    const svg = Object.keys(saved.files).find((n) => n.endsWith(".svg")), mp4 = Object.keys(saved.files).find((n) => /\.(mp4|webm)$/.test(n));
    const ctx = await browser.newContext({ viewport: { width: 1050, height: 1485 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.setContent(`<html><body style="margin:0;background:#fff">${fs.readFileSync(path.join(out, svg), "utf8").replace(/width="210mm" height="297mm"/, 'width="1050" height="1485"')}</body></html>`);
    await page.screenshot({ path: path.join(out, "template.png") });
    await ctx.close();
    execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-ss", "2.2", "-i", path.join(out, mp4), "-frames:v", "1", path.join(out, "saved-frame.png")]);
    saved.video = execFileSync(path.join(path.dirname(ffmpeg), "ffprobe.exe"), ["-v", "error", "-show_entries", "stream=codec_name,width,height:format=duration", "-of", "compact", path.join(out, mp4)]).toString().trim();
  }
} catch (e) { console.error(e); process.exitCode = 1; }
fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n");
console.log(JSON.stringify(saved, null, 1));
await browser.close();
