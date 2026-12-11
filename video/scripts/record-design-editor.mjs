// Records the clips and the two stills for the "Lumeo Design, rebuilt" video on the live site, the same way as the
// update recorders: a real browser at 1600 x 900 (x1.2), a visible pointer, the DevTools screencast resampled to 30 fps
// and written at 1920 x 1080. Keys pressed show as a small pill, since a keyboard cannot be seen.
// A fresh visitor opens /design (the starter Post image in the Lumeo sample kit), selects the headline on the canvas,
// measures with Alt, turns it with Shift (the checks drop), undo by name, the command menu (every X format
// from one frame), a number field dragged, the right-click menu, the shortcut sheet and zooming over the frames.
// Prints the time of each step, which src/DesignEditorPro.tsx cuts its sections at.
// Needs playwright-core and Edge. Usage: node record-design-editor.mjs <ffmpeg exe> <out dir> <stills dir> [base url]
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [ffmpeg, out, stills, base = "https://lumeo.technology"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stills, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", args: ["--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2 });
const page = await ctx.newPage();

await page.addInitScript(() => {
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
    // The keys, as a pill over the canvas.
    const k = document.createElement("div");
    Object.assign(k.style, { position: "fixed", right: "300px", bottom: "92px", zIndex: "2147483645", pointerEvents: "none", padding: "9px 16px", borderRadius: "10px", background: "rgba(20,19,18,.92)", border: "1px solid rgba(255,255,255,.16)", color: "#fff", font: "600 20px ui-monospace, Consolas, monospace", letterSpacing: ".02em", opacity: "0", transition: "opacity .18s ease-out", boxShadow: "0 10px 30px rgba(0,0,0,.45)" });
    document.documentElement.appendChild(k);
    let hide = 0;
    const names = { " ": "Space", Escape: "Esc", ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Control: "Ctrl" };
    addEventListener("keydown", (e) => {
      if (e.repeat) return;
      const mods = [e.ctrlKey && "Ctrl", e.shiftKey && "Shift", e.altKey && "Alt"].filter(Boolean);
      const key = names[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
      // Typing into a field is shown as it is typed, not key by key.
      if (!mods.length && e.key.length === 1 && e.target.closest?.("input,textarea")) return;
      const label = ["Control", "Shift", "Alt"].includes(e.key) ? mods.join(" ") : [...mods, key].join(" ");
      k.textContent = label;
      k.style.opacity = "1";
      clearTimeout(hide);
      hide = setTimeout(() => { k.style.opacity = "0"; }, 1300);
    }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
  const css = 'div:has(> span > [aria-label="Copy contract address"]),div:has(> span > [aria-label="Contract address not published yet"]){display:none !important} nextjs-portal{display:none !important}';
  const add = () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); };
  if (document.head) add(); else addEventListener("DOMContentLoaded", add);
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let mouse = { x: 800, y: 450 };
async function glide(x, y, steps = 26) { await page.mouse.move(x, y, { steps }); mouse = { x, y }; }
async function click(x, y, opts = {}) { await glide(x, y, opts.steps ?? 26); await wait(120); await page.mouse.down(opts); await wait(60); await page.mouse.up(opts); }
async function key(combo, after = 500) { await page.keyboard.press(combo); await wait(after); }

// Where a canvas point is on screen, from the editor's own fit (a frame fitted with a 64 px margin, at most 100%).
async function fitMap(r) {
  const c = await page.locator("[data-canvas]").boundingBox();
  const zoom = Math.min(1, (c.width - 128) / r.w, (c.height - 128) / r.h);
  const vx = (c.width - r.w * zoom) / 2 - r.x * zoom, vy = (c.height - r.h * zoom) / 2 - r.y * zoom;
  return (x, y) => ({ x: c.x + vx + x * zoom, y: c.y + vy + y * zoom });
}
/** A layer's box in canvas units, read from the X, Y, W, H fields once it is selected in the layers panel. */
async function boxOf(name) {
  await page.getByRole("treeitem", { name: new RegExp(`^${name}`) }).first().click();
  await wait(200);
  const v = await page.locator('aside[aria-label="Properties"] input').evaluateAll((els) => els.slice(0, 4).map((e) => +e.value));
  return { x: v[0], y: v[1], w: v[2], h: v[3] };
}

const marks = [];
let t0 = 0;
const mark = (name) => { const t = +((Date.now() - t0) / 1000).toFixed(2); marks.push([name, t]); console.log(`mark ${t.toFixed(2)} ${name}`); };

async function record(name, run) {
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null);
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const start = Date.now() / 1000;
  t0 = Date.now();
  await wait(400);
  try { await run(); } finally {
    await wait(700);
    await cdp.send("Page.stopScreencast");
    await cdp.detach();
  }
  const end = Date.now() / 1000;
  const dir = path.join(out, `${name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const count = Math.round((end - start) * 30);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const t = start + i / 30;
    while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
    fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64"));
  }
  const mp4 = path.join(out, `${name}.mp4`);
  execFileSync(ffmpeg, ["-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", mp4]);
  console.log("clip", mp4, `${(count / 30).toFixed(1)} s from ${frames.length} painted frames`);
}
const still = async (file) => { await page.screenshot({ path: path.join(stills, file), type: "jpeg", quality: 92 }); console.log("still", file); };

// A fresh visitor: no saved design, so the starter Post image opens.
await page.goto(`${base}/design`, { waitUntil: "networkidle", timeout: 120_000 });
await page.evaluate(async () => { localStorage.clear(); for (const d of (await indexedDB.databases?.()) ?? []) if (d.name) indexedDB.deleteDatabase(d.name); });
await page.goto(`${base}/design`, { waitUntil: "networkidle", timeout: 120_000 });
await page.waitForSelector("[data-canvas]");
await wait(3500);
// Positions, read before recording (selecting in the panel), then a clean start.
const head = await boxOf("Headline");
const sub = await boxOf("Supporting line");
await key("Escape", 100); await key("Escape", 100);
await key("Shift+1", 600);
const at = await fitMap({ x: 0, y: 0, w: 1600, h: 900 });
await glide(1380, 760, 4);
await wait(800);

await record("rd-editor", async () => {
  mark("start");
  await wait(900);
  // Select the headline on the canvas: handles, size, the rulers mark its edges.
  const hc = at(head.x + head.w * 0.35, head.y + head.h * 0.3);
  await click(hc.x, hc.y);
  await wait(1400);
  mark("measure");
  // Alt: red lines to the supporting line, then to the frame.
  await page.keyboard.down("Alt");
  const sc = at(sub.x + sub.w * 0.3, sub.y + sub.h / 2);
  await glide(sc.x, sc.y, 30);
  await wait(1800);
  await still("ude-open.jpg");
  const fc = at(1300, 450);
  await glide(fc.x, fc.y, 30);
  await wait(1500);
  await page.keyboard.up("Alt");
  await wait(400);
  mark("turn");
  // Turn it from just outside the top right corner, Shift for 15 degree steps: the checks catch it at once.
  const ne = at(head.x + head.w, head.y);
  await glide(ne.x + 10, ne.y - 10, 24);
  await wait(500);
  await page.mouse.down();
  await page.keyboard.down("Shift");
  const d0 = at(head.x + head.w + 40, head.y + 130);
  await glide(d0.x, d0.y, 40);
  await wait(200);
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await wait(2600);
  mark("undo");
  // Undo says what it undid, and the frame is back to six of six.
  await key("Control+z", 2600);
  mark("palette");
  await key("Control+k", 700);
  await page.keyboard.type("every format", { delay: 80 });
  await wait(900);
  await key("Enter", 2600);
  mark("zoom");
  await key("Shift+1", 1500);
  // Zoom in with the wheel over a frame, then back to all of them.
  const zc = await page.locator("[data-canvas]").boundingBox();
  await glide(zc.x + zc.width * 0.3, zc.y + zc.height * 0.45, 20);
  await page.keyboard.down("Control");
  for (let i = 0; i < 18; i++) { await page.mouse.wheel(0, -60); await wait(30); }
  await page.keyboard.up("Control");
  await wait(900);
  await key("Shift+1", 1500);
  mark("fields");
  // Back to the Post image's headline: drag the size field.
  await page.getByRole("treeitem", { name: /^Headline/ }).first().click();
  await wait(300);
  await key("Shift+2", 1400);
  const size = page.locator('aside[aria-label="Properties"] label').filter({ hasText: /^Size/ }).first();
  const sb = await size.boundingBox();
  await glide(sb.x + 14, sb.y + sb.height / 2, 24);
  await wait(300);
  await page.mouse.down();
  await glide(sb.x + 14 + 70, sb.y + sb.height / 2, 30);
  await wait(300);
  await glide(sb.x + 14 - 30, sb.y + sb.height / 2, 30);
  await page.mouse.up();
  await wait(1200);
  mark("menu");
  const mc = await page.locator("[data-canvas]").boundingBox();
  await click(mc.x + mc.width * 0.62, mc.y + mc.height * 0.55, { button: "right" });
  await wait(700);
  const png = page.getByRole("menuitem", { name: /Copy frame as PNG/ });
  const pb = await png.boundingBox();
  if (pb) await glide(pb.x + 60, pb.y + pb.height / 2, 30);
  await wait(1600);
  await key("Escape", 500);
  mark("shortcuts");
  await key("Shift+Slash", 2600);
  await key("Escape", 600);
  await key("Shift+1", 1600);
  mark("end");
});
await still("ude-end.jpg");
fs.writeFileSync(path.join(out, "rd-editor-marks.json"), JSON.stringify(Object.fromEntries(marks), null, 1));
await browser.close();
