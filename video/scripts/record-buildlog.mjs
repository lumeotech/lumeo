// Records the Build log clips (tech-update series) against production: a real browser drives the live studio,
// with a visible pointer and typing. Each clip is saved as MP4 (H.264, 30 fps, 1920 x 1080). Downloads are saved to
// <out dir>/downloads so the real exported files can be shown.
// Usage: node record-buildlog.mjs <chrome exe> <ffmpeg exe> <out dir> <logo svg> [base url] [clip names, comma-separated]
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [exe, ffmpeg, out, logoFile, base = "https://lumeo.technology", only] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--hide-scrollbars", "--window-size=1600,900"] });
const page = await b.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });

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

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let mx = 800, my = 450;
async function glide(x, y, steps = 22) {
  await page.mouse.move(x, y, { steps });
  mx = x; my = y;
}
async function box(target) {
  const h = typeof target === "string" ? await page.waitForSelector(target, { visible: true }) : target;
  await h.evaluate((e) => e.scrollIntoView({ block: "nearest", inline: "nearest" }));
  await wait(150);
  return { h, bb: await h.boundingBox() };
}
async function click(target, pause = 250) {
  const { bb } = await box(target);
  await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await wait(120);
  await page.mouse.down(); await wait(60); await page.mouse.up();
  await wait(pause);
}
/** The first visible button or radio whose text (or aria-label) starts with `t`. */
async function byText(t, scope = "button,[role=radio],[role=tab]") {
  const hs = await page.$$(scope);
  for (const h of hs) {
    const ok = await h.evaluate((e, t) => {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const s = (e.getAttribute("aria-label") ?? "") + "|" + e.textContent.trim();
      return s.split("|").some((x) => x.startsWith(t));
    }, t);
    if (ok) return h;
  }
  throw new Error(`no visible control "${t}"`);
}
const clickText = async (t, pause, scope) => click(await byText(t, scope), pause);
async function typeInto(sel, text, delay = 45, clear = true) {
  await click(sel, 100);
  if (clear) { await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace"); }
  await page.keyboard.type(text, { delay });
}
async function scrollTo(sel, offset = 90) {
  await page.evaluate((sel, offset) => {
    const el = document.querySelector(sel);
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - offset, behavior: "smooth" });
  }, sel, offset);
  await wait(700);
}

/**
 * Records a clip over the DevTools screencast: every painted frame arrives with its timestamp, and the clip is then
 * resampled to an exact 30 fps (each output frame shows the latest painted frame at that moment).
 */
async function record(name, run, size = "1920:1080") {
  if (only && !only.split(",").includes(name)) return;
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

// The studio header carries a contract-address chip; the series never shows a contract address, so that one chip is
// left out of the recording (display: none). Nothing else on the page is changed.
await page.evaluateOnNewDocument(() => {
  const css = 'div:has(> span > [aria-label="Copy contract address"]){display:none !important}';
  const add = () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); };
  if (document.head) add(); else addEventListener("DOMContentLoaded", add);
});

const downloads = path.join(out, "downloads");
fs.mkdirSync(downloads, { recursive: true });
const browserCdp = await b.target().createCDPSession();
await browserCdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: path.resolve(downloads), eventsEnabled: true });

/** A clean studio: storage cleared, the sample kit, scrolled to step 1 like the demo. */
async function fresh() {
  await page.goto(base + "/studio", { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await wait(1500);
  await scrollTo("#kit-select", 215);
  await glide(900, 500, 1);
}
const textOnPage = (re) => page.evaluate((src) => new RegExp(src).test(document.body.innerText), re.source);
async function until(re, ms) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await textOnPage(re)) return true; await wait(250); }
  return false;
}
const want = (name) => !only || only.split(",").includes(name);

/* ---------- #7 colors from your logo ---------- */
if (want("b7-logo")) {
  await fresh();
  await record("b7-logo", async () => {
    await clickText("New kit", 500);
    await typeInto('input[aria-label="Kit name"]', "My brand", 70);
    const drop = await page.$('input[aria-label="Upload a logo (SVG or PNG)"]');
    const zone = await drop.evaluateHandle((e) => e.closest("label") ?? e.parentElement);
    const { bb } = await box(zone);
    await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await wait(400);
    await drop.uploadFile(logoFile);
    await wait(1800);
    await clickText("Apply", 2200);
    const first = await page.$("#studio-canvas button[aria-pressed]");
    const f = await box(first);
    await glide(f.bb.x + f.bb.width * 0.6, f.bb.y + f.bb.height * 0.5);
    await wait(1200);
    await clickText("Write it myself", 400);
    await typeInto("#sentence", "Your logo sets the colors", 45);
    await page.keyboard.press("Tab");
    await wait(1600);
    await glide(f.bb.x + f.bb.width * 0.5, f.bb.y + f.bb.height * 0.45);
    await wait(1400);
  });
  console.log("contrast after apply:", await page.evaluate(() => [...document.querySelectorAll("*")].map((e) => e.textContent.trim()).find((t) => /^\d+(\.\d)?:1$/.test(t))));
}

/* ---------- #8 batch: a week in one ZIP ---------- */
const WEEK = [
  "The AI art director is live in the studio",
  "Your brand kit, set once: logo, colors, type",
  "Eight formats from one sentence",
  "Batch: a week of posts in one ZIP",
  "Six brand checks and Auto-fix in the editor",
  "Short video, made in your browser",
  "API v1: the layout engine over HTTP",
];
if (want("b8-batch")) {
  await fresh();
  await record("b8-batch", async () => {
    await clickText("Batch", 700);
    await typeInto("#batch", WEEK.join("\n"), 16);
    await wait(1800);
    const pass = await until(/7 of 7 pass every check/, 8000);
    console.log("7 of 7 pass:", pass);
    await wait(1000);
    await clickText("Download ZIP", 400);
    const done = await until(/Downloaded \d+ images as one ZIP/, 150000);
    console.log("zip downloaded:", done);
    await wait(2200);
  });
  console.log("downloads:", fs.readdirSync(downloads));
}

