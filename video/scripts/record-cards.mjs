// Records the card-type clips (updates 31 to 33) against production: a real browser drives the live Studio
// (/studio?card=<type>) with a visible pointer. Each clip is saved as MP4 (H.264, 30 fps, 1920 x 1080: a 1280 x 720
// viewport at 1.5x). Helpers follow record-buildlog.mjs.
// The site header (it carries the contract-address chip) is left out of every recording; nothing else is changed.
// Usage: node record-cards.mjs <chrome exe> <ffmpeg exe> <out dir> [base url] [clip names, comma-separated]
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [exe, ffmpeg, out, base = "https://lumeo.technology", only] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--hide-scrollbars", "--window-size=1280,720"] });
const page = await b.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1.5 });

// The analytics beacon sometimes holds the load event; nothing on the page uses it.
const net = await page.createCDPSession();
await net.send("Network.enable");
await net.send("Network.setBlockedURLs", { urls: ["*cloudflareinsights.com*"] });

// A visible pointer and click ripple, drawn in the page (headless screenshots carry no OS cursor).
await page.evaluateOnNewDocument(() => {
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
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
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
});

// No contract address in the recordings: the fixed site header (with its CA chip) is hidden, and as a fallback any
// element whose own text is the address.
await page.evaluateOnNewDocument(() => {
  const hide = () => {
    const home = document.querySelector('a[aria-label="Lumeo home"]');
    for (let e = home; e && e !== document.body; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === "fixed" || p === "sticky") { e.style.setProperty("display", "none", "important"); break; }
    }
    for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden";
  };
  new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  addEventListener("DOMContentLoaded", hide);
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function glide(x, y, steps = 22) { await page.mouse.move(x, y, { steps }); }
async function box(target) {
  const h = typeof target === "string" ? await page.waitForSelector(target, { visible: true }) : target;
  await h.evaluate((e) => e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" }));
  await wait(250);
  return { h, bb: await h.boundingBox() };
}
async function click(target, pause = 250) {
  const { bb } = await box(target);
  await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await wait(120);
  await page.mouse.down(); await wait(60); await page.mouse.up();
  await wait(pause);
}
async function hover(target, pause = 600, fx = 0.5, fy = 0.5) {
  const { bb } = await box(target).catch(() => ({ bb: null }));
  if (!bb) { await wait(pause); return; } // the card re-rendered under the pointer: just hold
  await glide(bb.x + bb.width * fx, bb.y + bb.height * fy, 28);
  await wait(pause);
}
/** The first visible control whose text (or aria-label) starts with `t`, case ignored. */
async function byText(t, scope = "button,[role=radio],[role=tab],label") {
  const h = await page.evaluateHandle((t, scope) => [...document.querySelectorAll(scope)].find((e) => {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    return [e.getAttribute("aria-label") ?? "", e.textContent.trim()].some((x) => x.toLowerCase().startsWith(t.toLowerCase()));
  }), t, scope);
  if (!h.asElement()) throw new Error(`no visible control "${t}"`);
  return h.asElement();
}
const clickText = async (t, pause, scope) => click(await byText(t, scope), pause);
async function typeInto(sel, text, delay = 60) {
  await click(sel, 100);
  await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace");
  await page.keyboard.type(text, { delay });
}
/** Scrolls the page so that `sel` sits `offset` px below the top. */
async function scrollTo(sel, offset = 12, smooth = true) {
  await page.evaluate((sel, offset, smooth) => {
    const el = document.querySelector(sel);
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - offset, behavior: smooth ? "smooth" : "instant" });
  }, sel, offset, smooth);
  await wait(smooth ? 900 : 200);
}
const panelText = () => page.evaluate(() => { const h = [...document.querySelectorAll("h3")].find((h) => / card$/.test(h.textContent)); return h ? h.parentElement.innerText : ""; });
async function until(test, ms) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (test(await panelText())) return true; await wait(250); }
  return false;
}
const stamp = () => { const t0 = Date.now(); return (s) => console.log("  mark", ((Date.now() - t0) / 1000 + 0.4).toFixed(1), "s", s); };
const shot = (n) => page.screenshot({ path: path.join(out, `${n}.png`) });
const want = (name) => !only || only.split(",").includes(name);

/**
 * Records a clip over the DevTools screencast: every painted frame arrives with its timestamp, and the clip is then
 * resampled to an exact 30 fps (each output frame shows the latest painted frame at that moment).
 */
