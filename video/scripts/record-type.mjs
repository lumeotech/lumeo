// Records the takes of the brand type film (BrandTypeFilm.tsx) on /type: a real Chrome on the GPU (the letters are
// WebGL), a drawn pointer, the DevTools screencast resampled to 30 fps at 2x. The fonts the film is set in are the
// files the page saved. Clips and fonts go to <out dir> (public/type/, not committed), and so does windows.png, a
// screenshot of Windows' own font viewer with the saved file open. Crops, timings and the few outlines the film turns
// into 3D or cuts through go to ../src/type-takes.json; the opening's letter is Arial's, read from this machine.
// Usage: node record-type.mjs <playwright-core dir> <chrome exe> <ffmpeg exe> <out dir> [only: write|kits|slide|save|shapes] [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, only = "", base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
const want = (n) => !only || only.split(",").includes(n);
fs.mkdirSync(path.join(out, "fonts"), { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/type-takes.json", import.meta.url));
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

/** A page at /type in its own fresh profile, with the contract address hidden (the end card shows it). */
async function open(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20_000);
  await page.addInitScript(dress);
  await page.goto(`${base}/type`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await page.getByRole("button", { name: "Download the font" }).and(page.locator(":enabled")).waitFor({ timeout: 60_000 });
  await wait(4500); // the five samples fade in
  const ca = await page.evaluate(() => { const at = (e) => /0x[0-9a-f]{4}/i.test(e.textContent ?? ""); const chip = [...document.querySelectorAll("header *")].filter((e) => !e.children.length && at(e)); for (const e of chip) (e.closest("button,a,div") ?? e).parentElement.style.visibility = "hidden"; return /0x[0-9a-fA-F]{40}/.exec(document.querySelector("header").outerHTML)?.[0] ?? null; });
  if (ca) saved.ca = ca;
  return { ctx, page };
}
const pick = async (page, name) => { await page.getByRole("button", { name: /^Brand kit:/ }).first().click(); await wait(500); await page.locator(`button[title="${name}"]`).first().click(); await wait(2600); };
const words = async (page, text) => { await page.getByPlaceholder("Type your own words").fill(text); await wait(900); };
const box = (loc) => loc.boundingBox();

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
/** Presses "Download the font" and keeps the file under a plain name. */
async function keep(page, name, press = (b) => b.click()) {
  const got = page.waitForEvent("download", { timeout: 30_000 });
  await press(page.getByRole("button", { name: "Download the font" }));
  const d = await got, to = path.join(out, "fonts", `${name}.otf`);
  await d.saveAs(to);
  console.log(d.suggestedFilename(), "→", to, fs.statSync(to).size);
  return d.suggestedFilename();
}
const drag = async (page, slider, from, to, ms) => {
  const b = await box(slider), x = (k) => b.x + 8 + (b.width - 16) * k, y = b.y + b.height / 2;
  await page.mouse.move(x(from), y, { steps: 12 }); await page.mouse.down();
  const t0 = Date.now();
  for (;;) { const t = Math.min(1, (Date.now() - t0) / ms), k = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2; await page.mouse.move(x(from + (to - from) * k), y); if (t >= 1) break; await wait(16); }
  await page.mouse.up();
};

const main = [];
// 1. Type words, the font writes them; then why it looks like that.
if (want("write")) main.push(async () => {
  const s = await open(1280, 1160), { page } = s, input = page.getByPlaceholder("Type your own words");
  await input.click(); await page.mouse.move(560, 300, { steps: 4 }); await wait(500);
  await keep(page, "lumeo");
  await wait(5000); // the message about the file goes away
  await input.click(); await page.mouse.move(560, 300, { steps: 4 });
  const canvas = await box(page.locator("main canvas")), why = await box(page.getByRole("heading", { name: "Why it starts like this" }).locator(".."));
  await record(s, "write", async (mark) => {
    await wait(300); mark("type");
    for (const ch of "Say hello") { await page.keyboard.type(ch); await wait(105); }
    mark("typed");
    await page.mouse.move(canvas.x + canvas.width * 0.2, canvas.y + 90, { steps: 20 }); await page.mouse.move(canvas.x + canvas.width * 0.8, canvas.y + 120, { steps: 70 });
    await wait(1500);
  }, { canvas, why });
  await s.ctx.close();
});
// 2. Four kits, four fonts: the post alone, with the light going over it.
const KITS = [["Signal", "Ship it"], ["Neon", "Play loud"], ["Sunset", "Golden hour"], ["Ocean", "Stay cool"]];
if (want("kits")) main.push(async () => {
  const s = await open(1000, 760), { page } = s;
  for (const [kit, text] of KITS) {
    await page.evaluate(() => scrollTo(0, 0));
    await pick(page, kit); await words(page, text);
    const id = kit.toLowerCase();
    await keep(page, id);
    const reasons = await page.getByRole("heading", { name: "Why it starts like this" }).locator("..").locator("li").allTextContents();
    await wait(4800);
    await page.evaluate(() => document.querySelector("main canvas").scrollIntoView({ block: "end" })); await wait(400);
    const canvas = await box(page.locator("main canvas"));
    await page.evaluate(() => { document.getElementById("__demo_cursor").style.display = "none"; document.querySelector("main canvas ~ img").style.visibility = "hidden"; }); // the film shows the logo larger, below the post
    await page.mouse.move(canvas.x + 60, canvas.y + 60);
    await record(s, id, async () => { await page.mouse.move(canvas.x + canvas.width - 80, canvas.y + 200, { steps: 110 }); await wait(700); }, { canvas, reasons, text });
    await page.evaluate(() => { document.getElementById("__demo_cursor").style.display = ""; document.querySelector("main canvas ~ img").style.visibility = ""; });
  }
  await s.ctx.close();
});
// 3. Two sliders, then a name and the file.
if (want("slide") || want("save")) main.push(async () => {
  const s = await open(1280, 1160), { page } = s, slider = (n) => page.getByRole("slider", { name: new RegExp(`^${n}`) });
  const canvas = await box(page.locator("main canvas"));
  await words(page, "Bolder");
  await drag(page, slider("Weight"), 0.36, 0, 300); await wait(600);
  await record(s, "bolder", async (mark) => { await wait(300); mark("from"); await drag(page, slider("Weight"), 0, 0.655, 1700); mark("to"); await wait(700); }, { canvas });
  await words(page, "Wider");
  await drag(page, slider("Width"), 0.4, 0, 300); await wait(600);
  await record(s, "wider", async (mark) => { await wait(300); mark("from"); await drag(page, slider("Width"), 0, 1, 1700); mark("to"); await wait(700); }, { canvas });
  await drag(page, slider("Width"), 1, 0.5, 500);
  await words(page, "Lumeo"); await wait(500);
  const field = page.getByLabel("Name your font"), form = await box(page.locator("form").filter({ has: field }));
  await field.click(); await page.keyboard.press("Control+A"); await wait(300);
  let file = "";
  await record(s, "save", async (mark) => {
    await wait(200); mark("type");
    for (const ch of "Lumeo Loud") { await page.keyboard.type(ch); await wait(70); }
    await wait(150);
    file = await keep(page, "loud", async (b) => { const r = await box(b); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps: 18 }); await wait(80); mark("press"); await page.mouse.down(); await wait(70); await page.mouse.up(); });
    mark("file"); await wait(2200);
  }, { canvas, form });
  saved.takes.save.name = file;
  await s.ctx.close();
});
// 4. The letters the film needs as shapes, read back from the saved files; `at` is the middle of the thickest spot and `r` its radius.
if (want("shapes")) main.push(async () => {
  const { parse } = await import(new URL("../../node_modules/opentype.js/dist/opentype.mjs", import.meta.url).href);
  const read = (file) => { const b = fs.readFileSync(file); return parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  const shape = (font, ch) => {
    const k = 1000 / font.unitsPerEm, g = font.charToGlyph(ch), n = (v) => Math.round(v * k * 10) / 10, dots = [];
    let x = 0, y = 0;
    const cmds = g.path.commands.map((c) => c.type === "Q" ? { type: "C", x1: x + (2 / 3) * (c.x1 - x), y1: y + (2 / 3) * (c.y1 - y), x2: c.x + (2 / 3) * (c.x1 - c.x), y2: c.y + (2 / 3) * (c.y1 - c.y), x: (x = c.x), y: (y = c.y) } : (c.type !== "Z" && ((x = c.x), (y = c.y)), c));
    const rings = []; let ring;
    for (const c of cmds) {
      if (c.type === "M") rings.push((ring = [[c.x * k, c.y * k]]));
      if (c.type === "L" || c.type === "C") { const [a, b] = ring.at(-1), q = c.type === "L" ? [a + (c.x * k - a) / 3, b + (c.y * k - b) / 3, a + ((c.x * k - a) * 2) / 3, b + ((c.y * k - b) * 2) / 3] : [c.x1 * k, c.y1 * k, c.x2 * k, c.y2 * k]; for (let i = 1; i <= 24; i++) { const t = i / 24, u = 1 - t; ring.push([u ** 3 * a + 3 * u * u * t * q[0] + 3 * u * t * t * q[2] + t ** 3 * c.x * k, u ** 3 * b + 3 * u * u * t * q[1] + 3 * u * t * t * q[3] + t ** 3 * c.y * k]); } }
    }
    for (const r of rings) dots.push(...r);
    const xs = dots.map((p) => p[0]), ys = dots.map((p) => p[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    let best = { r: 0, at: [0, 0] };
    for (let px = box[0]; px < box[2]; px += 6) for (let py = box[1]; py < box[3]; py += 6) {
      let turns = 0;
      for (const r of rings) for (let i = 0; i < r.length; i++) { const [ax, ay] = r[i], [bx, by] = r[(i + 1) % r.length]; if (ay > py !== by > py && px < ax + ((py - ay) / (by - ay)) * (bx - ax)) turns += by > ay ? 1 : -1; }
      if (!turns) continue;
      const d = Math.min(...dots.map(([a, b]) => Math.hypot(a - px, b - py)));
      if (d > best.r) best = { r: d, at: [Math.round(px), Math.round(py)] };
    }
    return { adv: n(g.advanceWidth), box: box.map(Math.round), at: best.at, r: Math.round(best.r), cmds: cmds.map((c) => c.type === "Z" ? ["Z"] : c.type === "C" ? ["C", n(c.x1), n(c.y1), n(c.x2), n(c.y2), n(c.x), n(c.y)] : [c.type, n(c.x), n(c.y)]) };
  };
  const need = { loud: "Lumeogt", lumeo: "yB", signal: "S", neon: "N", sunset: "G", ocean: "O" };
  saved.shapes = Object.fromEntries(Object.entries(need).map(([f, chars]) => { const font = read(path.join(out, "fonts", `${f}.otf`)); return [f, Object.fromEntries([...chars].map((c) => [c, shape(font, c)]))]; }));
  fs.writeFileSync(path.join(out, "everyone.json"), JSON.stringify(shape(read("C:/Windows/Fonts/arialbd.ttf"), "a")));
  for (const [f, set] of Object.entries(saved.shapes)) console.log(f, Object.entries(set).map(([c, s]) => `${c}: r ${s.r}`).join(", "));
});
try { for (const job of main) { await job(); fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n"); } } catch (e) { console.error(e.message); process.exitCode = 1; }
console.log("CA on the live site:", saved.ca);
await browser.close();