/* ---------- #1 AI art director and AI assistant (answers vary per run) ---------- */
const BRIEF = "Version 2.0 is out: exports are 40% faster and there is a new dark theme";
async function smoothTo(handle, offset) {
  await handle.evaluate((e, offset) => window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - offset, behavior: "smooth" }), offset);
  await wait(800);
}
const dialogText = () => page.evaluate(() => document.querySelector("[role=dialog]")?.innerText ?? "");
async function dialogUntil(test, ms) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (test(await dialogText())) return true; await wait(250); }
  return false;
}
const shot = (n) => page.screenshot({ path: path.join(out, `${n}.png`) });
if (want("b1-director") || want("b1-assist") || want("b1-ask")) {
  await fresh();
  await smoothTo(await page.$('textarea[aria-label="Describe your announcement for the AI"]'), 330);
  await glide(1300, 500, 1);
  await record("b1-director", async () => {
    await typeInto('textarea[aria-label="Describe your announcement for the AI"]', BRIEF, 32);
    await wait(400);
    const t0 = Date.now();
    await clickText("Get 3 directions", 300);
    const ok = await until(/Use this direction/, 45000);
    console.log("directions:", ok, ((Date.now() - t0) / 1000).toFixed(1), "s");
    await wait(600);
    const cards = [];
    for (const h of await page.$$("button")) if (await h.evaluate((e) => e.getBoundingClientRect().width && e.textContent.includes("Use this direction"))) cards.push(h);
    console.log("cards:", cards.length, await Promise.all(cards.map((c) => c.evaluate((e) => e.innerText.split("\n").slice(0, 2).join(" · ")))));
    await smoothTo(cards[0], 140);
    for (const c of cards) { const { bb } = await box(c); await glide(bb.x + bb.width * 0.5, bb.y + bb.height * 0.4, 18); await wait(900); }
    await click(cards[0], 2200);
    await shot("b1-after-direction");
  });
  await record("b1-assist", async () => {
    await clickText("Open in editor", 1400);
    await page.waitForSelector("[role=dialog]");
    await clickText("AI assistant", 500, "[role=dialog] button,[role=dialog] [role=tab]");
    const t0 = Date.now();
    await clickText("Review my design", 300, "[role=dialog] button");
    const ok = await dialogUntil((t) => /\bApply\b/.test(t), 45000);
    console.log("review:", ok, ((Date.now() - t0) / 1000).toFixed(1), "s");
    await wait(2400);
    await shot("b1-review");
    await clickText("Apply", 2600, "[role=dialog] button");
    await shot("b1-applied");
    console.log("header after apply:", (await dialogText()).match(/\d\s*(On brand|Off brand|[A-Za-z ]+brand)/)?.[0]);
  });
  await record("b1-ask", async () => {
    const ask = '[role=dialog] input[placeholder="Ask for a change…"]';
    for (const [n, q] of [["b1-ask-move", "Make the headline bigger and move the logo to the top right"], ["b1-ask-neon", "Make the headline bright neon green #39FF14"]]) {
      const before = (await dialogText()).length;
      await typeInto(ask, q, 30);
      await page.keyboard.press("Enter");
      const t0 = Date.now();
      await wait(1500);
      await dialogUntil((t) => t.length > before + 60 && !/Thinking|Working|…$/.test(t.slice(-40)), 40000);
      console.log(n, ((Date.now() - t0) / 1000).toFixed(1), "s");
      await wait(3000);
      await shot(n);
    }
  });
}

/* ---------- #2 before: today's mock backgrounds (same kit and sentence as the later GPU render) ---------- */
const SENTENCE_2 = "Every visual, on brand";
if (want("b2-before")) {
  await fresh();
  await record("b2-before", async () => {
    await clickText("Write it myself", 400);
    await typeInto("#sentence", SENTENCE_2, 45);
    await page.keyboard.press("Tab");
    await wait(1200);
    for (const s of ["Glow", "Mesh", "Horizon", "Orbit", "Calm", "Glow"]) await clickText(s, 1300, "[role=radio]");
    await wait(600);
  });
}

/* ---------- #9 six checks and Auto-fix: break a rule on purpose, the check flags it, Auto-fix repairs it ---------- */
if (want("b9-autofix")) {
  await fresh();
  await clickText("Write it myself", 300);
  await typeInto("#sentence", "Six brand checks on every layout", 0);
  await page.keyboard.press("Tab");
  await wait(1200);
  await record("b9-autofix", async () => {
    await clickText("Open in editor", 1400);
    await page.waitForSelector("[role=dialog]");
    await clickText("Headline", 700, "[role=dialog] button");
    const sel = await page.waitForSelector('[role=dialog] svg.touch-none rect[fill="transparent"][stroke="#ff6b35"]');
    const t = (await box(sel)).bb;
    await glide(t.x + t.width * 0.4, t.y + t.height * 0.5);
    await page.mouse.down();
    // Far enough to cross the safe area while the headline stays visible on the canvas.
    await glide(t.x + t.width * 0.4 + 150, t.y + t.height * 0.5 + 95, 45);
    await page.mouse.up();
    await wait(1400);
    console.log("after drag:", (await dialogText()).match(/\d+ to fix|On brand/)?.[0]);
    await click('[role=dialog] button[aria-label="Brand checks"]', 2800);
    await shot("b9-checks");
    await clickText("Auto-fix", 2400, "[role=dialog] button");
    console.log("after auto-fix:", (await dialogText()).match(/\d+ to fix|On brand/)?.[0]);
    await shot("b9-fixed");
  });
}

/* ---------- #10 short video in the browser: Video, 5 s, Rise, Download video ---------- */
if (want("b10-export")) {
  await fresh();
  await clickText("Write it myself", 300);
  await typeInto("#sentence", "Short video, made in your browser", 0);
  await page.keyboard.press("Tab");
  await wait(1200);
  const png = await byText("PNG", "[role=radio]");
  await smoothTo(png, 470);
  await glide(1000, 450, 1);
  await record("b10-export", async () => {
    await clickText("Video", 1400, "[role=radio]");
    await clickText("5 s", 900, "[role=radio],button");
    await clickText("Rise", 1400, "[role=radio],button");
    const t0 = Date.now();
    await clickText("Download video", 300);
    const ok = await until(/Downloaded/, 60000);
    console.log("video downloaded:", ok, ((Date.now() - t0) / 1000).toFixed(1), "s");
    await wait(2200);
    await shot("b10-done");
  });
  console.log("downloads:", fs.readdirSync(downloads));
}

