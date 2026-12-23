// Records the takes of the "real product" films (Snap, Print, Link: RealFilms.tsx) on the live site: a real Chrome, a
// drawn pointer, the DevTools screencast resampled to 30 fps. Each take is 1920 x 1080 (a 1280 x 720 page at 1.5x). The
// site header, which carries the contract-address chip, is hidden and cropped off: the page is 64 px taller and its top
// 64 px are cut. The brand kit is made up (Halden: an H whose crossbar is a hairline, a footbridge between two towers),
// and so are the link targets (.example hosts). Clips go to <out dir> (public/rec/real/, not committed); the frame each
// step happens on goes to ../src/real-snap-print-link-takes.json.
// Snap is shot through Chrome's fake camera: [photo] is a .y4m of a CC0 sneaker photo with a handheld drift.
// Usage: node record-real-snap-print-link.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> <snap|print|link> [photo] [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, feature, photo, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/real-snap-print-link-takes.json", import.meta.url));
const saved = fs.existsSync(JSONFILE) ? JSON.parse(fs.readFileSync(JSONFILE, "utf8")) : {};
saved[feature] = {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HEAD = 64, W = 1280, H = 720, DPR = 1.5;

const BAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect x="38" y="28" width="40" height="144" rx="6" fill="#F2B84B"/><rect x="122" y="28" width="40" height="144" rx="6" fill="#F2B84B"/><rect x="76" y="97" width="48" height="4" fill="#F2B84B"/></svg>`;
export const HALDEN = { id: "kit_halden", name: "Halden", colors: ["#1B1430", "#F2B84B", "#F7F2E8", "#5EC6B8"], useExtra: true, logo: { src: `data:image/svg+xml;base64,${Buffer.from(BAR).toString("base64")}`, aspect: 1, name: "halden.svg" }, display: "display", body: "text" };
const STORE = JSON.stringify({ kits: [HALDEN], activeId: HALDEN.id, doc: { text: "", formatId: "post-16x9", style: "glow" } });

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", ...(feature === "snap" ? ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${path.resolve(photo)}`] : [])] });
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
  };
  new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => { mount(); hide(); }); else { mount(); hide(); }
};

const ctx = await browser.newContext({ viewport: { width: W, height: H + HEAD }, deviceScaleFactor: DPR, acceptDownloads: true });
await ctx.grantPermissions(["clipboard-read", "clipboard-write", ...(feature === "snap" ? ["camera"] : [])], { origin: base });
await ctx.addInitScript(dress, STORE);
const page = await ctx.newPage();
page.setDefaultTimeout(30_000);
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 200)); });
const uploads = [];
page.on("request", (r) => { const n = r.postDataBuffer()?.length ?? 0; if (n) uploads.push(`${r.method()} ${r.url().slice(0, 100)} ${n} bytes`); });

const glide = async (loc, steps = 24, fx = 0.5, fy = 0.5) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy, { steps }); };
const press = async (loc, steps = 24) => { await glide(loc, steps); await wait(140); await page.mouse.down(); await wait(70); await page.mouse.up(); };
/** Smoothly scrolls the page so `loc` sits `offset` px below the visible top (the header strip is cropped off). */
const scrollTo = async (loc, offset = 24, ms = 700) => {
  const to = await loc.evaluate((e, o) => e.getBoundingClientRect().top + scrollY - o, HEAD + offset);
  await page.evaluate(async ([to, ms]) => { const from = scrollY, n = Math.round(ms / 16); for (let i = 1; i <= n; i++) { scrollTo(0, from + ((to - from) * (1 - Math.cos((i / n) * Math.PI))) / 2); await new Promise((r) => setTimeout(r, 16)); } }, [to, ms]);
};

