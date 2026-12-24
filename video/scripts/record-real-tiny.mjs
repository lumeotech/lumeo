// Records the takes of the "logo in a tweet" film (RealTinyFilm.tsx): /tiny with a made-up kit (Kolme, three in Finnish: a K
// of three pieces). One browser packs the logo and copies the post; a second, fresh one that has never seen the kit gets
// the text pasted and shows the logo. The text, its numbers and the SVG the second browser saved go to
// ../src/real-tiny-takes.json. The site header is hidden and cropped off. Clips go to <out dir> (public/rec/real/, not committed).
// Usage: node record-real-tiny.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "http://localhost:3341"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), W = 1280, H = 720, DPR = 1.5, saved = {};
const HEAD = 64, MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><path fill="#14213D" d="M22 18H74V182H22Z"/><path fill="#E8432E" d="M84 18H178A82 82 0 0 0 96 96H84Z M84 104H96A82 82 0 0 0 178 182H84Z"/></svg>`;
const KIT = { id: "kit_kolme", name: "Kolme", colors: ["#F6EFE2","#E8432E","#14213D","#F2B134"], useExtra: true, logo: { src: `data:image/svg+xml;base64,${Buffer.from(MARK).toString("base64")}`, aspect: 1, name: "kolme.svg" }, display: "display", body: "text" };
const STORE = JSON.stringify({ kits: [KIT], activeId: KIT.id, doc: { text: "", formatId: "post-16x9", style: "glow" } });

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const context = async (store) => {
  const ctx = await browser.newContext({ viewport: { width: W, height: H + HEAD }, deviceScaleFactor: DPR, acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
await ctx.addInitScript((store) => {
  if (!location.protocol.startsWith("http")) return;
  if (store && !localStorage.getItem("lumeo.kits.v2")) localStorage.setItem("lumeo.kits.v2", store);
  const mount = () => {
    const st = document.createElement("style"); st.textContent = "nextjs-portal{display:none!important}header:has(a[aria-label='Lumeo home']){visibility:hidden!important}"; document.documentElement.appendChild(st);
    const c = document.createElement("div");
    c.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
}, store);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8_000);
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  return [ctx, page];
};
let [ctx, page] = await context(STORE);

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
  const ready = () => page.waitForFunction(() => /\d+ of 280/.test(document.querySelector("dl")?.textContent ?? ""), null, { timeout: 90_000 });
  await page.goto(`${base}/tiny`, { waitUntil: "networkidle", timeout: 180_000 }).catch(() => null);
  await ready(); await wait(1800); await page.mouse.move(700, 500);
  let post = "";
  await record("tiny-pack", async (mark) => {
    await wait(400);
    mark("word"); await press(page.locator("#tiny-words"), 18); await page.keyboard.type("Our logo, as text:", { delay: 55 }); await wait(500);
    mark("copy"); await press(page.getByRole("button", { name: "Copy the post" }), 22); await wait(1500);
    post = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, "");
  });
  saved.post = post; saved.code = post.split("\n")[1]; saved.says = (await page.locator("dl").innerText()).replace(/\n+/g, " ");
  await ctx.close();
  [ctx, page] = await context(null);
  await page.goto(`${base}/tiny`, { waitUntil: "networkidle", timeout: 180_000 }).catch(() => null);
  await ready(); await wait(1500);
  const box = page.locator("#tiny-paste"); await box.evaluate((e) => e.scrollIntoView({ block: "center" })); await wait(500); await page.mouse.move(700, 360);
  await page.evaluate((t) => navigator.clipboard.writeText(t), post);
  await record("tiny-paste", async (mark) => {
    await wait(500);
    mark("box"); await press(box, 22); await wait(450);
    mark("paste"); await page.keyboard.press("Control+V"); await wait(3200);
  });
  const dl = page.waitForEvent("download"); await page.getByRole("button", { name: "SVG", exact: true }).click(); const f = await dl; await f.saveAs(path.join(out, "tiny-saved.svg"));
  saved.svg = fs.readFileSync(path.join(out, "tiny-saved.svg"), "utf8");
  console.log(saved);
} catch (e) { await page.screenshot({ path: path.join(out, "tiny-fail.png") }); throw e;
} finally {
  fs.writeFileSync(fileURLToPath(new URL("../src/real-tiny-takes.json", import.meta.url)), JSON.stringify(saved, null, 1) + "\n");
  await browser.close();
}
