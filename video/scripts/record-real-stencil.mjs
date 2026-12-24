// Records the takes of the Stencil film (RealStencilFilm.tsx): a real Chrome on /stencil, a drawn pointer, the DevTools
// screencast resampled to 30 fps. Each take is 1920 x 1080 (a 1280 x 720 page at 1.5x); the site header, which carries the
// contract-address chip, is hidden and its 64 px strip cropped off, so no address bar or host shows. The brand kit is
// made up (Doba: a D whose counter is a perfect circle). The files the page saves (cut SVG, A4 print PDF, wall PNG) are
// kept, and each page of the PDF is shot through Chrome's own viewer. Clips go to <out dir> (public/rec/real/, not
// committed); the frame each step happens on goes to ../src/real-stencil-takes.json.
// Usage: node record-real-stencil.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "http://localhost:3311"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/real-stencil-takes.json", import.meta.url));
const saved = {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HEAD = 64, W = 1280, H = 720, DPR = 1.5;

const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><path fill="#E4572E" fill-rule="evenodd" d="M40 30H100A70 70 0 0 1 100 170H40Z M136 100A32 32 0 1 0 72 100A32 32 0 1 0 136 100Z"/></svg>`;
export const DOBA = { id: "kit_doba", name: "Doba", colors: ["#14181F", "#E4572E", "#F3EEE6", "#2F7F79"], useExtra: true, logo: { src: `data:image/svg+xml;base64,${Buffer.from(MARK).toString("base64")}`, aspect: 1, name: "doba.svg" }, display: "display", body: "text" };
const STORE = JSON.stringify({ kits: [DOBA], activeId: DOBA.id, doc: { text: "", formatId: "post-16x9", style: "glow" } });

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const dress = (store) => {
  if (store && location.protocol.startsWith("http") && !localStorage.getItem("lumeo.kits.v2")) localStorage.setItem("lumeo.kits.v2", store);
  try { Object.defineProperty(navigator, "canShare", { value: () => false }); } catch {}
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
  const hide = () => {
    const home = document.querySelector('a[aria-label="Lumeo home"]');
    for (let e = home; e && e !== document.body; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === "fixed" || p === "sticky") { e.style.setProperty("visibility", "hidden", "important"); break; }
    }
    for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden";
    // Next's dev badge is not part of the page
    for (const e of document.querySelectorAll("nextjs-portal")) e.style.setProperty("display", "none", "important");
  };
  if (!location.protocol.startsWith("http")) return;
  new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => { mount(); hide(); }); else { mount(); hide(); }
};

const ctx = await browser.newContext({ viewport: { width: W, height: H + HEAD }, deviceScaleFactor: DPR, acceptDownloads: true });
await ctx.addInitScript(dress, STORE);
const page = await ctx.newPage();
page.setDefaultTimeout(30_000);
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 200)); });
const uploads = [];
page.on("request", (r) => { const n = r.postDataBuffer()?.length ?? 0; if (n) uploads.push(`${r.method()} ${r.url().replace(base, "").slice(0, 80)} ${n} bytes`); });

const glide = async (loc, steps = 24, fx = 0.5, fy = 0.5) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy, { steps }); };
const press = async (loc, steps = 24) => { await glide(loc, steps); await wait(140); await page.mouse.down(); await wait(70); await page.mouse.up(); };
/** Smoothly scrolls the side panel so `loc` sits `offset` px below the visible top. */
const scrollPanel = async (loc, offset = 24, ms = 800) => {
  await loc.evaluate(async (e, [o, ms]) => {
    let p = e.parentElement; while (p && getComputedStyle(p).overflowY !== "auto") p = p.parentElement;
    if (!p) return;
    const from = p.scrollTop, to = from + e.getBoundingClientRect().top - p.getBoundingClientRect().top - o, n = Math.round(ms / 16);
    for (let i = 1; i <= n; i++) { p.scrollTop = from + ((to - from) * (1 - Math.cos((i / n) * Math.PI))) / 2; await new Promise((r) => setTimeout(r, 16)); }
  }, [offset, ms]);
};

/** Screencasts `run` into <name>.mp4, cropping the header strip off (on a page with no header, `head` 0). `mark` notes the frame something happens on. */
async function record(name, run, { p = page, c = ctx, head = HEAD, w = W, h = H, dpr = DPR } = {}) {
  const cdp = await c.newCDPSession(p), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, maxWidth: w * dpr, maxHeight: (h + head) * dpr });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(400);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast").catch(() => null); await cdp.detach().catch(() => null);
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${w * dpr}:${(h + head) * dpr}:flags=lanczos,crop=${w * dpr}:${h * dpr}:0:${head * dpr},format=yuv420p`, "-c:v", "libx264", "-crf", "12", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved[name] = { end: n, ...marks };
  console.log(name, (t1 - t0).toFixed(1), "s,", frames.length, "frames,", JSON.stringify(saved[name]));
}
const status = () => page.locator("[aria-live=polite]").first().innerText();
/**
 * Where the cut plan rings its bridges, in the take's 1920 x 1080 pixels: found on the plan's own canvas by voting for
 * centres whose circle of the ring's radius (the page draws max(9, W / 70)) is orange all round.
 */