/** Screencasts `run` into <name>.mp4, cropping the header strip off. `mark` notes the frame something happens on. */
async function record(name, run, extra = {}) {
  const cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, maxWidth: W * DPR, maxHeight: (H + HEAD) * DPR });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(400);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast").catch(() => null); await cdp.detach().catch(() => null);
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${W * DPR}:${(H + HEAD) * DPR}:flags=lanczos,crop=${W * DPR}:${H * DPR}:0:${HEAD * DPR},format=yuv420p`, "-c:v", "libx264", "-crf", "12", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved[feature][name] = { end: n, ...marks, ...extra };
  console.log(name, (t1 - t0).toFixed(1), "s,", frames.length, "frames,", JSON.stringify(saved[feature][name]));
}

try {
  if (feature === "snap") {
    await page.goto(`${base}/snap`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
    await page.getByRole("button", { name: "Open the camera" }).waitFor({ timeout: 90_000 });
    await wait(2500);
    await page.mouse.move(900, 420, { steps: 2 });
    // 1. Point the camera at a sneaker and snap it: the kit is read in the page.
    await record("camera", async (mark) => {
      await wait(700);
      mark("scroll"); await scrollTo(page.getByRole("button", { name: "Open the camera" }), 460, 1100); await wait(300);
      mark("open"); await press(page.getByRole("button", { name: "Open the camera" }), 26);
      await page.getByRole("button", { name: "Snap", exact: true }).waitFor();
      await wait(2600);
      mark("snap"); await press(page.getByRole("button", { name: "Snap", exact: true }), 26);
      await page.getByText("The first post, in the new kit").waitFor({ timeout: 60_000 });
      mark("kit"); await wait(2200);
    });
    // what the page read, for the film's callouts
    saved.snap.read = await page.evaluate(() => {
      const sec = document.querySelector('section[aria-label="The kit from your photo"]');
      return { roles: [...sec.querySelectorAll("li")].map((li) => li.innerText.split("\n")), type: [...sec.querySelectorAll("h2")].map((h) => h.parentElement.innerText.slice(0, 300)) };
    });
    // 2. The kit: a made-up name, the colors and their contrast checks, the type pairing, the pattern.
    await record("kit", async (mark) => {
      await wait(500);
      const name = page.locator("#snap-name");
      mark("name"); await press(name, 22); await page.keyboard.press("Control+A"); await page.keyboard.type("Solvo", { delay: 90 }); await wait(500);
      mark("colors"); for (const r of ["Background", "Text", "Accent", "Fourth"]) { await glide(page.locator("section li", { hasText: r }).first(), 18, 0.35, 0.5); await wait(650); }
      mark("type"); await scrollTo(page.getByRole("heading", { name: "Type" }), 40, 900); await wait(1400);
      mark("pattern"); await scrollTo(page.getByRole("heading", { name: "Pattern" }), 40, 900); await glide(page.getByRole("heading", { name: "Pattern" }), 20, 0.5, 4); await wait(1800);
    });
    // 3. The first post in the new kit, saved with its pattern.
    await scrollTo(page.getByText("The first post, in the new kit"), 30, 10); await wait(700);
    await record("post", async (mark) => {
      await wait(600);
      mark("post"); await glide(page.locator('canvas[aria-label^="A first post"]'), 26, 0.3, 0.5); await wait(900);
      mark("save"); await scrollTo(page.getByRole("button", { name: /^Post, 1600/ }), 520, 800); await wait(300);
      const [d1] = await Promise.all([page.waitForEvent("download"), press(page.getByRole("button", { name: /^Post, 1600/ }), 22)]);
      await d1.saveAs(path.join(out, d1.suggestedFilename())); await wait(700);
      mark("pat"); const [d2] = await Promise.all([page.waitForEvent("download"), press(page.getByRole("button", { name: /^Pattern, 1080/ }), 20)]);
      await d2.saveAs(path.join(out, d2.suggestedFilename())); await wait(1400);
    });
  }
  if (feature === "print") {
    await page.goto(`${base}/print`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
    await page.getByText(/ × .* mm$/).first().waitFor({ timeout: 90_000 });
    // Room under the side panel, so the sticky 3D view never rides up at the foot of the page.
    await page.addStyleTag({ content: "main > div:last-child { padding-bottom: 420px !important; }" });
    await wait(2500);
    await page.mouse.move(700, 500, { steps: 2 });
    const canvas = page.locator("main canvas");
    // 1. The keychain: turn it by hand, then the checks: a line too thin to print, drawn on the model; thicken it.
    await record("thin", async (mark) => {
      await wait(500);
      await glide(canvas, 26, 0.62, 0.5); await wait(200);
      mark("drag"); await page.mouse.down();
      const b = await canvas.boundingBox();
      await page.mouse.move(b.x + b.width * 0.42, b.y + b.height * 0.54, { steps: 40 }); await page.mouse.up();
      await wait(700);
      mark("scroll"); await scrollTo(page.getByText("Before you print"), 120, 900);
      await wait(500);
      const warn = page.locator("main li", { hasText: "Logo lines at least" });
      mark("warn"); await glide(warn, 26, 0.3, 0.5); await wait(1600);
      mark("thicken"); await press(page.getByRole("button", { name: "Thicken the thin lines" }), 22);
      await wait(2200);
      mark("passes"); await glide(warn, 22, 0.3, 0.5); await wait(1200);
    });
    // 2. The four objects, each with its own sizes.
    await scrollTo(page.getByText("Object", { exact: true }), 16, 10); await wait(600);
    await record("objects", async (mark) => {
      await wait(400);
      for (const o of ["Coaster", "Desk sign", "Fridge magnet", "Keychain"]) { mark(o); await press(page.getByRole("radio", { name: o }), 18); await wait(1900); }
    });
    // 3. The files: a two-color 3MF and an STL, made in the browser, of the keychain with its lines thickened.
    await page.getByRole("button", { name: "Thicken the thin lines" }).click(); await wait(2000);
    await scrollTo(page.getByRole("button", { name: "3MF", exact: true }), 380, 10); await wait(600);
    await record("files", async (mark) => {
      await wait(500);
      mark("3mf");
      const [d1] = await Promise.all([page.waitForEvent("download"), press(page.getByRole("button", { name: "3MF", exact: true }), 24)]);
      await d1.saveAs(path.join(out, d1.suggestedFilename())); await wait(900);
      mark("stl");
      const [d2] = await Promise.all([page.waitForEvent("download"), press(page.getByRole("button", { name: "STL", exact: true }), 20)]);
      await d2.saveAs(path.join(out, d2.suggestedFilename())); await wait(1500);
    });
  }
  if (feature === "link") {
    await page.goto(`${base}/link`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
    await page.getByLabel("Link 1 address").waitFor({ timeout: 90_000 });
    await wait(2500);
    await page.mouse.move(900, 500, { steps: 2 });
    /** Scrolls the editor's own panel (it scrolls apart from the page) so `loc` sits near the panel's top. */
    const panelTo = async (loc, offset = 120, ms = 600) => loc.evaluate(async (e, [offset, ms]) => {
      let p = e.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
      if (!p) return;
      const from = p.scrollTop, to = from + e.getBoundingClientRect().top - p.getBoundingClientRect().top - offset, n = Math.round(ms / 16);
      for (let i = 1; i <= n; i++) { p.scrollTop = from + ((to - from) * (1 - Math.cos((i / n) * Math.PI))) / 2; await new Promise((r) => setTimeout(r, 16)); }
    }, [offset, ms]);
    const typeIn = async (loc, text, delay = 55) => { await press(loc, 18); await wait(150); await page.keyboard.type(text, { delay }); await wait(250); };
    const LINKS = [["halden.example", "Website"], ["docs.halden.example/start", "Read the docs"], ["halden.example/journal", "Journal"]];
    // 1. A page from the kit: one line, then three links, each with the address it opens under its button.
    await record("build", async (mark) => {
      await wait(500);
      mark("bio"); await typeIn(page.getByLabel("One line about it"), "Field notes from two towers");
      for (let i = 0; i < LINKS.length; i++) {
        if (i) { await panelTo(page.getByRole("button", { name: "Add a link" }), 330); mark(`add${i}`); await press(page.getByRole("button", { name: "Add a link" }), 18); await wait(300); }
        else await panelTo(page.getByLabel("Link 1 address"), 200);
        mark(`url${i}`); await typeIn(page.getByLabel(`Link ${i + 1} address`), LINKS[i][0], 45);
        mark(`words${i}`); await typeIn(page.getByLabel(`Link ${i + 1} button words`), LINKS[i][1], 50);
      }
      await wait(800);
    });
    // 2. Layout and pattern: the same links as a stack, cards and a poster.
    await panelTo(page.getByText("Layout", { exact: true }), 90, 10); await wait(500);
    await record("layouts", async (mark) => {
      await wait(400);
      for (const l of ["Card", "Poster"]) { mark(l); await press(page.getByRole("radio", { name: l }), 18); await wait(1500); }
      mark("tile"); await press(page.getByRole("radio", { name: "Logo tile" }), 18); await wait(1500);
      mark("Stack"); await press(page.getByRole("radio", { name: "Stack" }), 18); await wait(1300);
      mark("copy"); await press(page.getByRole("button", { name: /Copy the page's link/ }), 22); await wait(1600);
    });
    const href = await page.getByRole("link", { name: "Open it as a visitor" }).getAttribute("href");
    saved.link.href = href;
    // 3. The page from its link alone: a fresh browser with nothing stored, at a phone's size.
    const phone = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, isMobile: true, hasTouch: false });
    await phone.addInitScript(dress, "");
    const v = await phone.newPage();
    await v.goto(href, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
    await v.getByRole("heading", { name: "Halden" }).waitFor({ timeout: 60_000 });
    await wait(2000);
    saved.link.visitorStorage = await v.evaluate(() => Object.keys(localStorage));
    // where each button's address line sits on the page (CSS px), for the film's callouts
    saved.link.hosts = await v.evaluate(() => [...document.querySelectorAll("main a[href^='http']")].map((a) => {
      const s = [...a.querySelectorAll("span")].find((x) => !x.children.length && /halden\.example/.test(x.textContent)), r = (s ?? a).getBoundingClientRect();
      return { text: s?.textContent, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    }));
    await v.mouse.move(215, 300, { steps: 2 });
    const cdp = await phone.newCDPSession(v), frames = [];
    cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, maxWidth: 860, maxHeight: 1864 });
    await wait(400);
    const t0 = Date.now() / 1000, marks = {}, mark = (m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); };
    await wait(900);
    for (const [k, name] of [[0, "Website"], [1, "Read the docs"], [2, "Journal"]]) { const a = v.getByRole("link", { name: new RegExp(`^${name}`) }); const b = await a.boundingBox(); mark(`hover${k}`); await v.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.72, { steps: 22 }); await wait(1100); }
    await wait(800);
    const t1 = Date.now() / 1000;
    await cdp.send("Page.stopScreencast").catch(() => null);
    const dir = path.join(out, "visitor-frames"), n = Math.round((t1 - t0) * 30);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
    execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=860:1864:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "12", "-g", "15", path.join(out, "visitor.mp4")]);
    fs.rmSync(dir, { recursive: true, force: true });
    saved.link.visitor = { end: n, width: 860, height: 1864, ...marks };
    saved.link.buttons = await v.evaluate(() => [...document.querySelectorAll("main a[href^='http']")].map((a) => ({ href: a.href, rel: a.rel })));
    console.log("visitor", n, "frames", JSON.stringify(saved.link.visitor));
    await phone.close();
  }
} catch (e) { console.error(e); process.exitCode = 1; }
saved[feature].uploads = uploads;
fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n");
console.log("requests with a body:", uploads);
await browser.close();