async function record(name, run, size = "1920:1080") {
  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null);
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const t0 = Date.now() / 1000;
  await wait(400);
  try { await run(); } finally {
    await wait(700);
    await cdp.send("Page.stopScreencast");
    await cdp.detach();
  }
  const t1 = Date.now() / 1000;
  const dir = path.join(out, `${name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir);
  const count = Math.round((t1 - t0) * 30);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const t = t0 + i / 30;
    while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
    fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64"));
  }
  const mp4 = path.join(out, `${name}.mp4`);
  execFileSync(ffmpeg, ["-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${size}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", mp4]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("clip", mp4, `${(count / 30).toFixed(1)} s from ${frames.length} painted frames`);
}

/** A clean Studio on a card type: storage cleared, scrolled so the card-type row is at the top. */
async function open(card) {
  const c = await page.createCDPSession();
  await c.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
  await c.detach();
  await page.goto(`${base}/studio?card=${card}`, { waitUntil: "load", timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  await wait(2000);
  await scrollTo('[aria-label="Card type"]', 8, false);
  await glide(700, 420, 1);
  await wait(800);
}
const cards = async () => { await wait(300); return page.$$('svg[role=img][aria-label*=" card, "]'); };

/* ---------- 31: PnL card, typed numbers, three formats, six checks ---------- */
if (want("c31-pnl")) {
  await open("announcement");
  await record("c31-pnl", async () => {
    const mark = stamp();
    await wait(700);
    await clickText("PnL", 1400, "[role=radio]");
    mark("PnL");
    await clickText("Type it", 900, "[role=tab]");
    mark("Type it");
    await hover(await byText("Exit price", "label"), 500, 0.3, 2.2);
    const [first] = await cards();
    if (first) { await hover(first, 1600, 0.25, 0.86); mark("not checked onchain"); }
    await shot("c31-169");
    await clickText("Square", 2200, "[role=radio]");
    mark("Square");
    await shot("c31-square");
    await clickText("9:16 story", 2400, "[role=radio]");
    mark("story");
    await shot("c31-story");
    await clickText("16:9 post", 1500, "[role=radio]");
    mark("16:9");
    const check = await byText("Logo integrity", "li,div,p,span");
    await check.evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 330, behavior: "smooth" }));
    await wait(1000);
    mark("checks");
    await hover(check, 2600, 0.015, 0.97);
    await shot("c31-checks");
  });
}

/* ---------- 32: Stats read from the chain ---------- */
if (want("c32-stats")) {
  await open("pnl");
  await record("c32-stats", async () => {
    const mark = stamp();
    await wait(600);
    await clickText("Stats", 1300, "[role=radio]");
    mark("Stats");
    await clickText("Use WETH", 900, "button");
    mark("WETH");
    await clickText("Last 15 minutes", 600, "button");
    await clickText("Read the chain", 200, "button");
    mark("read");
    await until((s) => /Reading/.test(s), 3000);
    const ok = await until((s) => !/Reading/.test(s) && /Open the proof page/.test(s), 45000);
    mark(`read done: ${ok}`);
    if (!ok) console.log("  stats panel:", (await panelText()).slice(0, 300));
    await wait(800);
    const [first] = await cards();
    if (first) { await hover(first, 1800, 0.4, 0.4); await hover(first, 1800, 0.86, 0.75); }
    await shot("c32-stats");
  });
}

/* ---------- 32: Leaderboard read from the chain (kept only if it finds wallets) ---------- */
if (want("c32-leader")) {
  await open("stats");
  await record("c32-leader", async () => {
    const mark = stamp();
    await wait(600);
    await clickText("Leaderboard", 1300, "[role=radio]");
    await clickText("Use WETH", 900, "button");
    await clickText("Read the chain", 200, "button");
    mark("read");
    await until((s) => /Reading/.test(s), 3000);
    const ok = await until((s) => !/Reading/.test(s), 45000);
    const s = await panelText();
    mark(`read done: ${ok}, empty: ${/No wallet/.test(s)}`);
    await wait(800);
    const [first] = await cards();
    if (first) await hover(first, 2400, 0.5, 0.5);
    await shot("c32-leader");
  });
}

/* ---------- 32 + 33: Countdown, then the Style section on it (3D logo needs a card without a chart) ---------- */
if (want("c33-style")) {
  await open("pnl");
  await record("c33-style", async () => {
    const mark = stamp();
    await wait(600);
    await clickText("Countdown", 1500, "[role=radio]");
    mark("Countdown");
    const [first] = await cards();
    if (first) await hover(first, 1500, 0.4, 0.45);
    await shot("c33-countdown");
    mark("style");
    await clickText("solid panel", 1300, "[role=radio]");
    await clickText("glass panel", 1100, "[role=radio]");
    await clickText("Grain", 1300, "label");
    mark("grain");
    await clickText("Ticker tape", 1500, "label");
    mark("ticker");
    await typeInto('input[placeholder^="Live"]', "Live", 110);
    await wait(1300);
    mark("badge");
    await clickText("3D logo", 2200, "label");
    mark("3D logo");
    await shot("c33-3d");
    await clickText("aurora", 1600, "[role=radio]");
    mark("aurora");
    await clickText("grid", 1600, "[role=radio]");
    mark("grid");
    await clickText("halftone", 1800, "[role=radio]");
    mark("halftone");
    const [c] = await cards();
    if (c) await hover(c, 1500, 0.5, 0.5);
    await shot("c33-halftone");
  });
}

/* ---------- 33: Partnership card ---------- */
if (want("c33-partner")) {
  await open("countdown");
  await record("c33-partner", async () => {
    const mark = stamp();
    await wait(600);
    await clickText("Partnership", 1600, "[role=radio]");
    mark("Partnership");
    const [first] = await cards();
    if (first) await hover(first, 1400, 0.5, 0.45);
    await shot("c33-partner");
    await clickText("Square", 2200, "[role=radio]");
    mark("Square");
    await clickText("16:9 post", 1500, "[role=radio]");
    const [c] = await cards();
    if (c) await hover(c, 1500, 0.5, 0.5);
  });
}

await b.close();
