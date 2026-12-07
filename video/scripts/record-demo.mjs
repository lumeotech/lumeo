// Records real demo clips of Lumeo Studio: a real browser drives the real studio (no mock-ups), with a visible pointer
// and typing. Each clip is saved as MP4 (H.264, 30 fps, 1920 × 1080).
// Usage: node record-demo.mjs <chrome exe> <ffmpeg exe> <out dir> <orbit logo svg> [base url] [clip names, comma-separated]
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [exe, ffmpeg, out, logoFile, base = "http://localhost:3107", only] = process.argv.slice(2);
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
  // Downloads are recorded, not saved.
  HTMLAnchorElement.prototype.click = function () { if (!this.download) location.href = this.href; };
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
async function record(name, run) {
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
  execFileSync(ffmpeg, ["-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", mp4]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("clip", mp4, `${(count / 30).toFixed(1)} s from ${frames.length} painted frames`);
}

/* ---------- setup: a clean studio ---------- */
await page.goto(base + "/studio", { waitUntil: "load" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await wait(1200);
await scrollTo("#kit-select", 215);
await glide(900, 500, 1);

/* ---------- 1. brand kit to first visuals ---------- */
await record("01-brand-kit", async () => {
  await clickText("New kit", 500);
  await typeInto('input[aria-label="Kit name"]', "Orbit", 70);
  const drop = await page.$('input[aria-label="Upload a logo (SVG or PNG)"]');
  const zone = await drop.evaluateHandle((e) => e.closest("label") ?? e.parentElement);
  const { bb } = await box(zone);
  await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await wait(300);
  await drop.uploadFile(logoFile);
  await wait(900);
  for (const [role, hex] of [["Background", "#0E1B3D"], ["Accent", "#3DDC97"], ["Text", "#F2F5FA"]]) await typeInto(`input[aria-label="${role} hex value"]`, hex, 55);
  await page.keyboard.press("Tab");
  await wait(500);
  await typeInto("#sentence", "Orbit 2.0 is live: sync is 40% faster", 42);
  await page.keyboard.press("Tab");
  await wait(900);
  for (const s of ["Mesh", "Horizon", "Orbit", "Mesh"]) await clickText(s, 900, "[role=radio]");
  const first = await page.$("#studio-canvas button[aria-pressed]");
  const f = await box(first);
  await glide(f.bb.x + f.bb.width * 0.6, f.bb.y + f.bb.height * 0.5);
  await wait(1200);
});

/* ---------- 2. formats, all formats, batch ---------- */
await record("02-formats-batch", async () => {
  for (const f of ["Story", "LinkedIn", "Square post"]) await clickText(f, 1300);
  await clickText("All formats", 1800);
  await page.evaluate(() => document.querySelector("#studio-canvas")?.scrollBy({ top: 500, behavior: "smooth" }));
  await wait(1400);
  await clickText("Post image", 300);
  await clickText("Batch", 600);
  await typeInto("#batch", "Orbit 2.0 is live: sync is 40% faster\nCommunity call this Friday\nNew: shared workspaces\nRoadmap for Q1 is out\nOffice hours every Tuesday", 18);
  await wait(1000);
  await clickText("Download ZIP", 2600);
});

/* ---------- 3. the editor ---------- */
await record("03-editor", async () => {
  await clickText("This format", 700);
  await clickText("Open in editor", 1200);
  await page.waitForSelector("[role=dialog]");
  await clickText("Headline", 600);
  // The selected layer's outline (transparent fill, orange stroke) is the drag target.
  const sel = await page.waitForSelector('[role=dialog] svg.touch-none rect[fill="transparent"][stroke="#ff6b35"]');
  const t = (await box(sel)).bb;
  await glide(t.x + t.width * 0.4, t.y + t.height * 0.5);
  await page.mouse.down();
  // Far enough down and right to leave the safe area, so a check fails and Auto-fix appears.
  await glide(t.x + t.width * 0.4 + 260, t.y + t.height * 0.5 + 170, 45);
  await page.mouse.up();
  await wait(1400);
  const fix = await byText("Auto-fix").catch(() => null);
  console.log("auto-fix shown:", !!fix);
  if (fix) await click(fix, 1600);
  await page.keyboard.press("g");
  await wait(900);
  await page.keyboard.press("g");
  // Draw a shape in a kit color: R, then drag on the canvas.
  const c = (await box("[role=dialog] svg.touch-none")).bb;
  await page.keyboard.press("r");
  await glide(c.x + c.width * 0.72, c.y + c.height * 0.12);
  await page.mouse.down();
  await glide(c.x + c.width * 0.9, c.y + c.height * 0.3, 30);
  await page.mouse.up();
  await wait(1500);
  await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control");
  await wait(1000);
  await page.keyboard.press("Escape");
  await wait(400);
  await clickText("Layouts", 900);
});

/* ---------- 4. short video export ---------- */
await record("04-video", async () => {
  await page.evaluate(() => getSelection()?.removeAllRanges());
  await scrollTo("#kit-select", 215);
  await clickText("Video", 2600, "[role=radio]");
  await clickText("Reveal", 2600, "[role=radio]");
  await clickText("Zoom", 2600, "[role=radio]");
  await clickText("Download video", 3200);
});

/* ---------- 5. the API ---------- */
await record("05-api", async () => {
  await page.goto(base + "/docs#api", { waitUntil: "load" });
  await wait(300);
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;background:#0b0a0a;color:#f4f1ea;font:15px/1.5 ui-monospace,Consolas,monospace;display:grid;grid-template-columns:560px 1fr;height:100vh}
    pre{margin:0;padding:28px;white-space:pre-wrap;background:#141211;border-right:1px solid #2a2523;height:100%;box-sizing:border-box}
    .k{color:#ff8a5c}.ok{color:#3ddc97}#out{padding:24px;display:grid;grid-template-columns:1fr 1fr;gap:16px;align-content:start;overflow:hidden}
    #out div{font-size:12px;color:#a29d95}#out img{width:100%;display:block;margin-top:6px;border-radius:10px;box-shadow:0 0 0 1px #2a2523}
    h1{grid-column:1/-1;margin:0 0 4px;font:600 13px ui-monospace;color:#a29d95}
  </style></head><body><pre id="req"></pre><section id="out"><h1 id="status">waiting for a request…</h1></section></body></html>`);
  const req = { text: "Orbit 2.0 is live: sync is 40% faster", format: "post-16x9", colors: ["#0E1B3D", "#3DDC97", "#F2F5FA"], style: "mesh" };
  const lines = `<span class="k">POST</span> ${base}/api/v1/layouts\ncontent-type: application/json\n\n${JSON.stringify(req, null, 2)}`;
  await glide(300, 300, 10);
  for (let i = 1; i <= lines.length; i += 3) {
    await page.evaluate((s) => { document.getElementById("req").innerHTML = s; }, lines.slice(0, i).replace(/<span class="k">POS?T?<\/span>?/, '<span class="k">POST</span>'));
    await wait(14);
  }
  await page.evaluate((s) => { document.getElementById("req").innerHTML = s; }, lines);
  await wait(500);
  await page.evaluate(async (base, req) => {
    const t0 = performance.now();
    const r = await fetch(base + "/api/v1/layouts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) });
    const j = await r.json();
    const ms = Math.round(performance.now() - t0);
    document.getElementById("status").innerHTML = `<span class="ok">${r.status} OK</span> · ${ms} ms · ${j.layouts.length} layouts · parsed figures: ${j.parsed.figures.join(", ")}`;
    for (const [i, l] of j.layouts.entries()) {
      await new Promise((ok) => setTimeout(ok, 450));
      const d = document.createElement("div");
      d.innerHTML = `${l.variant} · ${l.checks.filter((c) => c.pass).length}/6 checks <img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(l.svg)}">`;
      document.getElementById("out").appendChild(d);
    }
  }, base, req);
  await glide(1100, 380, 25);
  await wait(2500);
});

await b.close();
