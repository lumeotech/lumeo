// Records the takes of the Invisible mark film (RealMarkFilm.tsx) and the Look-alike domains film (RealTwinsFilm.tsx):
// a real Chrome on /mark and /twins, a drawn pointer, the DevTools screencast resampled to 30 fps. Each take is
// 1920 x 1080 (a 1280 x 720 page at 1.5x); the site header, which carries the contract-address chip, is hidden and its
// 64 px strip cropped off, so no address bar or host shows. The mark film's brand, Sollin, is made up (an S that is one
// ring cut in half and slid apart), and so is its poster, drawn here. The copy read back is the page's own saved PNG,
// shrunk to 75% and saved as JPEG at 75. The twins film's name, tilmorwick.com, is made up too, and was picked because
// nobody holds any of its look-alikes, so no one else's domain shows. Clips and pictures go to <out dir>
// (public/rec/real/, not committed); frames, counts and the CSV's rows go to ../src/real-mark-twins-takes.json.
// Usage: node record-real-mark-twins.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const [pw, exe, ffmpeg, out, base = "http://localhost:3343"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/real-mark-twins-takes.json", import.meta.url));
const saved = {}, HEAD = 64, W = 1280, H = 720, DPR = 1.5;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Sollin's S: a ring cut in half, the halves slid apart along the cut. Grooves run round it like a record's.
const HALF = (r, w, c, up) => `<path d="M${-r} 0A${r} ${r} 0 0 ${up ? 1 : 0} ${r} 0" transform="translate(${up ? -50 : 50} 0)" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const s = (grooves) => `<g transform="rotate(90) scale(1 -1)">${HALF(100, 62, "#0E5A48", true)}${HALF(100, 62, "#F0532D", false)}${grooves ? Array.from({ length: 9 }, (_, i) => HALF(74 + i * 6.5, 1.1, "rgba(255,255,255,.34)", true) + HALF(74 + i * 6.5, 1.1, "rgba(255,235,220,.5)", false)).join("") : ""}</g>`;
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-190 -190 380 380">${s(false)}</svg>`;
const POSTER = `<html><head><link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Instrument+Sans:wght@500&display=block" rel="stylesheet"></head><body style="margin:0;width:1600px;height:900px;position:relative;overflow:hidden;background:linear-gradient(118deg,#F7EFE2 0 58%,#EBDDC8 58% 100%);font-family:'Bricolage Grotesque';color:#132A24">
<svg style="position:absolute;right:-60px;top:-130px" width="1160" height="1160" viewBox="-190 -190 380 380"><g transform="translate(5 7)" opacity=".2"><g transform="rotate(90) scale(1 -1)">${HALF(100, 62, "#132A24", true)}${HALF(100, 62, "#132A24", false)}</g></g>${s(true)}</svg>
<svg style="position:absolute;left:84px;top:76px" width="84" height="84" viewBox="-190 -190 380 380">${s(false)}</svg><div style="position:absolute;left:182px;top:90px;font-weight:800;font-size:46px;letter-spacing:-.03em">Sollin</div>
<div style="position:absolute;left:84px;bottom:172px;font-weight:800;font-size:148px;line-height:.92;letter-spacing:-.05em">Side B<br>is out.</div><div style="position:absolute;left:90px;bottom:92px;font:500 34px 'Instrument Sans'">Twelve new records, pressed by hand.</div></body></html>`;

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--mute-audio"] });
const dress = () => {
  try { Object.defineProperty(navigator, "canShare", { value: () => false }); } catch {}
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)", filter: "drop-shadow(0 2px 4px rgba(0,0,0,.5))" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
  };
  // No contract address: the site header (it carries the CA chip) is made invisible, and its strip is cropped off.
  const hide = () => {
    for (let e = document.querySelector('a[aria-label="Lumeo home"]'); e && e !== document.body; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === "fixed" || p === "sticky") { e.style.setProperty("visibility", "hidden", "important"); break; } }
    for (const e of document.querySelectorAll("nextjs-portal")) e.style.setProperty("display", "none", "important");
  };
  if (!location.protocol.startsWith("http")) return;
  new MutationObserver(hide).observe(document, { childList: true, subtree: true });
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => { mount(); hide(); }); else { mount(); hide(); }
};
const ctx = await browser.newContext({ viewport: { width: W, height: H + HEAD }, deviceScaleFactor: DPR, acceptDownloads: true });
await ctx.addInitScript(dress);
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
const press = async (loc, steps = 20) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); await wait(120); await page.mouse.down(); await wait(60); await page.mouse.up(); };

