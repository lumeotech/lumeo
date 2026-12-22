// Records the takes of the collab film (CollabFilm.tsx) on the live /collab: a real Chrome, a drawn pointer, the DevTools
// screencast resampled to 30 fps at 2x. The partner is the site's own Forest sample mark, added as a logo file. The clip
// and the three posts the film shows are the files the page saved. Clips and files go to <out dir> (public/rec/collab/,
// not committed); crops and timings go to ../src/collab-takes.json.
// Usage: node record-collab.mjs <dir with playwright-core in node_modules> <chrome exe> <ffmpeg exe> <out dir> [only: partner|styles|sizes|play|export|link] [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, only = "", base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
const want = (n) => !only || only.split(",").includes(n);
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/collab-takes.json", import.meta.url));
const LOGO = fileURLToPath(new URL("../../public/kits/forest.svg", import.meta.url));
const saved = fs.existsSync(JSONFILE) ? JSON.parse(fs.readFileSync(JSONFILE, "utf8")) : { takes: {} };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const dress = () => {
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)", filter: "drop-shadow(0 2px 4px rgba(0,0,0,.5))" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
};

/** A page at /collab (or a collab link) in its own fresh profile, with the contract address hidden (the end card shows it). */
async function open(url = `${base}/collab`, width = 1280, height = 800) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  await page.addInitScript(dress);
  await page.goto(url, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await page.getByRole("button", { name: "Copy the link for the other team" }).and(page.locator(":enabled")).waitFor({ timeout: 60_000 });
  await wait(1500);
  const ca = await page.evaluate(() => { const at = (e) => /0x[0-9a-f]{4}/i.test(e.textContent ?? ""); const chip = [...document.querySelectorAll("header *")].filter((e) => !e.children.length && at(e)); for (const e of chip) (e.closest("button,a,div") ?? e).parentElement.style.visibility = "hidden"; return /0x[0-9a-fA-F]{40}/.exec(document.querySelector("header").outerHTML)?.[0] ?? null; });
  if (ca) saved.ca = ca;
  await page.evaluate(() => scrollTo(0, document.querySelector("main canvas").getBoundingClientRect().top + scrollY - 24));
  await wait(400);
  return { ctx, page };
}
const box = (loc) => loc.boundingBox();
const at = async (page, loc, ms = 18) => { const b = await box(loc); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: ms }); return b; };
const click = async (page, loc) => { await at(page, loc); await wait(90); await page.mouse.down(); await wait(60); await page.mouse.up(); };
const radio = (page, group, text) => page.locator(`label:has(input[name="${group}"])`).filter({ hasText: text }).first();
/** Where things are on the page: the preview, and the column of side panels. */
const where = async (page) => ({ canvas: await box(page.locator("main canvas")), side: await box(page.locator("section").filter({ hasText: "Partner" }).first()) });

/** Screencasts `run` into <name>.mp4 (30 fps, 2x). `mark` notes the frame something happens on. */
async function record({ ctx, page }, name, run, extra = {}) {
  const { width, height } = page.viewportSize(), cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: width * 2, maxHeight: height * 2 });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(300);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast"); await cdp.detach();
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${width * 2}:${height * 2}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-crf", "14", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved.takes[name] = { width, height, end: n, ...marks, ...extra };
  const inside = frames.filter((f) => f.t > t0 && f.t < t1), gaps = inside.slice(1).map((f, i) => f.t - inside[i].t);
  console.log(name, (t1 - t0).toFixed(1), "s,", (inside.length / (t1 - t0)).toFixed(1), "fps, longest gap", Math.max(...gaps).toFixed(2), JSON.stringify(saved.takes[name]));
}
/** The partner as the film shows it: Forest, from its logo file and two colors. */
async function forest(page, slow) {
  await click(page, radio(page, "Partner: where from", "Logo")); await wait(slow ? 500 : 100);
  await at(page, page.locator("label:has(input[type=file])"));
  await page.locator("input[type=file]").setInputFiles(LOGO); await wait(slow ? 700 : 300);
  const name = page.getByPlaceholder("Project name");
  await click(page, name); await page.keyboard.press("Control+A");
  for (const ch of "Forest") { await page.keyboard.type(ch); await wait(slow ? 80 : 0); }
  const [ground, accent] = [page.locator("input[type=color]").nth(0), page.locator("input[type=color]").nth(1)];
  if (slow) await at(page, ground);
  await ground.fill("#0f2e24"); await wait(slow ? 500 : 50);
  if (slow) await at(page, accent);
  await accent.fill("#f2c14e"); await wait(slow ? 600 : 300);
}
/** Saves what a button downloads under `name`. */
async function keep(page, button, name) {
  const got = page.waitForEvent("download", { timeout: 120_000 });
  await click(page, button);
  const d = await got, to = path.join(out, name);
  await d.saveAs(to);
  console.log(d.suggestedFilename(), "→", to, fs.statSync(to).size);
  return d.suggestedFilename();
}

