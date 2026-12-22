// Records the talk-to-edit film's takes (TalkToEditFilm.tsx) on the live /design: a real Chrome on the GPU, a drawn pointer,
// the DevTools screencast resampled to 30 fps, 1920 x 1080 (a 1600 x 900 window at 1.2x). It works on the design /design
// opens with (Lumeo's sample kit, the Stack frame) and types each change in the voice box, the same path a spoken one takes.
// Writes <out>/<n>.mp4 per change and prints, per take, the second the typing ends and the strip answers.
// Usage: node record-talk-to-edit.mjs <playwright-core dir> <chrome exe> <ffmpeg exe> <out dir> [base url]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const [pw, exe, ffmpeg, out, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
export const SAID = [
  "make the headline bigger",
  "move the logo to the top right",
  "add a line that says launch on Friday",
  "move the logo to the bottom left",
  "make it a story",
  "add a button that says join now",
  "use our accent color on the button",
  "undo that",
];
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** The drawn pointer and its click ring; the contract address, if any text shows it, stays hidden. */
const dress = () => {
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)", filter: "drop-shadow(0 2px 4px rgba(0,0,0,.5))" });
    document.documentElement.append(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      Object.assign(r.style, { position: "fixed", left: `${e.clientX - 18}px`, top: `${e.clientY - 18}px`, width: "36px", height: "36px", borderRadius: "50%", border: "2px solid rgba(255,138,92,.9)", zIndex: "2147483646", pointerEvents: "none", transition: "transform .45s ease-out, opacity .45s ease-out" });
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; });
      setTimeout(() => r.remove(), 500);
    }, true);
  };
  const hide = () => { for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden"; };
  new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => { mount(); hide(); }); else { mount(); hide(); }
};

const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2 })).newPage();
page.setDefaultTimeout(30_000);
await page.addInitScript(dress);
await page.goto(`${base}/design`, { waitUntil: "load", timeout: 180_000 });
await wait(6000);
await page.getByRole("button", { name: "Close panel" }).first().click().catch(() => null);
await wait(1200);
// The voice bar sits over the canvas's top right: zoom out around the frame's left edge so the whole frame stays clear of it
const zoom = page.getByText(/^\d+%$/).first();
const zoomOut = async (steps = 1) => {
  await page.mouse.move(175, 440, { steps });
  for (let i = 0; i < 20 && parseInt(await zoom.innerText()) > 50; i++) { await page.keyboard.down("Control"); await page.mouse.wheel(0, 20); await page.keyboard.up("Control"); await wait(120); }
  await wait(600);
};
await zoomOut();
await page.screenshot({ path: path.join(out, "start.jpg"), type: "jpeg", quality: 85 });

const box = page.locator("#vb-input");
const strip = page.getByRole("status").filter({ hasText: /HEARD/i });

/** Screencasts `run` into <name>.mp4 (30 fps); `mark(x)` inside prints the second at which something happens. */
async function record(name, run) {
  const cdp = await page.context().newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080 });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((x) => { marks[x] = +(Date.now() / 1000 - t0).toFixed(2); });
  await wait(300);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast"); await cdp.detach();
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-g", "30", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(JSON.stringify({ name, secs: +(t1 - t0).toFixed(2), ...marks }));
}

const b0 = await box.boundingBox();
await page.mouse.move(1150, 620);
const takes = [];
for (const [i, said] of SAID.entries()) {
  await record(String(i + 1), async (mark) => {
    const b = await box.boundingBox();
    await page.mouse.move(b.x + 120, b.y + b.height / 2, { steps: 18 }); await wait(120);
    await page.mouse.down(); await page.mouse.up(); await wait(250);
    await box.fill("");
    await page.keyboard.type(said, { delay: 38 }); mark("typed");
    await page.keyboard.press("Enter"); mark("sent");
    await strip.first().waitFor({ state: "visible" }).catch(() => null);
    await wait(150); mark("answered");
    // a new line refits the view to show it; on the post, zoom back out so the frame stays clear of the bar
    if (i < 4) { await wait(900); if (parseInt(await zoom.innerText()) > 50) { await zoomOut(16); mark("zoomed out"); } }
    await page.mouse.move(1150, 620, { steps: 14 });
    await wait(1700);
  });
  takes.push({ said, answer: (await strip.first().innerText().catch(() => "")).replace(/\s+/g, " ") });
  await page.screenshot({ path: path.join(out, `${i + 1}.jpg`), type: "jpeg", quality: 85 });
}
fs.writeFileSync(path.join(out, "answers.json"), JSON.stringify(takes, null, 1));
console.log(JSON.stringify(takes, null, 1));
await browser.close();
