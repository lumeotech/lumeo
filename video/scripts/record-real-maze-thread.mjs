// Records the takes of the Maze film (RealMazeFilm.tsx) and the Thread film (RealThreadFilm.tsx): a real Chrome on /maze
// and /thread, a drawn pointer, the DevTools screencast resampled to 30 fps. Each take is 1920 x 1080 (a 1280 x 720 page
// at 1.5x); the site header, which carries the contract-address chip, is hidden and its 64 px strip cropped off, so no
// address bar or host shows. Both brand kits are made up: Sennet, an S that is one unbroken line, and Halden, a disc
// with a slot cut from the top and one from the bottom, which leaves an H. The files the pages save are kept, and pages of the PDFs are shot
// through Chrome's own viewer. Clips go to <out dir> (public/rec/real/, not committed); the frame each step happens on goes
// to ../src/real-maze-takes.json and ../src/real-thread-takes.json.
// Usage: node record-real-maze-thread.mjs <maze|thread> <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const [film, pw, exe, ffmpeg, out, base = "http://localhost:3345"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL(`../src/real-${film}-takes.json`, import.meta.url));
const saved = {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HEAD = 64, W = 1280, H = 720, DPR = 1.5;

const svg = (body) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${body}</svg>`).toString("base64")}`;
const KITS = {
  maze: { id: "kit_sennet", name: "Sennet", colors: ["#0B4A39", "#FFF0D2", "#F2B84B", "#FF5B3D"], logo: { src: svg('<path fill="none" stroke="#FFF0D2" stroke-width="40" d="M164 32H80A34 34 0 0 0 80 100H120A34 34 0 0 1 120 168H36"/>'), aspect: 1, name: "sennet.svg" } },
  thread: { id: "kit_halden", name: "Halden", colors: ["#F4EFE6", "#2036E0", "#14181F", "#FFB627"], logo: { src: svg('<path fill="#2036E0" d="M68 9.4A96 96 0 0 0 68 190.6V122H132V190.6A96 96 0 0 0 132 9.4V78H68Z"/>'), aspect: 1, name: "halden.svg" } },
};
const STORE = JSON.stringify({ kits: [{ ...KITS[film], useExtra: true, display: "display", body: "text" }], activeId: KITS[film].id, doc: { text: "", formatId: "post-16x9", style: "glow" } });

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
const save = async (button, name) => {
  const dl = page.waitForEvent("download", { timeout: 300_000 });
  await button.click();
  const d = await dl, to = path.join(out, name);
  await d.saveAs(to);
  return { name: d.suggestedFilename(), bytes: fs.statSync(to).size };
};
/** Pages of a PDF, each through Chrome's own viewer in a fresh tab, cropped to the white page. */
async function pdfPages(file, name, pages) {
  const c = await browser.newContext({ viewport: { width: 1000, height: 1300 }, deviceScaleFactor: 1.5 });
  for (const n of pages) {
    const p = await c.newPage();
    await p.goto(`file:///${path.resolve(file).replace(/\\/g, "/")}#toolbar=0&navpanes=0&page=${n}`);
    await wait(2500);
    const { data, info } = await sharp(await p.screenshot()).greyscale().raw().toBuffer({ resolveWithObject: true }), W = info.width, at = (x, y) => data[(y * W + x) * info.channels];
    // the viewer's ground is dark: the page is the white run along a row near its top, and down a column just inside its edge
    const row = Array.from({ length: W }, (_, x) => at(x, 60)), a = row.findIndex((v) => v > 235), b = row.findLastIndex((v) => v > 235);
    let top = 60, end = 60;
    while (top > 0 && at(a + 4, top - 1) > 200) top--;
    while (end + 1 < info.height && at(a + 4, end + 1) > 200) end++;
    await sharp(await p.screenshot()).extract({ left: a + 1, top, width: b - a - 1, height: end - top }).png().toFile(path.join(out, `${name}-${n}.png`));
    await p.close();
  }
  await c.close();
}

async function maze() {
  await page.goto(`${base}/maze`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.getByText("There is one way through").waitFor({ timeout: 120_000 });
  const pick = (n) => page.getByRole("radio", { name: n, exact: true });
  await wait(2500);
  await page.mouse.move(700, 420, { steps: 2 });
  // 1. The maker: a small maze, a medium one, a large one, then a new one.
  await pick("Small").click(); await wait(700);
  await record("maze-make", async (mark) => {
    await wait(500);
    mark("medium"); await press(pick("Medium"), 22); await wait(900);
    mark("large"); await press(pick("Large"), 22); await wait(1100);
  });
  await pick("Medium").click(); await wait(700);
  saved.files = { png: await save(page.getByRole("button", { name: "Picture", exact: true }), "maze-picture.png"), pdf: await save(page.getByRole("button", { name: "Print", exact: true }), "maze-print.pdf") };
  const link = await page.getByRole("link", { name: "Open", exact: true }).getAttribute("href");
  // 2. The link: solved with the pointer from the dot to the ring, a wrong turn on the way, then the logo.
  const M = await import(new URL("../../src/lib/maze.ts", import.meta.url)), m = M.readMazeLink(new URL(link).hash).maze, tree = M.mazeTree(m), way = M.wayTo(tree, m.end);
  const VW = 800, VH = 900, FINE = 2, own = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: FINE }), p = await own.newPage();
  await p.addInitScript(dress, STORE);
  await p.goto(link, { waitUntil: "domcontentloaded" });
  const board = p.locator("canvas"); await board.waitFor(); await wait(2500);
  const b = await board.boundingBox(), u = Math.max(2, Math.floor(Math.min((b.width * FINE) / (m.w + 1.8), (b.height * FINE) / (m.h + 1.8)))) / FINE, ox = b.x + (b.width - u * m.w) / 2, oy = b.y + (b.height - u * m.h) / 2;
  const at = (c) => [ox + ((c % m.w) + 0.5) * u, oy + (Math.floor(c / m.w) + 0.5) * u];
  await p.mouse.move(at(m.start)[0] + 120, at(m.start)[1] + 60);
  await record("maze-solve", async (mark) => {
    await wait(500);
    await p.mouse.move(...at(way[0]), { steps: 18 }); await p.mouse.down(); mark("start");
    const t0 = Date.now(), each = 9000 / way.length;
    for (let i = 1; i < way.length; i++) { await p.mouse.move(...at(way[i])); const late = t0 + i * each - Date.now(); if (late > 0) await wait(late); }
    mark("solved"); await p.mouse.up(); await p.mouse.move(at(m.end)[0] + 60, at(m.end)[1] + 40, { steps: 14 });
    await wait(3600);
  }, { p, c: own, head: 0, w: VW, h: VH, dpr: FINE });
  saved.steps = way.length - 1;
  saved.solved = await p.locator("h1").innerText();
  saved.board = { x: (ox * FINE), y: (oy * FINE), w: u * m.w * FINE, h: u * m.h * FINE };
  await pdfPages(path.join(out, "maze-print.pdf"), "maze-page", [1, 2]);
}