/* ---------- #3 API v1: the docs block, then the same request for real, then post.svg opened directly ---------- */
// The terminal is drawn as a page on lumeo.technology (same origin as the API), and the request in it is real: the
// command text is the /docs curl block with a true Lumeo sentence in place of the docs' invented sample brand.
const API_TEXT = "API v1 is live: one sentence in, a checked visual out";
if (want("b3-docs")) {
  await page.goto(base + "/docs", { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await wait(1200);
  await glide(800, 450, 1);
  await record("b3-docs", async () => {
    const h = await page.evaluateHandle(() => [...document.querySelectorAll("h2")].find((e) => e.textContent.trim().startsWith("API")));
    await smoothTo(h.asElement(), 90);
    await wait(1600);
    const copy = await page.$('button[aria-label="Copy macOS or Linux (curl)"]');
    await click(copy, 1400);
    await page.evaluate(() => window.scrollBy({ top: 420, behavior: "smooth" }));
    await wait(2400);
  });
}
if (want("b3-terminal")) {
  await page.goto(base + "/docs", { waitUntil: "load" });
  const curl = await page.$$eval("pre", (es) => es.map((e) => e.innerText).find((t) => t.startsWith("curl ")));
  const body = JSON.parse(curl.match(/-d '([^']+)'/)[1]);
  body.text = API_TEXT;
  const cmd = curl.replace(/-d '[^']+'/, `-d '${JSON.stringify(body)}'`);
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#0b0a0a}
    #t{box-sizing:border-box;height:100%;padding:56px 64px;color:#f4f1ea;font:26px/1.55 "JetBrains Mono",ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-all}
    .p{color:#3ddc97}.ok{color:#3ddc97}.dim{color:#8a847c}.c{display:inline-block;width:.6em;background:#f4f1ea;animation:b 1s steps(1) infinite}@keyframes b{50%{opacity:0}}
  </style></head><body><div id="t"></div></body></html>`);
  const show = (html) => page.evaluate((h) => { document.getElementById("t").innerHTML = h; }, html);
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  await glide(1500, 800, 1);
  await record("b3-terminal", async () => {
    let shown = "";
    const prompt = '<span class="p">$</span> ';
    await show(prompt + '<span class="c">&nbsp;</span>');
    await wait(500);
    for (let i = 1; i <= cmd.length; i += 4) { await show(prompt + esc(cmd.slice(0, i)) + '<span class="c">&nbsp;</span>'); await wait(16); }
    shown = prompt + esc(cmd);
    await show(shown);
    await wait(500);
    const res = await page.evaluate(async (base, body) => {
      const t0 = performance.now();
      const r = await fetch(base + "/api/v1/layouts", { method: "POST", headers: { "content-type": "application/json", accept: "image/svg+xml" }, body: JSON.stringify(body) });
      const svg = await r.text();
      window.__svg = svg;
      return { status: r.status, type: r.headers.get("content-type"), layout: r.headers.get("x-lumeo-layout"), ms: Math.round(performance.now() - t0), kb: (svg.length / 1024).toFixed(1) };
    }, base, body);
    console.log("api:", JSON.stringify(res));
    shown += `\n<span class="ok">${res.status} OK</span> <span class="dim">· ${esc(res.type ?? "")} · ${res.layout} · ${res.kb} KB · ${res.ms} ms</span>\n\n${prompt}`;
    await show(shown + '<span class="c">&nbsp;</span>');
    await wait(900);
    for (let i = 1; i <= "open post.svg".length; i++) { await show(shown + esc("open post.svg".slice(0, i)) + '<span class="c">&nbsp;</span>'); await wait(45); }
    await wait(600);
    // post.svg opened directly in the browser, full window (its fonts load when opened as a document).
    await page.evaluate(() => { location.href = URL.createObjectURL(new Blob([window.__svg], { type: "image/svg+xml" })); });
    await wait(1200);
    await page.evaluate(() => document.fonts?.ready);
    await wait(3200);
    await shot("b3-svg");
  });
}

/** Scrolls the window so page coordinate y sits at the top of the viewport. */
const scrollPage = async (y) => { await page.evaluate((y) => window.scrollTo({ top: y, behavior: "smooth" }), y); await wait(800); };
const pageY = (h) => h.evaluate((e) => e.getBoundingClientRect().top + scrollY);

/* ---------- #4 ready-made kits: the same sentence through all five, one click each ---------- */
if (want("b4-kits")) {
  await fresh();
  await clickText("Write it myself", 300);
  await typeInto("#sentence", "Five ready-made kits, one click each", 0);
  await page.keyboard.press("Tab");
  await wait(1200);
  await scrollPage(200);
  await glide(700, 600, 1);
  await record("b4-kits", async () => {
    await wait(600);
    for (const k of ["Midnight", "Paper", "Neon", "Forest", "Signal"]) {
      await click(`button[aria-label="Add the ${k} kit"]`, 1900);
      console.log(k, (await textOnPage(/3 of 3 layouts pass/)) ? "3 of 3 pass" : "check!");
    }
    await shot("b4-signal");
  });
}

/* ---------- #5 agent v0: one past burn becomes a draft; a person approves it ---------- */
const BURN_TX = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
if (want("b5-agent")) {
  await fresh();
  await clickText("Agent", 600, "[role=tab],button");
  const tx = await page.waitForSelector("#agent-tx", { visible: true });
  await scrollPage((await pageY(tx)) - 560);
  await glide(1000, 500, 1);
  await record("b5-agent", async () => {
    await wait(1400);
    await typeInto("#agent-tx", BURN_TX, 6);
    await wait(300);
    const t0 = Date.now();
    await clickText("Read", 200);
    console.log("draft:", await until(/1 waiting/, 20000), ((Date.now() - t0) / 1000).toFixed(1), "s");
    await wait(2600);
    await shot("b5-draft");
    await clickText("Approve and use", 3200);
    console.log("approved:", (await textOnPage(/3 of 3 layouts pass/)) ? "3 of 3 pass" : "check!");
    await shot("b5-approved");
  });
}

/* ---------- #6 render receipts: download, the receipt card, the same hash from a terminal, Check a file ---------- */
if (want("b6-receipt") || want("b6-terminal")) {
  await fresh();
  await clickText("Write it myself", 300);
  await typeInto("#sentence", "Every download comes with a receipt", 0);
  await page.keyboard.press("Tab");
  await wait(1200);
  const dl = await byText("Download PNG");
  await scrollPage((await pageY(dl)) - 330);
  await glide(1000, 450, 1);
  // A PNG of the same name left by an earlier run would be overwritten in place and not show up as new.
  for (const f of fs.readdirSync(downloads)) if (f.endsWith(".png")) fs.rmSync(path.join(downloads, f));
  const before = new Set(fs.readdirSync(downloads));
  let file = null;
  let cardHash = null;
  await record("b6-receipt", async () => {
    await wait(500);
    await clickText("Download PNG", 300);
    await until(/· 6\/6 checks/, 15000);
    for (let i = 0; i < 40 && !file; i++) { file = fs.readdirSync(downloads).find((f) => !before.has(f) && f.endsWith(".png")) ?? null; await wait(250); }
    cardHash = await page.evaluate(() => document.body.innerText.match(/([0-9a-f]{8})…([0-9a-f]{8}) · 6\/6 checks/)?.slice(1, 3).join("…"));
    await wait(2200);
    await shot("b6-card");
    // Check a file: the same PNG, then a copy with one byte changed.
    const tampered = path.join(out, "changed-one-byte.png");
    const bytes = fs.readFileSync(path.join(downloads, file));
    bytes[bytes.length - 20] ^= 1;
    fs.writeFileSync(tampered, bytes);
    for (const f of [path.join(downloads, file), tampered]) {
      const [chooser] = await Promise.all([page.waitForFileChooser(), clickText("Check a file", 0)]);
      await chooser.accept([path.resolve(f)]);
      await wait(2600);
      console.log("check:", path.basename(f), (await page.evaluate(() => document.body.innerText.match(/Matches the receipt|No receipt matches this file/)?.[0])) ?? "?");
      await shot(`b6-check-${path.basename(f, ".png")}`);
    }
  });
  const hash = (await import("node:crypto")).createHash("sha256").update(fs.readFileSync(path.join(downloads, file))).digest("hex");
  console.log("file:", file, "sha256:", hash, "card:", cardHash, cardHash === `${hash.slice(0, 8)}…${hash.slice(-8)}` ? "MATCH" : "MISMATCH");
  // The terminal is drawn as a page; the hash in it is the downloaded file's SHA-256 (what sha256sum prints for it).
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#0b0a0a}
    #t{box-sizing:border-box;height:100%;padding:56px 64px;color:#f4f1ea;font:24px/1.6 "JetBrains Mono",ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-all}
    .p{color:#3ddc97}.hl{color:#3ddc97;font-weight:700}.dim{color:#8a847c}.c{display:inline-block;width:.6em;background:#f4f1ea;animation:b 1s steps(1) infinite}@keyframes b{50%{opacity:0}}
  </style></head><body><div id="t"></div></body></html>`);
  const show = (html) => page.evaluate((h) => { document.getElementById("t").innerHTML = h; }, html);
  await glide(1500, 800, 1);
  await record("b6-terminal", async () => {
    const prompt = '<span class="p">$</span> ';
    const cmd = `sha256sum ${file}`;
    await show(prompt + '<span class="c">&nbsp;</span>');
    await wait(500);
    for (let i = 1; i <= cmd.length; i++) { await show(prompt + cmd.slice(0, i) + '<span class="c">&nbsp;</span>'); await wait(28); }
    await wait(500);
    const outLine = `<span class="hl">${hash.slice(0, 8)}</span>${hash.slice(8, -8)}<span class="hl">${hash.slice(-8)}</span>  ${file}`;
    // The first and last 8 characters are the ones the receipt card shows; they are only colored, not changed.
    await show(`${prompt}${cmd}\n${outLine}\n\n${prompt}<span class="c">&nbsp;</span>`);
    await wait(4200);
    await shot("b6-term");
  });
}

/* ---------- #11 agent v1: the same past burn, written three ways; every option carries the exact figure ---------- */
if (want("b11-agent")) {
  await fresh();
  await clickText("Agent", 600, "[role=tab],button");
  const tx = await page.waitForSelector("#agent-tx", { visible: true });
  await scrollPage((await pageY(tx)) - 330);
  await glide(1000, 500, 1);
  await record("b11-agent", async () => {
    const t0 = Date.now();
    const mark = (s) => console.log("mark", ((Date.now() - t0) / 1000 + 0.4).toFixed(1), "s", s);
    await wait(1000);
    await typeInto("#agent-tx", BURN_TX, 6);
    await wait(300);
    await clickText("Read", 200);
    console.log("draft:", await until(/1 waiting/, 20000));
    mark("draft");
    await wait(1800);
    await clickText("Write it 3 ways for Post image", 100);
    mark("write clicked");
    console.log("options:", await until(/each kept only because/, 60000));
    mark("options");
    await wait(900);
    const line = await page.evaluateHandle(() => [...document.querySelectorAll("p,div,span")].find((e) => e.children.length === 0 && /each kept only because/.test(e.textContent)));
    await scrollPage((await pageY(line.asElement())) - 200);
    mark("scrolled to options");
    await wait(3800);
    await shot("b11-options");
    const approves = [];
    for (const h of await page.$$("button")) if ((await h.evaluate((e) => e.textContent.trim())) === "Approve and use") approves.push(h);
    console.log("approve buttons:", approves.length);
    await click(approves[1], 600);
    mark("option approved");
    console.log("approved:", (await until(/\d of \d layouts pass/, 8000)) ? (await page.evaluate(() => document.body.innerText.match(/\d of \d layouts pass/)[0])) : "check!");
    await wait(900);
    await scrollPage(Math.max(0, (await pageY(await page.$("#agent-tx"))) - 560));
    mark("canvas");
    await wait(3400);
    await shot("b11-approved");
  });
}

/* ---------- #12 API v1 "tx": one transaction hash in, the burn as an on-brand SVG out ---------- */
// The terminal is drawn as a page on lumeo.technology; the request in it is real (the command from the tech note, with
// format post-16x9), and the lines under it are the x-lumeo headers of that real answer, in the order curl prints them.
if (want("b12-terminal")) {
  await page.goto(base + "/docs", { waitUntil: "load" });
  const body = { tx: BURN_TX, format: "post-16x9", kit: "midnight" };
  const cmd = `curl -s ${base}/api/v1/layouts -H "content-type: application/json" -H "accept: image/svg+xml" -d '${JSON.stringify(body)}' -D - -o burn.svg | grep -i "^x-lumeo"`;
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#0b0a0a}
    #t{box-sizing:border-box;height:100%;padding:56px 64px;color:#f4f1ea;font:26px/1.55 "JetBrains Mono",ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-all}
    .p{color:#3ddc97}.hl{color:#3ddc97;font-weight:700}.dim{color:#8a847c}.c{display:inline-block;width:.6em;background:#f4f1ea;animation:b 1s steps(1) infinite}@keyframes b{50%{opacity:0}}
  </style></head><body><div id="t"></div></body></html>`);
  const show = (html) => page.evaluate((h) => { document.getElementById("t").innerHTML = h; }, html);
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  await glide(1500, 800, 1);
  await record("b12-terminal", async () => {
    const t0 = Date.now();
    const mark = (s) => console.log("mark", ((Date.now() - t0) / 1000 + 0.4).toFixed(1), "s", s);
    const prompt = '<span class="p">$</span> ';
    await show(prompt + '<span class="c">&nbsp;</span>');
    await wait(500);
    for (let i = 1; i <= cmd.length; i += 4) { await show(prompt + esc(cmd.slice(0, i)) + '<span class="c">&nbsp;</span>'); await wait(16); }
    let shown = prompt + esc(cmd);
    await show(shown);
    mark("typed");
    await wait(500);
    const res = await page.evaluate(async (base, body) => {
      const r = await fetch(base + "/api/v1/layouts", { method: "POST", headers: { "content-type": "application/json", accept: "image/svg+xml" }, body: JSON.stringify(body) });
      window.__svg = await r.text();
      const h = (n) => r.headers.get(n);
      return { status: r.status, version: h("x-lumeo-api-version"), event: h("x-lumeo-event"), layout: h("x-lumeo-layout") };
    }, base, body);
    console.log("api:", JSON.stringify(res));
    const [kind, amount, txh] = res.event.split(" ");
    shown += `\nx-lumeo-api-version: ${esc(res.version)}\nx-lumeo-event: <span class="hl">${esc(kind)} ${esc(amount)}</span> ${esc(txh)}\nx-lumeo-layout: ${esc(res.layout)}\n\n${prompt}`;
    await show(shown + '<span class="c">&nbsp;</span>');
    mark("answer");
    await wait(2600);
    for (let i = 1; i <= "open burn.svg".length; i++) { await show(shown + esc("open burn.svg".slice(0, i)) + '<span class="c">&nbsp;</span>'); await wait(45); }
    await wait(600);
    await page.evaluate(() => { location.href = URL.createObjectURL(new Blob([window.__svg], { type: "image/svg+xml" })); });
    mark("svg");
    await wait(1200);
    await page.evaluate(() => document.fonts?.ready);
    await wait(3200);
    await shot("b12-svg");
  });
}

/* ---------- #12, square cut for X: the same real request in a 1:1 terminal, then the square visual it returns ---------- */
if (want("b12-square")) {
  await page.setViewport({ width: 1080, height: 1080, deviceScaleFactor: 1 });
  await page.goto(base + "/docs", { waitUntil: "load" });
  const body = { tx: BURN_TX, format: "square", kit: "midnight" };
  const cmd = `curl -s ${base}/api/v1/layouts -H "content-type: application/json" -H "accept: image/svg+xml" -d '${JSON.stringify(body)}' -D - -o burn.svg | grep -i "^x-lumeo"`;
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#0b0a0a}
    #t{box-sizing:border-box;height:100%;padding:58px 52px;color:#f4f1ea;font:32px/1.5 "JetBrains Mono",ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-all}
    .p{color:#3ddc97}.hl{color:#3ddc97;font-weight:700}.c{display:inline-block;width:.6em;background:#f4f1ea;animation:b 1s steps(1) infinite}@keyframes b{50%{opacity:0}}
  </style></head><body><div id="t"></div></body></html>`);
  const show = (html) => page.evaluate((h) => { document.getElementById("t").innerHTML = h; }, html);
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  await glide(1020, 1020, 1);
  await record("b12-square", async () => {
    const t0 = Date.now();
    const mark = (s) => console.log("mark", ((Date.now() - t0) / 1000 + 0.4).toFixed(1), "s", s);
    const prompt = '<span class="p">$</span> ';
    await show(prompt + '<span class="c">&nbsp;</span>');
    await wait(400);
    for (let i = 1; i <= cmd.length; i += 4) { await show(prompt + esc(cmd.slice(0, i)) + '<span class="c">&nbsp;</span>'); await wait(16); }
    let shown = prompt + esc(cmd);
    await show(shown);
    mark("typed");
    await wait(400);
    const res = await page.evaluate(async (base, body) => {
      const r = await fetch(base + "/api/v1/layouts", { method: "POST", headers: { "content-type": "application/json", accept: "image/svg+xml" }, body: JSON.stringify(body) });
      window.__svg = await r.text();
      const h = (n) => r.headers.get(n);
      return { status: r.status, version: h("x-lumeo-api-version"), event: h("x-lumeo-event"), layout: h("x-lumeo-layout") };
    }, base, body);
    console.log("api:", JSON.stringify(res));
    const [kind, amount, txh] = res.event.split(" ");
    shown += `\nx-lumeo-api-version: ${esc(res.version)}\nx-lumeo-event: <span class="hl">${esc(kind)} ${esc(amount)}</span> ${esc(txh)}\nx-lumeo-layout: ${esc(res.layout)}\n\n${prompt}`;
    await show(shown + '<span class="c">&nbsp;</span>');
    mark("answer");
    await wait(2400);
    for (let i = 1; i <= "open burn.svg".length; i++) { await show(shown + esc("open burn.svg".slice(0, i)) + '<span class="c">&nbsp;</span>'); await wait(45); }
    await wait(500);
    // burn.svg opened directly as a document (its logo and fonts load that way); 1080 x 1080, the window's size.
    await page.evaluate(() => { location.href = URL.createObjectURL(new Blob([window.__svg], { type: "image/svg+xml" })); });
    mark("svg");
    await wait(1200);
    await page.evaluate(() => document.fonts?.ready);
    await wait(3600);
    await shot("b12-square-svg");
  }, "1080:1080");
  await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });
}

