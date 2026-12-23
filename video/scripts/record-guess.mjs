// Records the takes of the logo guess film (GuessFilm.tsx) on the live site: a real Chrome, a drawn pointer, the DevTools
// screencast resampled to 30 fps at 2x. The browser's clock is set to 2026-12-22 18:00 UTC, so the page plays day #1,
// a puzzle that is over by the time the film is posted (the film never gives away a live answer). Three wrong guesses,
// then the right one, Copy result, and its Hub page. Clips go to <out dir> (public/rec/guess/, not committed); crops,
// timings and the copied grid go to ../src/guess-takes.json.
// Usage: node record-guess.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/guess-takes.json", import.meta.url));
const saved = { takes: {} };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY_ONE_EVENING = Date.UTC(2026, 11, 22, 18, 0, 0);
const WRONG = ["Minerva", "Sigil", "Pons"];

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const dress = (shift) => {
  // The clock runs from day #1's evening; everything else about the page is as it is live.
  const Real = Date, off = shift - Real.now();
  class Shifted extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } }
  globalThis.Date = Shifted;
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
  // The contract address chip in the header is hidden: the end card shows it.
  const hide = () => { for (const e of document.querySelectorAll("header *")) if (!e.children.length && /^(CA|Incoming)$/.test(e.textContent?.trim() ?? "")) { const chip = e.closest("button,a,div")?.parentElement; if (chip) chip.style.visibility = "hidden"; } };
  new MutationObserver(hide).observe(document, { subtree: true, childList: true });
};

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
const page = await ctx.newPage();
page.setDefaultTimeout(30_000);
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 200)); });
await page.addInitScript(dress, DAY_ONE_EVENING);
const box = async (loc) => { const b = await loc.boundingBox(); return b && { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; };
const glide = async (loc, steps = 24) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); };
const press = async (loc, steps = 24) => { await glide(loc, steps); await wait(120); await page.mouse.down(); await wait(70); await page.mouse.up(); };

/** Screencasts `run` into <name>.mp4 (30 fps, 2x). `mark` notes the frame something happens on. */
async function record(name, run, extra = {}) {
  const { width, height } = page.viewportSize(), cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: width * 2, maxHeight: height * 2 });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(300);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast").catch(() => null); await cdp.detach().catch(() => null);
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${width * 2}:${height * 2}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-crf", "14", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved.takes[name] = { width, height, end: n, ...marks, ...extra };
  console.log(name, (t1 - t0).toFixed(1), "s,", frames.length, "frames,", JSON.stringify(saved.takes[name]));
}

const field = () => page.getByPlaceholder("Type a project name");
/** Types the start of a name, waits on the list, then picks the name with Enter. */
async function guess(name, mark, key) {
  await press(field(), 18); await wait(250);
  await page.keyboard.type(name.slice(0, 4), { delay: 110 }); await wait(500);
  await page.getByRole("option", { name, exact: true }).waitFor();
  await wait(450);
  mark(key); await page.keyboard.press("Enter"); await wait(1500);
}

try {
  await page.goto(`${base}/guess`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await field().waitFor({ timeout: 90_000 });
  saved.day = (await page.locator("main p", { hasText: "Daily logo" }).first().textContent())?.trim();
  await wait(1500);
  await page.mouse.move(1100, 300, { steps: 4 });

  // 1. The page as it opens: the headline, then down to the hidden shape.
  await record("board", async (mark) => {
    await wait(1400);
    mark("scroll");
    await page.evaluate(async () => { const c = document.querySelector("main canvas"), to = c.getBoundingClientRect().top + scrollY - 96; for (let i = 1; i <= 45; i++) { scrollTo(0, (to * (1 - Math.cos((i / 45) * Math.PI))) / 2); await new Promise((r) => setTimeout(r, 16)); } });
    await wait(1600);
  });
  const layout = { canvas: await box(page.locator("main canvas")), rows: await box(page.getByRole("list", { name: "Your guesses" })), steps: await box(page.getByRole("list", { name: "Reveal steps" })), field: await box(field()) };

  // 2. Three wrong guesses, then the right one; the logo shows a step more after each.
  let answer = null;
  await record("play", async (mark) => {
    await wait(600);
    for (let i = 0; i < WRONG.length; i++) await guess(WRONG[i], mark, `g${i + 1}`);
    await wait(900);
    answer = await page.evaluate(async () => { const r = await fetch("/api/map"), g = JSON.parse(localStorage.getItem("lumeo-guess-game")); return (await r.json()).hubs.find((h) => h.slug === g.slug).name; });
    await guess(answer, mark, "g4");
    await wait(1200);
  }, layout);
  saved.answer = answer;

  // 3. The result, copied.
  await page.evaluate(() => { const p = [...document.querySelectorAll("main p")].find((x) => x.textContent.startsWith("Solved in")); scrollTo(0, p.getBoundingClientRect().top + scrollY - 420); });
  await wait(700);
  await record("result", async (mark) => {
    await wait(700);
    await glide(page.getByRole("button", { name: "Copy result" }), 26); await wait(200);
    mark("copy"); await page.mouse.down(); await wait(70); await page.mouse.up(); await wait(1500);
    saved.grid = await page.evaluate(() => navigator.clipboard.readText());
    await glide(page.getByRole("link", { name: "Open its Hub page" }), 26); await wait(300);
  }, { panel: await box(page.locator("main p", { hasText: "Solved in" }).locator("..")), canvas: await box(page.locator("main canvas")), rows: await box(page.getByRole("list", { name: "Your guesses" })) });

  // 4. Its Hub page.
  await page.mouse.down(); await wait(70); await page.mouse.up();
  await page.waitForURL("**/hub/robinhood/**");
  await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => null);
  await wait(1500);
  await record("hub", async () => { await page.mouse.move(900, 460, { steps: 40 }); await wait(2600); });
  saved.hubUrl = page.url().replace(base, "");
} catch (e) { console.error(e); process.exitCode = 1; }
fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n");
console.log("day:", saved.day, "| answer:", saved.answer, "| grid:", JSON.stringify(saved.grid), "| hub:", saved.hubUrl);
await browser.close();