const rings = () => page.evaluate(([head, dpr]) => {
  const c = document.querySelector("canvas[role=img]"), W = c.width, H = c.height, px = c.getContext("2d").getImageData(0, 0, W, H).data, R = Math.max(9, W / 70);
  const orange = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return false; const i = (y * W + x) * 4; return px[i] > 220 && px[i + 1] > 90 && px[i + 1] < 160 && px[i + 2] < 80; };
  const found = [];
  for (let y = R; y < H - R; y += 2) for (let x = R; x < W - R; x += 2) {
    let n = 0;
    for (let k = 0; k < 32; k++) { const a = (k / 32) * Math.PI * 2; if (orange(x + Math.cos(a) * R, y + Math.sin(a) * R) || orange(x + Math.cos(a) * (R - 1), y + Math.sin(a) * (R - 1))) n++; }
    if (n >= 26) found.push({ x, y, n });
  }
  found.sort((a, b) => b.n - a.n);
  const keep = [];
  for (const f of found) if (!keep.some((k) => Math.hypot(k.x - f.x, k.y - f.y) < R * 0.55)) keep.push(f);
  const b = c.getBoundingClientRect(), k = b.width / W;
  return keep.map((f) => ({ x: Math.round((b.left + f.x * k) * dpr), y: Math.round((b.top - head + f.y * k) * dpr) })).sort((a, b) => a.y - b.y || a.x - b.x);
}, [HEAD, DPR]);

