// Records the takes of the crew film (CrewFilm.tsx) on the live /crew, with the five drawn people of crew-faces.js:
// Kenji is filmed through the page's own camera (a canvas stream stands in for the webcam), the other four upload a
// selfie. A real Chrome on the GPU (the scenes are WebGL), a drawn pointer, the DevTools screencast resampled to 30 fps
// at 2x, the CA chip hidden. Clips, the raw selfies and every file the page saved go to <out dir> (public/crew/, not
// committed); timings and boxes go to ../src/crew-takes.json.
// Usage: node record-crew.mjs <playwright-core dir> <chrome exe> <ffmpeg exe> <out dir> [only: lead|join|files|wall] [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, only = "", base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
const want = (n) => !only || only.split(",").includes(n);
const FACES = fs.readFileSync(fileURLToPath(new URL("./crew-faces.js", import.meta.url)), "utf8");
const JSONFILE = fileURLToPath(new URL("../src/crew-takes.json", import.meta.url));
const saved = fs.existsSync(JSONFILE) ? JSON.parse(fs.readFileSync(JSONFILE, "utf8")) : { takes: {} };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const KIT = "Ocean", CREW = "Harbor crew";
fs.mkdirSync(path.join(out, "files"), { recursive: true });

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
/** In every page: the drawn pointer, the clipboard kept for us, and Kenji as the webcam. */
const dress = (faces) => {
  (0, eval)(faces); // eslint-disable-line no-eval -- global, so the page and our evaluate calls both see crewFaces
  window.__copied = "";
  try { Object.defineProperty(navigator, "canShare", { value: undefined }); } catch { /* a download then */ }
  try { Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__copied = t; } } }); } catch { /* kept as is */ }
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
    const { PEOPLE, draw } = crewFaces(), c = document.createElement("canvas"), t0 = performance.now();
    c.width = 1280; c.height = 720;
    const x = c.getContext("2d"), go = () => { draw(x, 1280, 720, PEOPLE[1], (performance.now() - t0) / 1000); requestAnimationFrame(go); };
    go();
    return c.captureStream(30);
  };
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

async function open(url, { width, height, phone = false }) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, acceptDownloads: true, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  await page.addInitScript(dress, FACES);
  await page.goto(url, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await page.locator("#crew-you").waitFor({ timeout: 90_000 });
  await wait(3500); // the scene and the fonts
  await page.evaluate(() => { const at = (e) => /0x[0-9a-f]{4}|Incoming/i.test(e.textContent ?? ""); for (const e of [...document.querySelectorAll("header *")].filter((e) => !e.children.length && at(e))) (e.closest("button,a,div") ?? e).parentElement.style.visibility = "hidden"; });
  if (phone) await page.evaluate(() => { document.getElementById("__demo_cursor").style.display = "none"; });
  return { ctx, page };
}
const box = (loc) => loc.boundingBox();
const point = async (page, loc, steps = 18) => { const r = await box(loc); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps }); };
const press = async (page, loc) => { await point(page, loc); await wait(90); await loc.click(); };
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function pickKit(page) { await page.getByRole("button", { name: /^Brand kit:/ }).first().click(); await wait(500); await page.locator(`button[title="${KIT}"]`).first().click(); await wait(3000); }
async function keep(page, name, file) {
  const got = page.waitForEvent("download", { timeout: 60_000 });
  await button(page, name).click();
  const d = await got, to = path.join(out, "files", file);
  await d.saveAs(to);
  console.log(d.suggestedFilename(), "→", file, fs.statSync(to).size);
  return to;
}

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

// The five raw selfies as the people's own cameras gave them (Kenji's as one webcam frame).
if (want("files")) {
  const s = await open(`${base}/crew`, { width: 1280, height: 900 });
  const shots = await s.page.evaluate(() => { const { PEOPLE, draw } = crewFaces(); return PEOPLE.map((p, i) => { const c = document.createElement("canvas"); [c.width, c.height] = i === 1 ? [1280, 720] : [1280, 960]; draw(c.getContext("2d"), c.width, c.height, p, 0); return c.toDataURL("image/png"); }); });
  shots.forEach((u, i) => fs.writeFileSync(path.join(out, `raw-${i}.png`), Buffer.from(u.split(",")[1], "base64")));
  saved.people = await s.page.evaluate(() => crewFaces().PEOPLE.map(({ name, role }) => ({ name, role })));
  await s.ctx.close();
}