/** Screencasts `run` into <name>.mp4 with the header strip cropped off. `mark` notes the frame something happens on. */
async function record(name, run) {
  const cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, maxWidth: W * DPR, maxHeight: (H + HEAD) * DPR });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(400);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast").catch(() => null); await cdp.detach().catch(() => null);
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${W * DPR}:${(H + HEAD) * DPR}:flags=lanczos,crop=${W * DPR}:${H * DPR}:0:${HEAD * DPR},format=yuv420p`, "-c:v", "libx264", "-crf", "12", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved[name] = { end: n, ...marks };
  console.log(name, JSON.stringify(saved[name]));
}
/** The picture on the page's stage, at its own pixels. */
const stage = async (to) => fs.writeFileSync(path.join(out, to), Buffer.from((await page.evaluate(() => document.querySelector("canvas[role=img]").toDataURL("image/png"))).split(",")[1], "base64"));

try {
  const poster = path.join(out, "sollin-side-b.png"), art = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  await art.setContent(POSTER, { waitUntil: "networkidle" }); await art.evaluate(() => document.fonts.ready); await art.screenshot({ path: poster }); await art.close();
  fs.writeFileSync(path.join(out, "sollin.svg"), LOGO);

  // 1. /mark: the poster is in; the handle goes in, and the page tests its copies.
  await page.goto(`${base}/mark`, { waitUntil: "load", timeout: 180_000 });
  await wait(2500);
  const file = page.locator("input[type=file]"), text = page.getByLabel("Text to hide"), result = page.locator("[aria-live=polite]").first();
  await file.setInputFiles(poster); await page.getByText("sollin-side-b, ").waitFor();
  // a first run off camera, so the worker is already up
  await text.fill("warm"); await page.keyboard.press("Enter"); await page.getByText("is in the picture").waitFor({ timeout: 60_000 }); await text.fill("");
  await page.mouse.move(820, 300, { steps: 2 });
  await record("mark-write", async (mark) => {
    await wait(300);
    mark("text"); await press(text); await page.keyboard.type("sollin.studio", { delay: 70 }); await wait(250);
    mark("go"); await press(page.getByRole("button", { name: "Mark the picture" }), 12);
    await page.getByText("is in the picture").waitFor({ timeout: 60_000 }); mark("done");
    await result.evaluate(async (e) => { let p = e.parentElement; while (getComputedStyle(p).overflowY !== "auto") p = p.parentElement; const from = p.scrollTop, to = from + e.getBoundingClientRect().top - p.getBoundingClientRect().top - 60; for (let i = 1; i <= 40; i++) { p.scrollTop = from + ((to - from) * (1 - Math.cos((i / 40) * Math.PI))) / 2; await new Promise((r) => setTimeout(r, 16)); } });
    mark("tests"); await wait(2600);
  });
  saved["mark-write"].result = await result.innerText();
  await stage("sollin-marked.png");
  await page.getByRole("radio", { name: "Change x40" }).click(); await wait(300); await stage("sollin-change.png");
  await page.getByRole("radio", { name: "Marked" }).click();
  const dl = page.waitForEvent("download"); await page.getByRole("button", { name: "Save PNG" }).click(); const png = path.join(out, "sollin-side-b-marked.png"); await (await dl).saveAs(png);

  // 2. A copy, as a site might make it: 75% size, JPEG at 75. Read back.
  const copy = path.join(out, "sollin-copy.jpg");
  await sharp(png).resize({ width: 1200 }).jpeg({ quality: 75 }).toFile(copy);
  saved.copy = { bytes: fs.statSync(copy).size, original: fs.statSync(png).size };
  await page.getByRole("radio", { name: "Read a copy" }).evaluate((e) => { let p = e.parentElement; while (getComputedStyle(p).overflowY !== "auto") p = p.parentElement; p.scrollTop = 0; });
  await page.mouse.move(700, 420, { steps: 2 });
  await record("mark-read", async (mark) => {
    await wait(200);
    mark("tab"); await press(page.getByRole("radio", { name: "Read a copy" }), 16); await wait(500);
    mark("drop"); await file.setInputFiles(copy);
    await page.getByText("This picture carries the mark").waitFor({ timeout: 60_000 }); mark("found"); await wait(2600);
  });
  saved["mark-read"].result = await page.locator("[aria-live=polite]").first().innerText();

  // 3. /twins: the domain goes in, the button is pressed, the rows turn over.
  await page.goto(`${base}/twins`, { waitUntil: "load" }); await wait(1800);
  await page.mouse.move(820, 300, { steps: 2 });
  await record("twins-look", async (mark) => {
    await wait(300);
    mark("text"); await press(page.getByLabel("Your domain", { exact: true })); await page.keyboard.type("tilmorwick.com", { delay: 65 }); await wait(700);
    mark("go"); await press(page.getByRole("button", { name: /^Look up/ }), 14);
    await page.getByRole("button", { name: "Stop" }).waitFor({ state: "hidden", timeout: 120_000 }); mark("done"); await wait(2200);
  });
  saved["twins-look"].result = await page.locator("p[aria-live=polite]").innerText();
  const csv = page.waitForEvent("download"); await page.getByRole("button", { name: "Save CSV" }).click(); const f = path.join(out, "twins.csv"); await (await csv).saveAs(f);
  saved.rows = fs.readFileSync(f, "utf8").trim().split("\r\n").slice(1).map((l) => l.split(",").slice(0, 4));
} finally {
  fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n");
  await browser.close();
}
