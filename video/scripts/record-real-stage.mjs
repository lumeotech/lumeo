// Checks /stage on the live site end to end and records the takes of its film (RealFeatureFilms.tsx, "stage"). A real
// Chrome with a made-up own kit (Kestrow: a K drawn as a bar and a forward chevron) in the studio's storage: the setup
// page picks it, the name, topic and start time are typed, the scenes are switched from the setup page, and the OBS
// link is copied. Then the copied link opens in a fresh browser context (no storage, like OBS) at 1920 x 1080 and the
// four scenes are shown with keys 1 to 4. Clips go to <out dir> (public/rec/real-stage/, not committed); what was
// checked goes to ../src/real-stage-takes.json and stills to <out dir>/check-*.png.
// Usage: node record-real-stage.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_STORE } from "./real-demo-kit.mjs";

const [pw, exe, ffmpeg, out, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/real-stage-takes.json", import.meta.url));
const saved = { takes: {}, checks: {} };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pad = (n) => String(n).padStart(2, "0");

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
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
  };
  if (store) { if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount(); }
  // The contract address chip in the header is hidden; the films never show it.
  const hide = () => { for (const e of document.querySelectorAll("header *")) if (!e.children.length && /^(CA|Incoming)$/.test(e.textContent?.trim() ?? "")) { const chip = e.closest("button,a,div")?.parentElement; if (chip) chip.style.visibility = "hidden"; } };
  new MutationObserver(hide).observe(document, { subtree: true, childList: true });
};

const errors = [];
const watch = (page, tag) => { page.on("pageerror", (e) => errors.push(`${tag} PAGE ${e.message}`)); page.on("console", (m) => { if (m.type() === "error") errors.push(`${tag} CONSOLE ${m.text().slice(0, 200)}`); }); };
const box = async (page, loc) => { const b = await loc.boundingBox(); return b && { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; };

/** Screencasts `run` on `page` into <name>.mp4 (30 fps, at `scale`x). `mark` notes the frame something happens on. */
async function record(page, name, run, extra = {}, scale = 2) {
  const { width, height } = page.viewportSize(), cdp = await page.context().newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: width * scale, maxHeight: height * scale });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(300);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast").catch(() => null); await cdp.detach().catch(() => null);
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${width * scale}:${height * scale}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-crf", "14", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved.takes[name] = { width, height, end: n, ...marks, ...extra };
  console.log(name, (t1 - t0).toFixed(1), "s,", frames.length, "frames,", JSON.stringify(saved.takes[name]));
}

try {
  // ---------- the setup page, with the demo kit as the person's own ----------
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  watch(page, "setup");
  await page.addInitScript(dress, DEMO_STORE);
  const glide = async (loc, steps = 24) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); };
  const press = async (loc, steps = 24) => { await glide(loc, steps); await wait(120); await page.mouse.down(); await wait(70); await page.mouse.up(); };

  await page.goto(`${base}/stage`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await page.getByRole("button", { name: /Copy the OBS link/ }).waitFor({ timeout: 90_000 });
  await page.waitForFunction(() => !document.querySelector("button:disabled")?.textContent?.includes("Copy the OBS link"), null, { timeout: 60_000 });
  await wait(3500);
  saved.checks.kitShown = (await page.locator("section[aria-label=Setup] button").first().textContent())?.trim();
  // Start time two minutes ahead, so the countdown runs in the takes.
  const d = new Date(Date.now() + 3 * 60_000), at = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  saved.checks.at = at;
  await page.evaluate(() => scrollTo(0, 0));
  await page.mouse.move(1100, 500, { steps: 4 });

  await record(page, "setup", async (mark) => {
    await wait(700);
    mark("name"); await press(page.locator("#stage-name"), 26); await wait(200);
    await page.keyboard.type("Kestrow Weekly", { delay: 75 }); await wait(400);
    mark("topic"); await press(page.locator("#stage-topic"), 18); await wait(200);
    await page.keyboard.type("Shipping the mobile app, live", { delay: 60 }); await wait(500);
    await page.locator("#stage-at").fill(at); mark("at"); await wait(700);
    for (const [i, s] of ["Live", "Be right back", "Ending", "Starting soon"].entries()) { mark(`scene${i + 1}`); await press(page.getByRole("radio", { name: s }), 20); await wait(1600); }
    mark("scroll"); await page.evaluate(async () => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Copy the OBS link")), to = b.getBoundingClientRect().top + scrollY - 560; for (let i = 1; i <= 40; i++) { scrollTo(0, (to * (1 - Math.cos((i / 40) * Math.PI))) / 2); await new Promise((r) => setTimeout(r, 16)); } });
    await wait(500);
    mark("copy"); await press(page.getByRole("button", { name: /Copy the OBS link/ }), 26); await wait(400);
    saved.checks.toast = await page.getByText("Link copied").isVisible().catch(() => false); await wait(1400);
  }, { preview: await box(page, page.locator("section[aria-label=Preview] > div").first()), setup: await box(page, page.locator("section[aria-label=Setup]")), head: await box(page, page.locator("h1")) });
  await page.screenshot({ path: path.join(out, "check-setup.png") });
  const link = await page.evaluate(() => navigator.clipboard.readText());
  saved.checks.openHref = (await page.getByRole("link", { name: "Open the stage" }).getAttribute("href")) === link;
  saved.checks.link = link.replace(/pack=[^&]+/, (m) => `pack=<${m.length - 5} chars>`);
  saved.checks.linkHasPack = /[?&]pack=1\./.test(link);
  saved.checks.linkHasWords = link.includes("Kestrow") && /Shipping/.test(decodeURIComponent(link.replace(/\+/g, " ")));
  saved.checks.signInAsked = await page.getByText(/sign in|log in|connect wallet/i).count();
  await ctx.close();

  // ---------- the copied link, alone, in a context with no storage (as OBS opens it) ----------
  const obs = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const show = await obs.newPage();
  watch(show, "show");
  await show.addInitScript(dress, null);
  await show.goto(link, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await show.waitForFunction(() => document.querySelector("canvas") && document.body.innerText.includes("Kestrow"), null, { timeout: 90_000 });
  await wait(4000);
  saved.checks.showStorageEmpty = await show.evaluate(() => localStorage.getItem("lumeo.kits.v2") === null);
  const grab = async (k) => { await show.screenshot({ path: path.join(out, `check-show-${k}.png`) }); return (await show.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").trim(); };
  saved.checks.text = { soon: await grab("soon") };
  await wait(2100);
  saved.checks.text.soonLater = (await show.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").trim();
  for (const [k, s] of [["2", "live"], ["3", "brb"], ["4", "end"]]) { await show.keyboard.press(k); await wait(2500); saved.checks.text[s] = await grab(s); }
  await show.keyboard.press("1"); await wait(2500);

  await record(show, "show", async (mark) => {
    await wait(3200);
    for (const [k, s] of [["2", "live"], ["3", "brb"], ["4", "ending"]]) { mark(s); await show.keyboard.press(k); await wait(3400); }
  }, {}, 1);
  await obs.close();
} catch (e) { console.error(e); process.exitCode = 1; }
saved.errors = errors;
fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n");
console.log(JSON.stringify(saved.checks, null, 1), "\nerrors:", errors);
await browser.close();