async function thread() {
  const done = () => page.getByText("m of thread").waitFor({ timeout: 180_000 });
  await page.goto(`${base}/thread`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await done(); await wait(800);
  await page.mouse.move(700, 420, { steps: 2 });
  // 1. More nails: the board winds again from the first line.
  await record("thread-wind", async (mark) => {
    await wait(300);
    mark("nails"); await press(page.getByRole("radio", { name: "288", exact: true }), 20); mark("begin");
    await done(); mark("done"); await wait(1500);
  });
  saved.panel = await page.locator("div[aria-live=polite]").filter({ hasText: "m of thread" }).innerText();
  saved.files = {};
  for (const [key, name, as] of [["pdf", /^Nail template/, "thread-print.pdf"], ["png", "Picture", "thread-picture.png"], ["mp4", "Video", "thread-video.mp4"]]) { saved.files[key] = await save(page.getByRole("button", { name, exact: typeof name === "string" }), as); await wait(400); }
  saved.pages = (fs.readFileSync(path.join(out, "thread-print.pdf"), "latin1").match(/\/Type \/Page /g) ?? []).length;
  // 2. Winding mode, one nail at a tap.
  await page.getByRole("button", { name: "Wind it for real" }).click(); await wait(600);
  await page.setViewportSize({ width: W, height: H }); await wait(600);
  const next = page.getByRole("button", { name: "Next nail" });
  await page.mouse.move(980, 520, { steps: 2 });
  await record("thread-real", async (mark) => {
    await wait(400); await glide(next, 14, 0.62, 0.6);
    for (let i = 0; i < 9; i++) { mark(`tap${i}`); await page.mouse.down(); await wait(50); await page.mouse.up(); await wait(430); }
    await wait(600);
  }, { head: 0 });
  await pdfPages(path.join(out, "thread-print.pdf"), "thread-page", [1, 2, 3, 4, 5, 6]);
}

try {
  await (film === "maze" ? maze() : thread());
  saved.uploads = uploads;
} finally {
  fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n");
  await browser.close();
}