// 1. The lead picks the kit, names the crew and copies the join link.
if (want("lead")) {
  const s = await open(`${base}/crew`, { width: 1280, height: 800 }), { page } = s;
  await page.mouse.move(900, 300);
  const start = await box(page.getByRole("heading", { name: "1. Start the crew" }).locator(".."));
  await record(s, "lead", async (mark) => {
    await wait(300);
    await point(page, page.getByRole("button", { name: /^Brand kit:/ }).first()); mark("kit");
    await page.getByRole("button", { name: /^Brand kit:/ }).first().click(); await wait(700);
    await point(page, page.locator(`button[title="${KIT}"]`).first(), 14); await page.locator(`button[title="${KIT}"]`).first().click(); mark("ocean");
    await wait(1400);
    const name = page.locator("#crew-name");
    await press(page, name); mark("type");
    for (const ch of CREW) { await page.keyboard.type(ch); await wait(70); }
    await wait(300);
    await press(page, button(page, "Copy the join link")); mark("copy");
    await wait(1800);
  }, { start });
  saved.join = await page.evaluate(() => window.__copied);
  console.log("join link:", saved.join);
  await s.ctx.close();
}

// 2. Kenji opens the link on his phone, in a dim room, and takes his photo.
if (want("join")) {
  const s = await open(saved.join, { width: 390, height: 844, phone: true }), { page } = s;
  await page.locator("#crew-you").fill("Kenji Sato"); await page.locator("#crew-role").fill("Engineering");
  await page.evaluate(() => { const c = document.querySelector("canvas[role=img]"); scrollTo(0, c.getBoundingClientRect().top + scrollY - 70); });
  await wait(800);
  const circle = await box(page.locator("canvas[role=img]").first());
  await record(s, "join", async (mark) => {
    await wait(500);
    await button(page, "Use the camera").tap(); mark("camera");
    await wait(2600);
    await page.evaluate(() => { const c = document.querySelector("canvas[role=img]"); scrollTo({ top: c.getBoundingClientRect().top + scrollY - 70 }); });
    await button(page, "Take it").tap(); mark("count");
    await wait(3000); mark("taken");
    await wait(1800);
  }, { circle });
  await keep(page, "Profile picture", "pfp-1.png");
  await s.ctx.close();
}

// 3. The other four upload a selfie and save their profile picture; Ava saves her X header too.
if (want("files")) {
  const s = await open(saved.join, { width: 1280, height: 900 }), { page } = s;
  for (const i of [0, 2, 3, 4]) {
    await page.locator('input[aria-label="Your photo (PNG, JPG or WebP)"]').setInputFiles(path.join(out, `raw-${i}.png`)); await wait(900);
    await page.locator("#crew-you").fill(saved.people[i].name); await page.locator("#crew-role").fill(saved.people[i].role); await wait(300);
    await keep(page, "Profile picture", `pfp-${i}.png`);
    if (i === 0) await keep(page, "X header", "header-ava.png");
  }
  await s.ctx.close();
}

// 4. The lead drops everyone's file on the team wall, then looks at the square one.
if (want("wall")) {
  const s = await open(`${base}/crew`, { width: 1280, height: 800 }), { page } = s;
  await pickKit(page);
  await page.locator("#crew-name").fill(CREW); await wait(400);
  await page.evaluate(() => { const h = [...document.querySelectorAll("h2")].find((e) => e.textContent.includes("The team wall")); scrollTo(0, h.getBoundingClientRect().top + scrollY - 90); });
  await page.mouse.move(700, 200); await wait(800);
  const wall = await box(page.locator('canvas[aria-label^="The team wall"]'));
  const files = (list) => list.map((i) => path.join(out, "files", `pfp-${i}.png`));
  const drop = async (list) => {
    const chooser = page.waitForEvent("filechooser");
    await press(page, button(page, "Add profile pictures"));
    await (await chooser).setFiles(files(list));
  };
  await record(s, "wall", async (mark) => {
    await wait(400); mark("first");
    await drop([0, 1]); await wait(1300);
    mark("rest"); await drop([2, 3, 4]); await wait(1800);
    await press(page, page.getByRole("radio", { name: "Square" })); mark("square"); await wait(1600);
    await press(page, page.getByRole("radio", { name: "Wide" })); mark("wide"); await wait(900);
  }, { wall });
  await page.locator("#crew-name").fill(CREW);
  await keep(page, "Team wall", "wall-wide.png");
  await keep(page, "Team X header", "header-team.png");
  await s.ctx.close();
}

fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n");
await browser.close();