const main = [];
// 1. The partner joins: a logo file, a name, two colors.
if (want("partner")) main.push(async () => {
  const s = await open(), { page } = s;
  await page.mouse.move(400, 300);
  await record(s, "partner", async (mark) => {
    await wait(300); mark("start");
    await forest(page, true); mark("done");
    const c = await box(page.locator("main canvas")); await page.mouse.move(c.x + c.width * 0.6, c.y + c.height * 0.55, { steps: 30 });
    await wait(1200);
  }, await where(page));
  await s.ctx.close();
});
// 2. Three styles, then three sizes, then the clip played on the page.
if (want("styles") || want("sizes") || want("play")) main.push(async () => {
  const s = await open(), { page } = s;
  await forest(page, false);
  if (want("styles")) await record(s, "styles", async (mark) => {
    for (const st of ["Split", "Tiles", "Chrome coins"]) { await click(page, radio(page, "Style", st)); mark(st.split(" ")[0].toLowerCase()); await wait(1300); }
  }, await where(page));
  if (want("sizes")) {
    await click(page, radio(page, "Style", "Split")); await wait(300);
    await record(s, "sizes", async (mark) => {
      for (const sz of ["Square", "Story", "16:9"]) { await click(page, radio(page, "Size", sz)); mark(sz === "16:9" ? "wide" : sz.toLowerCase()); await wait(1300); }
    }, await where(page));
  }
  if (want("play")) {
    await click(page, radio(page, "Style", "Chrome coins")); await wait(300);
    await record(s, "play", async (mark) => { await click(page, page.getByRole("button", { name: "Play the clip" })); mark("play"); await wait(6800); }, await where(page));
  }
  await s.ctx.close();
});
// 3. The files: the 6 s clip and the three posts, as the page saves them.
if (want("export")) main.push(async () => {
  const s = await open(), { page } = s;
  await forest(page, false);
  saved.clip = await keep(page, page.getByRole("button", { name: /clip, MP4/ }), "clip-16x9.mp4");
  await click(page, radio(page, "Style", "Tiles")); await wait(400);
  await keep(page, page.getByRole("button", { name: "All three sizes" }), "posts.zip");
  const { unzipSync } = await import(new URL("../../node_modules/fflate/esm/index.mjs", import.meta.url).href);
  for (const [n, b] of Object.entries(unzipSync(fs.readFileSync(path.join(out, "posts.zip"))))) { fs.writeFileSync(path.join(out, n.replace(/^.*-(\w+)\.png$/, "post-$1.png")), b); console.log("post", n); }
  await s.ctx.close();
});
// 4. One link: the other team opens the same collab.
if (want("link")) main.push(async () => {
  const s = await open(), { page } = s;
  await forest(page, false);
  await click(page, page.getByRole("button", { name: "Copy the link for the other team" })); await wait(500);
  const link = await page.evaluate(() => navigator.clipboard.readText());
  saved.linkLength = link.length;
  await s.ctx.close();
  const t = await open(link), p = t.page;
  await p.evaluate(() => scrollTo(0, 0)); await wait(300);
  await record(t, "link", async (mark) => {
    await wait(1200); mark("top");
    const c = await box(p.locator("main canvas"));
    await p.mouse.wheel(0, c.y - 24); await wait(900); mark("canvas");
    await click(p, p.getByRole("button", { name: /^Post,/ })); mark("post"); await wait(1500);
  }, { canvas: await box(p.locator("main canvas")) });
  await t.ctx.close();
});
try { for (const job of main) { await job(); fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n"); } } catch (e) { console.error(e.message); process.exitCode = 1; }
console.log("CA on the live site:", saved.ca);
await browser.close();