/* ---------- #13 proof links and the open playground: /try with the example, then the proof page in a clean browser ---------- */
// The token's contract address shows on /try ("Token") and on the proof page; the series never shows a contract
// address, so any element whose own text is that address is hidden (visibility: hidden). Nothing else changes.
if (want("b13-try") || want("b13-proof")) {
  await page.evaluateOnNewDocument(() => {
    const hide = () => {
      for (const e of document.querySelectorAll("span,a,div,code,p")) {
        if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden";
      }
    };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
    addEventListener("DOMContentLoaded", hide);
  });
}
const PROOF_URL = `${base}/p/${BURN_TX}`;
let b13png = null, b13receipt = null;
if (want("b13-try")) {
  for (const f of fs.readdirSync(downloads)) if (/^lumeo-burn-|receipt/.test(f)) fs.rmSync(path.join(downloads, f));
  await page.goto(base + "/try", { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await wait(1500);
  await glide(1000, 560, 1);
  await record("b13-try", async () => {
    const t0 = Date.now();
    const mark = (s) => console.log("mark", ((Date.now() - t0) / 1000 + 0.4).toFixed(1), "s", s);
    await wait(1600);
    await scrollPage(330);
    await clickText("Try an example", 200, "button");
    mark("example clicked");
    console.log("read:", await until(/WHAT THE CHAIN SAYS|What the chain says/, 30000));
    mark("chain read");
    await wait(2800);
    await shot("b13-chain");
    for (const k of ["Paper", "Neon", "Midnight"]) { await clickText(k, 1700, "button"); mark(k); }
    await clickText("Download PNG", 2400, "button");
    mark("downloaded");
    await shot("b13-receipt");
    await clickText("Save", 1600, "button");
    mark("receipt saved");
    await wait(800);
  });
  const files = fs.readdirSync(downloads);
  b13png = files.find((f) => /^lumeo-burn-.*\.png$/.test(f));
  b13receipt = files.find((f) => /\.json$/.test(f));
  console.log("downloads:", files);
}
if (want("b13-proof")) {
  // A clean browser state: no cookies, no storage, and headless Chrome has no wallet extension.
  const c = await page.createCDPSession();
  await c.send("Network.clearBrowserCookies");
  await c.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
  await c.detach();
  await page.goto(PROOF_URL, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await wait(1500);
  await glide(1100, 640, 1);
  const files = fs.readdirSync(downloads);
  b13png ??= files.find((f) => /^lumeo-burn-.*\.png$/.test(f));
  b13receipt ??= files.find((f) => /\.json$/.test(f));
  await record("b13-proof", async () => {
    const t0 = Date.now();
    const mark = (s) => console.log("mark", ((Date.now() - t0) / 1000 + 0.4).toFixed(1), "s", s);
    await wait(3400);
    mark("top held");
    await shot("b13-proof-top");
    await scrollPage(380);
    mark("scrolled");
    await wait(1400);
    const drop = await page.$('input[type=file][aria-label="Check a file against this transaction"]');
    const zone = await drop.evaluateHandle((e) => e.closest("label") ?? e.parentElement);
    const zb = await zone.asElement().boundingBox();
    await glide(zb.x + zb.width / 2, zb.y + zb.height / 2);
    await wait(300);
    if (b13png && b13receipt) await drop.uploadFile(path.join(downloads, b13png), path.join(downloads, b13receipt));
    mark("files dropped");
    console.log("match:", await until(/matches the receipt/i, 15000));
    mark("match shown");
    await wait(3600);
    await shot("b13-proof-match");
  });
}

/* ---------- home page 3D hero (three.js ring of visuals) ---------- */
// The screencast paints about 10 frames a second while WebGL runs, too few for a turning ring. So the page's clock runs
// at a third of real time (performance.now, Date.now, rAF timestamps and CSS/Web animations), the pointer and scroll
// move three times slower, and the clip is played back at 3x: about 30 painted frames per second of page time.
// The contract-address chips (header and hero) are left out as before; any leftover text with the address is hidden.
const SLOW = 3;
if (want("hero")) {
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((S) => {
    const pn = performance.now.bind(performance), p0 = pn();
    performance.now = () => p0 + (pn() - p0) / S;
    const dn = Date.now, d0 = dn();
    Date.now = () => d0 + (dn() - d0) / S;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf(() => cb(performance.now()));
    const hide = () => { for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden"; };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  }, SLOW);
  await page.goto("about:blank");
  await page.evaluate(() => { document.body.style.background = "#0B0A0A"; });
  await glide(1500, 760, 1);
  const anim = await page.createCDPSession();
  await anim.send("Animation.enable");
  await record("hero", async () => {
    const t0 = Date.now();
    const mark = (s) => console.log("mark", ((Date.now() - t0) / 1000 / SLOW).toFixed(2), "s page time", s);
    await page.goto(base + "/", { waitUntil: "domcontentloaded" });
    await anim.send("Animation.setPlaybackRate", { playbackRate: 1 / SLOW });
    mark("loaded");
    await wait(7000 * SLOW);
    mark("intro held");
    // Gentle parallax: a slow loop around the headline.
    for (const [x, y] of [[1250, 640], [800, 700], [700, 420], [1150, 380]]) await glide(x, y, 70);
    mark("parallax");
    // Hover a card (Release notes, right of the headline) and hold the lift.
    await glide(1660, 590, 80);
    await wait(2200 * SLOW);
    mark("hovered");
    await glide(1400, 760, 50);
    // Scroll a little: the ring turns with the scroll, then back up.
    for (let y = 0; y <= 560; y += 8) { await page.evaluate((y) => window.scrollTo(0, y), y); await wait(40 * SLOW / 3); }
    await wait(1200 * SLOW);
    mark("scrolled");
    for (let y = 560; y >= 0; y -= 10) { await page.evaluate((y) => window.scrollTo(0, y), y); await wait(40 * SLOW / 3); }
    await wait(1800 * SLOW);
    mark("back at top");
  });
  await anim.detach();
}

/* ---------- Lumeo Design (/design): checks, Auto-fix, kit switch, every format, 3D video export ---------- */
if (want("design")) {
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.goto(base + "/design", { waitUntil: "networkidle2" });
  await page.evaluate(() => indexedDB.databases?.().then((ds) => ds.forEach((d) => indexedDB.deleteDatabase(d.name))));
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle2" });
  await page.evaluate(() => document.fonts.ready);
  await wait(2000);
  await glide(1000, 560, 1);
  const kit = async (name) => {
    const sel = await page.$('select[aria-label="Brand kit"]');
    const bb = await sel.boundingBox();
    await glide(bb.x + bb.width / 2, bb.y + bb.height / 2, 26);
    await page.mouse.down(); await wait(60); await page.mouse.up();
    const v = await page.evaluate((n) => [...document.querySelector('select[aria-label="Brand kit"]').options].find((o) => o.textContent.startsWith(n)).value, name);
    await page.select('select[aria-label="Brand kit"]', v);
  };
  await record("design", async () => {
    const t0 = Date.now();
    const mark = (s) => console.log("mark", ((Date.now() - t0) / 1000 + 0.4).toFixed(1), "s", s);
    await wait(1200);
    await glide(330, 200, 30); await page.mouse.down(); await wait(60); await page.mouse.up();
    mark("frame selected");
    await wait(1800);
    await glide(520, 690, 30); await wait(200);
    await page.mouse.down();
    for (let i = 1; i <= 45; i++) { await page.mouse.move(520 - i * 2.2, 690); await wait(16); }
    await page.mouse.up();
    mark("headline dragged out of the safe area");
    await wait(2200);
    await shot("design-fail");
    await clickText("Auto-fix", 200, "button");
    mark("auto-fix");
    await wait(2200);
    await kit("Neon"); mark("Neon"); await wait(1800);
    await kit("Paper"); mark("Paper"); await wait(1800);
    await kit("Lumeo sample"); mark("Lumeo sample"); await wait(1200);
    await glide(330, 200, 30); await page.mouse.down(); await wait(60); await page.mouse.up();
    await wait(500);
    await clickText("Lumeo", 500, "button");
    await clickText("Make this frame", 200, "button");
    mark("every format");
    await wait(3600);
    await shot("design-every");
    await glide(366, 381, 30); await page.mouse.down(); await wait(60); await page.mouse.up();
    await wait(600);
    await clickText("Export", 600, "button");
    await clickText("3D video", 200, "button");
    mark("3D video");
    await wait(9000);
    await shot("design-3d");
    mark("end");
  });
}

/* ---------- update 16: /check reads the figure on the image and catches a doctored one ---------- */
if (want("b16-check")) {
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => {
    const hide = () => { for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden"; };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  });
  const c = await page.createCDPSession();
  await c.send("Network.clearBrowserCookies");
  await c.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
  await c.detach();
  await page.goto(base + "/check", { waitUntil: "networkidle2" });
  await page.evaluate(() => document.fonts.ready);
  await wait(1500);
  await glide(1100, 640, 1);
  await record("b16-check", async () => {
    const t0 = Date.now();
    const mark = (s) => console.log("mark", ((Date.now() - t0) / 1000 + 0.4).toFixed(1), "s", s);
    await wait(2600);
    mark("headline held");
    await shot("b16-top");
    await clickText("Check a doctored one", 200, "button");
    mark("doctored clicked");
    console.log("caught:", await until(/but the chain says/, 60000));
    mark("red verdict");
    await wait(4500);
    await shot("b16-red");
    await clickText("Check a real one", 200, "button");
    mark("real clicked");
    console.log("matches:", await until(/it matches the chain/, 60000));
    mark("green verdict");
    await wait(3800);
    await shot("b16-green");
  });
}

/* ---------- updates 17-19: kit library, brand audit, captions and alt text ---------- */
// The header and footer carry the contract address; recordings never show it (the end card does), so any element
// whose own text is that address is hidden (visibility: hidden). Nothing else changes.
if (want("b18-kits") || want("b17-audit") || want("b19-captions")) {
  await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });
  await page.evaluateOnNewDocument(() => {
    const hide = () => { for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden"; };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  });
}
const clean = async (route) => {
  const c = await page.createCDPSession();
  await c.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
  await c.detach();
  await page.goto(base + route, { waitUntil: "load", timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  await wait(1500);
};
/** Opens the kit switcher and picks a kit card by its name (cards read "5/5Neon"). */
const pickKit = async (name) => {
  await clickText("Brand kit:", 900, "button");
  const h = await page.evaluateHandle((k) => [...document.querySelectorAll("button,[role=option]")].filter((e) => /^\S*\d\/\d/.test(e.textContent.trim()) && e.textContent.includes(k) && e.getBoundingClientRect().width > 0).sort((a, b) => a.textContent.length - b.textContent.length)[0], name);
  await click(h.asElement(), 300);
};
const stamp = () => { const t0 = Date.now(); return (s) => console.log("mark", ((Date.now() - t0) / 1000 + 0.4).toFixed(1), "s", s); };

if (want("b18-kits")) {
  await clean("/studio");
  await page.evaluate(() => { const e = document.querySelector("button[aria-label^=\"Brand kit:\"]"); window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 330 }); });
  await wait(600);
  await glide(900, 500, 1);
  await record("b18-kits", async () => {
    const mark = stamp();
    await wait(1200);
    for (const k of ["Midnight", "Neon", "Paper"]) { await clickText(`Add the ${k} kit`, 200, "button"); mark(`added ${k}`); await wait(1500); }
    await shot("b18-added");
    await clickText("Brand kit:", 200, "button");
    mark("library open");
    await wait(2800);
    await shot("b18-library");
    const h = await page.evaluateHandle((k) => [...document.querySelectorAll("button,[role=option]")].filter((e) => /^\S*\d\/\d/.test(e.textContent.trim()) && e.textContent.includes(k) && e.getBoundingClientRect().width > 0).sort((a, b) => a.textContent.length - b.textContent.length)[0], "Neon");
    await click(h.asElement(), 200);
    mark("Neon");
    await wait(2400);
    await shot("b18-neon");
    await pickKit("Lumeo sample"); mark("Lumeo sample"); await wait(2400);
    await shot("b18-sample");
  });
}

if (want("b17-audit")) {
  await clean("/audit");
  await glide(1000, 300, 1);
  await record("b17-audit", async () => {
    const mark = stamp();
    await wait(1800);
    await pickKit("Midnight");
    mark("Midnight");
    await wait(900);
    await clickText("Audit two examples", 200, "button");
    mark("audit clicked");
    console.log("scored:", await until(/of 2 on brand/, 60000));
    mark("scored");
    await wait(1200);
    await page.evaluate(() => window.scrollBy({ top: 420, behavior: "smooth" }));
    await wait(3200);
    await shot("b17-results");
    await page.evaluate(() => window.scrollBy({ top: 360, behavior: "smooth" }));
    await wait(3200);
    await shot("b17-reasons");
    mark("reasons");
    await clickText("Fix it in", 200, "a,button");
    mark("fix clicked");
    await wait(6000);
    await shot("b17-fixed");
    mark("end");
  });
}

if (want("b19-captions")) {
  await clean("/studio");
  await glide(900, 500, 1);
  console.log("captions button:", await until(/Write 3 captions/, 30000));
  await wait(1500);
  const w = await byText("Write 3 captions", "button");
  await w.evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 150 }));
  await wait(800);
  await record("b19-captions", async () => {
    const mark = stamp();
    await wait(1400);
    await clickText("Write 3 captions", 200, "button");
    mark("write clicked");
    console.log("written:", await until(/THE NEWS/, 60000));
    mark("captions");
    await wait(4500);
    await shot("b19-captions");
    mark("end");
  });
}

/* ---------- updates 20 and 23: Preview on X, Verified by Lumeo badge (draft: tune with a probe once deployed) ---------- */
if (want("b20-studio") || want("b20-warn") || want("b23-badge") || want("b23-site")) {
  await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });
  await page.evaluateOnNewDocument(() => {
    const hide = () => { for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden"; };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  });
}
/** A control inside one region (aria-label of a section, radiogroup or tablist) whose text starts with `t`. */
const within = async (region, t, scope = "button,[role=radio],[role=tab]") => {
  const h = await page.evaluateHandle((region, t, scope) => {
    for (const r of document.querySelectorAll(`[aria-label="${region}"]`))
      for (const e of r.querySelectorAll(scope)) if (e.getBoundingClientRect().width && e.textContent.trim().startsWith(t)) return e;
    return null;
  }, region, t, scope);
  if (!h.asElement()) throw new Error(`no "${t}" in ${region}`);
  return h.asElement();
};
const PROOF_TX = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";

if (want("b20-studio")) {
  await clean("/studio");
  await glide(800, 300, 1);
  await record("b20-studio", async () => {
    const mark = stamp();
    await wait(800);
    await typeInto("#sentence", "Weekend update: v2 is live with 3 new formats", 40);
    mark("typed");
    await wait(1500);
    await smoothTo(await page.$('section[aria-label="Preview on X"]'), 120);
    mark("preview");
    await wait(2200);
    await shot("b20-dark");
    await click(await within("Theme", "Light"), 200); mark("light"); await wait(2000);
    await shot("b20-light");
    await click(await within("Theme", "Dark"), 200); mark("dark"); await wait(1200);
    // The format tiles sit far above the preview at this size, so the format is switched without scrolling away
    // (the section's chip names each format).
    const fmt = (n) => page.evaluate((n) => [...document.querySelectorAll("button[aria-pressed]")].find((e) => e.textContent.trim().startsWith(n)).click(), n);
    await fmt("Story"); mark("story"); await wait(2200);
    await click(await within("View", "Whole image"), 200); mark("whole"); await wait(2400);
    await shot("b20-story");
    await click(await within("View", "Feed"), 200);
    await fmt("Link preview"); mark("link"); await wait(2400);
    await shot("b20-link");
    await fmt("X banner"); mark("banner"); await wait(2400);
    await shot("b20-banner");
    mark("end");
  });
}

// /design opens on a Post image frame whose supporting line sits where X draws the ALT label: the preview names it,
// the line is moved right, and the preview clears.
if (want("b20-warn")) {
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await clean("/design");
  await wait(2500);
  await glide(900, 560, 1);
  await record("b20-warn", async () => {
    const mark = stamp();
    await wait(1000);
    await glide(330, 200, 30); await page.mouse.down(); await wait(60); await page.mouse.up();
    await wait(700);
    await clickText("Export", 900, "button,[role=tab]");
    const big = 'button[aria-label="Open a larger preview"]';
    await click(big, 200); mark("large");
    await wait(4200);
    await shot("b20-warn");
    await page.keyboard.press("Escape"); mark("closed"); await wait(900);
    await glide(500, 830, 30); await wait(200);
    await page.mouse.down();
    for (let i = 1; i <= 40; i++) { await page.mouse.move(500 + i * 3.5, 830); await wait(16); }
    await page.mouse.up(); mark("moved");
    await wait(1500);
    await click(big, 200); mark("large again");
    await wait(3600);
    await shot("b20-clear");
    mark("end");
  });
}

if (want("b23-badge")) {
  await clean(`/p/${PROOF_TX}`);
  const h2 = await page.evaluateHandle(() => [...document.querySelectorAll("h2")].find((e) => e.textContent.includes("Put the proof on your site")));
  await h2.evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 84 }));
  await wait(800);
  await glide(900, 500, 1);
  await record("b23-badge", async () => {
    const mark = stamp();
    await wait(1600);
    await click(await within("Badge theme", "Light"), 200); mark("light"); await wait(1400);
    await click(await within("Badge theme", "Dark"), 200); mark("dark"); await wait(1000);
    for (const t of ["Image", "Markdown", "HTML"]) { await click(await within("Snippet", t), 200); mark(t); await wait(1500); }
    await clickText("Copy", 200, "button"); mark("copied"); await wait(1800);
    await shot("b23-badge");
    mark("end");
  });
}

if (want("b23-site")) {
  // A plain page standing in for "your site": the HTML snippet from /p is pasted into its footer. Nothing here names a
  // real project, and the page is a data: URL, so no address shows (and the pointer script still runs on it).
  await clean(`/p/${PROOF_TX}`);
  await click(await within("Snippet", "HTML"), 200);
  const snippet = await page.evaluate(() => {
    const h = [...document.querySelectorAll("h2")].find((e) => e.textContent.includes("Put the proof on your site"));
    const box = h.closest("section") ?? h.parentElement.parentElement;
    return (box.querySelector("pre,code,textarea")?.textContent ?? "").trim();
  });
  if (!snippet.startsWith("<a")) throw new Error("no HTML snippet: " + snippet.slice(0, 80));
  await page.goto("data:text/html;charset=utf-8," + encodeURIComponent(`<!doctype html><html><body style="margin:0;background:#f6f5f2;font:16px/1.5 system-ui,Segoe UI,sans-serif;color:#1c1b19">
    <header style="padding:28px 64px;display:flex;justify-content:space-between;align-items:center"><b style="font-size:22px">Your project</b><span style="color:#77736c">Docs&nbsp;&nbsp;&nbsp;Blog&nbsp;&nbsp;&nbsp;Contact</span></header>
    <main style="padding:90px 64px 40px;max-width:860px"><h1 style="font-size:58px;line-height:1.05;margin:0 0 22px">Weekend update: v2 is live.</h1>
    <p style="font-size:21px;color:#55524c;margin:0">Three new formats, out today.</p></main>
    <footer style="position:absolute;left:0;right:0;bottom:0;padding:34px 64px;border-top:1px solid #e3e0da;display:flex;align-items:center;gap:28px">
      <span style="color:#77736c">© Your project</span><div id="slot" style="min-height:44px"></div></footer></body></html>`));
  await wait(600);
  await glide(800, 450, 1);
  await record("b23-site", async () => {
    const mark = stamp();
    await wait(1400);
    await page.evaluate((s) => { const d = document.getElementById("slot"); d.style.transition = "opacity .5s"; d.style.opacity = "0"; d.innerHTML = s; requestAnimationFrame(() => (d.style.opacity = "1")); }, snippet);
    mark("pasted");
    await wait(1800);
    const a = await page.$("#slot a");
    const { bb } = await box(a);
    await glide(bb.x + bb.width / 2, bb.y + bb.height / 2, 30);
    mark("hover");
    await wait(2200);
    await shot("b23-site");
    await page.mouse.down(); await wait(60); await page.mouse.up();
    mark("clicked");
    await wait(1200);
    mark("end");
  });
}

/* ---------- thread: 21 content calendar, 24 languages, 22 chart from the chain ---------- */
const THREAD = ["b21-week", "b24-lang", "b22-chart", "b22-page"];
if (THREAD.some(want)) {
  await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });
  // The analytics beacon sometimes hangs from here and holds the load event for a minute; nothing on the page uses it.
  const net = await page.createCDPSession();
  await net.send("Network.enable");
  await net.send("Network.setBlockedURLs", { urls: ["*cloudflareinsights.com*"] });
  await page.evaluateOnNewDocument(() => {
    const hide = () => { for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden"; };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  });
}
/** A button or tab whose whole text is `t` (the Design tabs "Lumeo" and "Export" share their first word with others). */
const exact = async (t) => {
  const h = await page.evaluateHandle((t) => [...document.querySelectorAll("button,[role=tab]")].find((e) => e.getBoundingClientRect().width && e.textContent.trim() === t), t);
  if (!h.asElement()) throw new Error(`no "${t}"`);
  return h.asElement();
};
const designReady = () => page.waitForFunction(() => [...document.querySelectorAll("button,[role=tab]")].some((e) => e.textContent.trim() === "Lumeo"), { timeout: 60000 });
const centerIn = async (h) => { await h.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "smooth" })); await wait(900); };

if (want("b21-week")) {
  await clean("/studio");
  await clickText("Batch", 600, "button,[role=radio]");
  await page.evaluate(() => { const e = document.querySelector("#batch"); window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 260 }); });
  await wait(800);
  await glide(800, 450, 1);
  await record("b21-week", async () => {
    const mark = stamp();
    await wait(900);
    await typeInto("#batch", "Version 2 is live\nThree new export formats\nOne kit per client\nCommunity call this Friday\nWhat shipped this week", 22);
    mark("typed");
    await wait(900);
    await clickText("Plan as a week in Design", 200, "button");
    mark("plan clicked");
    await designReady();
    await wait(2200);
    mark("planner");
    const sel = 'select[aria-label="Format for Wed 16 Dec"]';
    const { bb } = await box(sel);
    await glide(bb.x + bb.width / 2, bb.y + bb.height / 2, 24);
    await page.mouse.down(); await wait(60); await page.mouse.up();
    await page.select(sel, await page.evaluate((s) => [...document.querySelector(s).options].find((o) => /Story/.test(o.textContent)).value, sel));
    mark("Wed story");
    await wait(1400);
    await clickText("Lay out the week", 200, "button");
    mark("laid out");
    await wait(3600);
    await shot("b21-laid");
    await click(await exact("Export"), 600);
    const zip = await byText("Export the week", "button");
    await centerIn(zip);
    mark("week list");
    await wait(2200);
    await click(zip, 200);
    mark("zip");
    await wait(2600);
    await shot("b21-zip");
    console.log("downloads:", fs.readdirSync(downloads));
    mark("end");
  });
}