try {
  await page.goto(`${base}/stencil`, { waitUntil: "networkidle", timeout: 180_000 }).catch(() => null);
  await page.getByText("Nothing falls out", { exact: false }).or(page.getByText("added to hold")).waitFor({ timeout: 120_000 });
  await wait(1500);
  await page.mouse.move(900, 420, { steps: 2 });
  const word = page.getByLabel("Word under it (optional)"), plan = page.getByRole("radio", { name: "Cut plan" }), wallView = page.getByRole("radio", { name: "On the wall" });
  // 1. The word goes in under the logo; the cut plan shows the bridges it needed.
  await record("make", async (mark) => {
    await wait(600);
    mark("word"); await press(word, 26); await wait(200);
    await page.keyboard.type("DOBA", { delay: 160 });
    await page.getByText("added to hold").waitFor(); await wait(900);
    mark("status"); await scrollPanel(page.locator("[aria-live=polite]").first(), 160, 900); await wait(700);
    mark("plan"); await press(plan, 26);
    await wait(2200);
  });
  saved.make.status = await status();
  saved.make.rings = await rings();
  // 2. The bridges' width, then the size: 60 cm needs A4 pages.
  await record("bridges", async (mark) => {
    await wait(300);
    await scrollPanel(page.getByText("Width", { exact: true }), 16, 700); await wait(400);
    mark("thin"); await press(page.getByRole("radio", { name: /^Thin/ }), 24); await wait(1300);
    mark("sturdy"); await press(page.getByRole("radio", { name: /^Sturdy/ }), 24); await wait(1500);
    mark("size"); await press(page.getByRole("radio", { name: "60 cm" }), 24); await page.getByText(/Sheet 6\d/).waitFor(); await wait(1600);
  });
  saved.bridges.status = await status();
  saved.bridges.rings = await rings();
  // 3. On the wall, then the three files.
  const files = {};
  await record("files", async (mark) => {
    await wait(300);
    mark("wall"); await press(wallView, 26); await wait(1600);
    mark("brick"); await press(page.getByRole("radio", { name: "Brick" }), 24); await wait(1300);
    for (const [key, name] of [["svg", /^Cut file/], ["pdf", /^Print \(PDF\)/], ["png", /^Wall picture/]]) {
      const dl = page.waitForEvent("download", { timeout: 60_000 });
      mark(key); await press(page.getByRole("button", { name }), 22);
      const d = await dl, to = path.join(out, `stencil-${d.suggestedFilename()}`);
      await d.saveAs(to); files[key] = { name: d.suggestedFilename(), bytes: fs.statSync(to).size };
      await wait(700);
    }
  });
  saved.files.saved = files;
  saved.uploads = uploads;
  const pdf = path.join(out, `stencil-${files.pdf.name}`), body = fs.readFileSync(pdf, "latin1");
  saved.files.pages = (body.match(/\/Type \/Page /g) ?? []).length;
  // 4. Every page of the print on its own, through Chrome's own PDF viewer with its toolbar off, cropped to the white
  // page (found on each shot from the first and last white along one row and one column), for the film's A4 grid.
  // A fresh tab per page: the viewer does not follow a change of #page in an open tab. The window is one page tall, so
  // the last page, which the viewer cannot scroll to the top, still sits where the others do.
  const pctx = await browser.newContext({ viewport: { width: 1400, height: 1140 }, deviceScaleFactor: 1 });
  for (let i = 1; i <= saved.files.pages; i++) {
    const pg = await pctx.newPage();
    await pg.goto(`file:///${path.resolve(pdf).replace(/\\/g, "/")}#toolbar=0&navpanes=0&page=${i}`);
    await wait(1600);
    const raw = path.join(out, "stencil-page-raw.png");
    await pg.screenshot({ path: raw });
    // ffmpeg here has no raw output, so the shot is read back on a blank page's canvas
    const scan = await browser.newPage();
    const [x0, x1, y0, y1] = await scan.evaluate(async (src) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      // the viewer's ground is dark grey: across, the first and last white are the page's edges (its crop marks lie
      // between); down, just inside its left edge where nothing is printed, the page is one white run until the gap
      const across = (px) => [px.findIndex((v) => v > 235), px.findLastIndex((v) => v > 235)];
      const down = (px) => { const a = px.findIndex((v) => v > 235); let b = a; while (b + 1 < px.length && px[b + 1] > 200) b++; return [a, b]; };
      const row = [...g.getImageData(0, Math.round(img.height * 0.02), img.width, 1).data].filter((_, i) => i % 4 === 0), [a, b] = across(row);
      const col = [...g.getImageData(a + 3, 0, 1, img.height).data].filter((_, i) => i % 4 === 0);
      return [a, b, ...down(col)];
    }, `data:image/png;base64,${fs.readFileSync(raw).toString("base64")}`);
    await scan.close();
    const box = `crop=${x1 - x0 + 1}:${y1 - y0 + 1}:${x0}:${y0}`;
    saved.files.pageBox ??= box;
    execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-i", raw, "-vf", `${box},scale=684:-2:flags=lanczos`, path.join(out, `stencil-page-${i}.png`)]);
    fs.rmSync(raw);
    await pg.close();
  }
} finally {
  fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n");
  await browser.close();
}
