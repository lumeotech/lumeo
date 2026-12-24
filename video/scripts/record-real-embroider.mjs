// Records the takes of the Embroider film (RealEmbroiderFilm.tsx): a real Chrome on /embroider, a drawn pointer, the
// DevTools screencast resampled to 30 fps. Each take is 1920 x 1080 (a 1280 x 720 page at 1.5x); the site header (it
// carries the contract-address chip) is hidden and its 64 px strip cropped off, and so is the dev build's badge. The
// brand kit is made up (Fenwick: an F whose two arms are gold and whose lower arm ends in a rust knot). The saved .DST is
// read back here with a decoder of its own, and what it says goes to ../src/real-embroider-takes.json with the frame
// each step happens on. Clips and stills go to <out dir> (public/rec/real/, not committed).
// Usage: node record-real-embroider.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/real-embroider-takes.json", import.meta.url));
const saved = {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HEAD = 64, W = 1280, H = 720, DPR = 1.5;

const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect x="46" y="28" width="36" height="144" rx="5" fill="#F3EDE2"/><rect x="82" y="28" width="78" height="32" rx="3" fill="#E8A33D"/><rect x="82" y="90" width="50" height="30" rx="3" fill="#E8A33D"/><rect x="138" y="90" width="30" height="30" rx="15" fill="#C2412D"/></svg>`;
export const FENWICK = { id: "kit_fenwick", name: "Fenwick", colors: ["#1E2A3A", "#E8A33D", "#F3EDE2", "#C2412D"], useExtra: true, logo: { src: `data:image/svg+xml;base64,${Buffer.from(MARK).toString("base64")}`, aspect: 1, name: "fenwick.svg" }, display: "display", body: "text" };
const STORE = JSON.stringify({ kits: [FENWICK], activeId: FENWICK.id, doc: { text: "", formatId: "post-16x9", style: "glow" } });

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
      Object.assign(r.style, { position: "fixed", left: `${e.clientX - 18}px`, top: `${e.clientY - 18}px`, width: "36px", height: "36px", borderRadius: "50%", border: "2px solid rgba(255,138,92,.9)", zIndex: "2147483646", pointerEvents: "none", transition: "transform .45s ease-out, opacity .45s ease-out" });
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; });
      setTimeout(() => r.remove(), 500);
    }, true);
  };
  // No contract address: the site header (it carries the CA chip) is made invisible, and its strip is cropped off.
  // The dev build's badge (nextjs-portal) goes too.
  const hide = () => {
    const home = document.querySelector('a[aria-label="Lumeo home"]');
    for (let e = home; e && e !== document.body; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === "fixed" || p === "sticky") { e.style.setProperty("visibility", "hidden", "important"); break; }
    }
    for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden";
    for (const e of document.querySelectorAll("nextjs-portal")) e.style.setProperty("display", "none", "important");
  };
  new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => { mount(); hide(); }); else { mount(); hide(); }
};

const ctx = await browser.newContext({ viewport: { width: W, height: H + HEAD }, deviceScaleFactor: DPR, acceptDownloads: true });
await ctx.addInitScript(dress, STORE);
const page = await ctx.newPage();
page.setDefaultTimeout(30_000);
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message, (e.stack ?? "").slice(0, 300)));
page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 200)); });
const uploads = [];
// (the dev server's own error overlay posts stack frames to itself; that is not the page sending anything)
page.on("request", (r) => { const n = r.postDataBuffer()?.length ?? 0; if (n && !r.url().includes("/__nextjs")) uploads.push(`${r.method()} ${r.url().slice(0, 100)} ${n} bytes`); });

const glide = async (loc, steps = 24, fx = 0.5, fy = 0.5) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy, { steps }); };
const press = async (loc, steps = 24) => { await glide(loc, steps); await wait(140); await page.mouse.down(); await wait(70); await page.mouse.up(); };
const scrollTo = async (loc, offset = 24, ms = 700) => {
  const to = await loc.evaluate((e, o) => e.getBoundingClientRect().top + scrollY - o, HEAD + offset);
  await page.evaluate(async ([to, ms]) => { const from = scrollY, n = Math.max(1, Math.round(ms / 16)); for (let i = 1; i <= n; i++) { scrollTo(0, from + ((to - from) * (1 - Math.cos((i / n) * Math.PI))) / 2); await new Promise((r) => setTimeout(r, 16)); } }, [to, ms]);
};
/** Waits until the preview has stitched the current size, and reads what the page says about it. */
const stitched = async (size) => {
  await page.waitForFunction((name) => document.body.innerText.includes(`${name} ·`) && !document.body.innerText.includes("Stitching"), size, { timeout: 60_000 });
  await wait(300);
  return page.evaluate(() => Object.fromEntries([...document.querySelectorAll("main dl > div")].map((d) => [d.querySelector("dt").innerText, d.querySelector("dd").innerText.replace(/\n/g, " ")])));
};

async function record(name, run, extra = {}) {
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
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${W * DPR}:${(H + HEAD) * DPR}:flags=lanczos,crop=${W * DPR}:${H * DPR}:0:${HEAD * DPR},format=yuv420p`, "-c:v", "libx264", "-crf", "12", "-g", "15", path.join(out, `emb-${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved[name] = { end: n, ...marks, ...extra };
  console.log(name, (t1 - t0).toFixed(1), "s,", frames.length, "frames,", JSON.stringify(saved[name]));
}

/** A Tajima DST read back from its bytes: the header fields, and every record walked to its needle points. */
function readDst(file) {
  const head = file.subarray(0, 512).toString("latin1"), field = (k) => { const m = new RegExp(`${k.replace("+", "\\+")}:\\s*([+-]?)\\s*(\\d+)`).exec(head); return (m[1] === "-" ? -1 : 1) * Number(m[2]); };
  let x = 0, y = 0, x0 = 0, x1 = 0, y0 = 0, y1 = 0, stitches = 0, jumps = 0, colors = 0, records = 0, most = 0;
  for (let i = 512; i + 2 < file.length; i += 3) {
    const [b0, b1, b2] = file.subarray(i, i + 3);
    if (b2 === 0xf3) break;
    const v = (b, m) => (b & m ? 1 : 0);
    const dx = v(b0, 1) - v(b0, 2) + 9 * (v(b0, 4) - v(b0, 8)) + 3 * (v(b1, 1) - v(b1, 2)) + 27 * (v(b1, 4) - v(b1, 8)) + 81 * (v(b2, 4) - v(b2, 8));
    const dy = v(b0, 0x80) - v(b0, 0x40) + 9 * (v(b0, 0x20) - v(b0, 0x10)) + 3 * (v(b1, 0x80) - v(b1, 0x40)) + 27 * (v(b1, 0x20) - v(b1, 0x10)) + 81 * (v(b2, 0x20) - v(b2, 0x10));
    records++; most = Math.max(most, Math.abs(dx), Math.abs(dy));
    if ((b2 & 0xc0) === 0xc0) colors++; else if (b2 & 0x80) jumps++; else stitches++;
    x += dx; y += dy; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const label = /LA:(.{16})/.exec(head)[1].trim();
  return { label, ST: field("ST"), CO: field("CO"), "+X": field("+X"), "-X": field("-X"), "+Y": field("+Y"), "-Y": field("-Y"), records, stitches, jumps, colors, most, box: [x1, -x0, y1, -y0], w: (x1 - x0) / 10, h: (y1 - y0) / 10, bytes: file.length, lines: head.slice(0, head.indexOf("\x1a")).split("\r").filter(Boolean) };
}

try {
  await page.goto(`${base}/embroider`, { waitUntil: "networkidle", timeout: 180_000 }).catch(() => null);
  saved.stats = { cap: await stitched("Cap front") };
  // Room under the side panel, so the sticky preview never rides up at the foot of the page.
  await page.addStyleTag({ content: "main > div:last-child { padding-bottom: 420px !important; }" });
  await wait(2500);
  await page.mouse.move(700, 420, { steps: 2 });
  const canvas = page.locator('main canvas[role="img"]');
  // 1. The kit's logo, stitched on cap twill: look along it, then the count and the run time.
  await record("cap", async (mark) => {
    await wait(600);
    mark("look"); await glide(canvas, 40, 0.38, 0.42); await wait(500); await glide(canvas, 50, 0.62, 0.56); await wait(600);
    mark("count"); await glide(page.getByText(/^[\d,]+ stitches$/).first(), 30); await wait(1000);
    mark("stats"); await scrollTo(page.getByText("Stitches", { exact: true }), 140, 900); await wait(300);
    await glide(page.getByText("Run time", { exact: true }), 26, 0.4, 1.4); await wait(1500);
  });
  // 2. The same logo for a hoodie's chest, then a 75 mm patch on felt with its satin border.
  await scrollTo(page.getByText("Size", { exact: true }).first(), 16, 10); await wait(600);
  await record("sizes", async (mark) => {
    await wait(500);
    mark("Chest"); await press(page.getByRole("radio", { name: "Chest" }), 22); saved.stats.chest = await stitched("Chest"); await wait(1900);
    mark("Patch"); await press(page.getByRole("radio", { name: "Patch" }), 22); saved.stats.patch = await stitched("Patch"); await wait(2100);
  });
  // stills of each size, for the end card
  for (const [size, file] of [["Cap front", "cap"], ["Chest", "chest"], ["Patch", "patch"]]) {
    await page.getByRole("radio", { name: size }).click(); await stitched(size); await wait(500);
    await canvas.screenshot({ path: path.join(out, `emb-still-${file}.png`) });
  }
  // 3. The machine file: the cap's .DST, then the PNG preview.
  await page.getByRole("radio", { name: "Cap front" }).click(); await stitched("Cap front");
  await scrollTo(page.getByRole("button", { name: /\.DST file/ }), 330, 10); await wait(700);
  await record("file", async (mark) => {
    await wait(500);
    mark("dst");
    const [d1] = await Promise.all([page.waitForEvent("download"), press(page.getByRole("button", { name: /\.DST file/ }), 24)]);
    const dstPath = path.join(out, d1.suggestedFilename()); await d1.saveAs(dstPath); await wait(1100);
    mark("png");
    const [d2] = await Promise.all([page.waitForEvent("download"), press(page.getByRole("button", { name: "PNG", exact: true }), 20)]);
    const pngPath = path.join(out, d2.suggestedFilename()); await d2.saveAs(pngPath); await wait(1500);
    saved.dst = { name: d1.suggestedFilename(), ...readDst(fs.readFileSync(dstPath)) };
    saved.png = { name: d2.suggestedFilename(), bytes: fs.statSync(pngPath).size };
  });
} catch (e) { console.error(e); process.exitCode = 1; }
saved.uploads = uploads;
fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n");
console.log(JSON.stringify(saved.dst ?? {}, null, 1).slice(0, 1500));
console.log("requests with a body:", uploads);
await browser.close();