if (want("b24-lang")) {
  await clean("/design");
  await designReady();
  await wait(1500);
  await glide(800, 450, 1);
  await record("b24-lang", async () => {
    const mark = stamp();
    await wait(900);
    await glide(330, 200, 26); await page.mouse.down(); await wait(60); await page.mouse.up();
    await wait(600);
    await click(await exact("Lumeo"), 500);
    await centerIn(await byText("Translate with AI", "button"));
    mark("languages");
    await clickText("Portuguese", 300, "button");
    await clickText("German", 300, "button");
    mark("ID ES DE");
    await wait(600);
    await clickText("Translate with AI", 200, "button");
    mark("translate");
    await page.waitForFunction(() => { const v = [...document.querySelectorAll('input[aria-label*=" in "]')].map((e) => e.value); return v.length === 6 && v.every(Boolean); }, { timeout: 60000 });
    mark("translated");
    await wait(2400);
    await shot("b24-words");
    await clickText("Make 3 language frames", 200, "button");
    mark("made");
    await wait(2400);
    await shot("b24-results");
    await page.keyboard.down("Control"); await page.keyboard.press("0"); await page.keyboard.up("Control");
    mark("fit");
    await wait(3600);
    await shot("b24-column");
    mark("end");
  });
}

let chartUrl = null;
if (want("b22-chart")) {
  await clean("/design");
  await designReady();
  await wait(1500);
  await click(await exact("Lumeo"), 300);
  await page.evaluate(() => [...document.querySelectorAll("button")].find((e) => e.textContent.trim() === "Try WETH").scrollIntoView({ block: "center" }));
  await wait(800);
  await glide(800, 450, 1);
  await record("b22-chart", async () => {
    const mark = stamp();
    await wait(1200);
    await clickText("Try WETH", 200, "button");
    mark("read");
    console.log("chart read:", await until(/Add as a/, 60000));
    mark("figure");
    await wait(2200);
    await shot("b22-read");
    await clickText("Add as a post image", 200, "button");
    mark("added");
    await wait(2600);
    await click(await exact("Export"), 600);
    await click('button[aria-label="Open a larger preview"]', 200);
    mark("large");
    await wait(4200);
    await shot("b22-card");
    mark("end");
  });
  // The card's QR link, from the design saved in this browser.
  chartUrl = await page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open("lumeo-design");
    r.onsuccess = () => {
      const db = r.result, names = [...db.objectStoreNames], found = [];
      let left = names.length;
      for (const n of names) {
        const q = db.transaction(n).objectStore(n).getAll();
        q.onsuccess = () => { const m = JSON.stringify(q.result).match(/\/chart\?t=0x[0-9a-f]{40}&a=\d+&b=\d+&n=\d+&m=[a-z]+/); if (m) found.push(m[0]); if (!--left) res(found[0] ?? null); };
      }
    };
  }));
  console.log("chart link:", chartUrl);
}

if (want("b22-page") && chartUrl) {
  // The page reads every block again in the browser (about a minute); the clip starts once the figure is in.
  await page.goto(base + chartUrl, { waitUntil: "load", timeout: 90000 });
  await page.waitForFunction(() => /Exact total/.test(document.body.innerText) && /\d+\s*$/m.test(document.body.innerText), { timeout: 180000 });
  await until(/Bar\s+Blocks/, 120000);
  await wait(1500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await glide(1000, 500, 1);
  await record("b22-page", async () => {
    const mark = stamp();
    await wait(2600);
    await shot("b22-page-top");
    await page.evaluate(() => window.scrollBy({ top: 520, behavior: "smooth" }));
    mark("table");
    await wait(3600);
    await shot("b22-page-table");
    mark("end");
  });
}

await b.close();
