// Records the takes of two films: Marble drop (RealMarblesFilm.tsx) and Hidden logo (RealHiddenFilm.tsx). A real Chrome on
// /marbles and /hidden with made-up kits, a drawn pointer and the DevTools screencast. Each take is 1920 x 1080 (a 1280 x
// 720 page at 1.5x); the site header, which carries the contract-address chip, is hidden and its strip cropped off. The
// page's clock runs at SLOW speed while it is filmed and the take is played back at full speed, so a busy machine still
// gives smooth motion. The files the pages save (the marble video, the pictures) are kept and used in the films as saved.
// Clips go to <out dir> (public/rec/real/, not committed); the frame each step happens on goes to
// ../src/real-marbles-hidden-takes.json.
// Usage: node record-real-marbles-hidden.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "http://localhost:3342"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const saved = {}, wait = (ms) => new Promise((r) => setTimeout(r, ms)), HEAD = 64, W = 1280, H = 720, DPR = 1.5, SLOW = 0.4;

const svg = (body) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${body}</svg>`).toString("base64")}`;
const kit = (id, name, colors, mark) => ({ id: `kit_${id}`, name, colors, useExtra: true, logo: { src: svg(mark), aspect: 1, name: `${id}.svg` }, display: "display", body: "text" });
// Pim: a P whose bowl holds a ball. Arlo: an A that is a doorway.
const PIM = kit("pim", "Pim", ["#F4F0E6", "#1F4FD8", "#14182B", "#FF7A1A"], '<path fill="#1F4FD8" fill-rule="evenodd" d="M38 22H112A62 62 0 0 1 112 146H78V182H38Z M112 54A30 30 0 1 0 112 114A30 30 0 1 0 112 54Z"/><circle cx="112" cy="84" r="19" fill="#FF7A1A"/>');
const ARLO = kit("arlo", "Arlo", ["#F7F5EF", "#FFD400", "#101014", "#101014"], '<path fill="#101014" fill-rule="evenodd" d="M74 24H126L186 178H126V140A26 26 0 0 0 74 140V178H14Z"/>');

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const dress = ([store, slow]) => {
  if (!location.protocol.startsWith("http")) return;
  if (store && !localStorage.getItem("lumeo.kits.v2")) localStorage.setItem("lumeo.kits.v2", store);
  try { Object.defineProperty(navigator, "canShare", { value: () => false }); } catch {}
  const now = performance.now.bind(performance), zero = now();
  performance.now = () => zero + (now() - zero) * slow;
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)", filter: "drop-shadow(0 2px 4px rgba(0,0,0,.5))" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
  };
  const hide = () => {
    for (let e = document.querySelector('a[aria-label="Lumeo home"]'); e && e !== document.body; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === "fixed" || p === "sticky") { e.style.setProperty("visibility", "hidden", "important"); break; }
    }
    for (const e of document.querySelectorAll("nextjs-portal")) e.style.setProperty("display", "none", "important");
  };
  new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => { mount(); hide(); }); else { mount(); hide(); }
};
async function open(own) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H + HEAD }, deviceScaleFactor: DPR, acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
  await ctx.addInitScript(dress, [own ? JSON.stringify({ kits: [own], activeId: own.id, doc: { text: "", formatId: "post-16x9", style: "glow" } }) : "", SLOW]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(120_000);
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  return { ctx, page };
}
const press = async (page, loc) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width * 0.6, b.y + b.height * 0.55, { steps: 60 }); await wait(250); await loc.click(); };
async function keep(page, loc, name) { const dl = page.waitForEvent("download", { timeout: 600_000 }); await loc.click(); await (await dl).saveAs(path.join(out, name)); return fs.statSync(path.join(out, name)).size; }

/** Films `run` into <name>.mp4 at the page's own speed: one second of the page's clock is one second of the take. */
async function record({ ctx, page }, name, run) {
  const cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, maxWidth: W * DPR, maxHeight: (H + HEAD) * DPR });
  await wait(500);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30 * SLOW); });
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast").catch(() => null); await cdp.detach().catch(() => null);
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30 * SLOW);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30 / SLOW) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${W * DPR}:${(H + HEAD) * DPR}:flags=lanczos,crop=${W * DPR}:${H * DPR}:0:${HEAD * DPR},format=yuv420p`, "-c:v", "libx264", "-crf", "12", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved[name] = { end: n, ...marks };
  console.log(name, frames.length, "frames for", n, JSON.stringify(marks));
}

try {
  {
    const s = await open(PIM), { page } = s, ready = () => page.getByText(/marbles, down in/).waitFor();
    await page.goto(`${base}/marbles?shape=wide&seed=4`, { timeout: 180_000 }); await ready(); await wait(29_000);
    const line = await page.getByText(/marbles, down in/).innerText();
    await page.mouse.move(700, 560);
    await record(s, "marbles-pour", async (mark) => {
      await wait(400);
      mark("press"); await press(page, page.getByRole("button", { name: "Replay" })); mark("pour");
      await wait(5600 / SLOW);
    });
    saved.marbles = { count: Number(/([\d,]+) marbles/.exec(line)[1].replace(",", "")), seconds: Number(/in (\d+) seconds/.exec(line)[1]), bytes: {} };
    saved.marbles.bytes.video = await keep(page, page.getByRole("button", { name: "Video" }), "marbles-wide.mp4");
    for (const shape of ["Wide", "Square", "Tall"]) {
      await page.getByRole("radio", { name: shape }).click(); await wait(500); await ready();
      saved.marbles.bytes[shape.toLowerCase()] = await keep(page, page.getByRole("button", { name: "Picture" }), `marbles-${shape.toLowerCase()}.png`);
    }
    await s.ctx.close();
  }
  {
    const s = await open(ARLO), { page } = s, ready = () => page.waitForFunction(() => document.querySelector("h1") && !document.querySelector("main [role=status]"));
    await page.goto(`${base}/hidden`); await ready(); await wait(1500);
    await page.getByRole("button", { name: "Copy the link" }).click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    saved.hidden = { png: await keep(page, page.getByRole("button", { name: "PNG" }), "hidden-wide.png"), link: link.length, named: /arlo/i.test(link) };
    await page.getByRole("button", { name: "Show me" }).scrollIntoViewIfNeeded(); await wait(4500);
    await page.mouse.move(700, 560);
    await record(s, "hidden-show", async (mark) => {
      await wait(1200);
      mark("press"); await press(page, page.getByRole("button", { name: "Show me" })); mark("slide");
      await wait(5200 / SLOW);
    });
    saved.hidden.status = await page.locator("[aria-live=polite]").first().innerText();
    // The link, opened by someone else: a fresh browser with none of the kit in it.
    const o = await open(null);
    await o.page.goto(link); await o.page.waitForFunction(() => document.querySelector("h1") && !document.querySelector("main [role=status]")); await wait(1500);
    saved.hidden.tells = (await o.page.content()).includes("Arlo");
    await o.page.mouse.move(300, 600);
    await record(o, "hidden-puzzle", async (mark) => { await wait(600); mark("look"); const b = await o.page.getByText("Two dots at the top").boundingBox(); await o.page.mouse.move(b.x + 60, b.y + 10, { steps: 90 }); await wait(7000); });
    await o.ctx.close(); await s.ctx.close();
  }
} finally {
  fs.writeFileSync(fileURLToPath(new URL("../src/real-marbles-hidden-takes.json", import.meta.url)), JSON.stringify(saved, null, 1) + "\n");
  await browser.close();
}
