// Shared by the "real feature" recorders (record-real-*.mjs): a real Chrome, the made-up Kestrow kit in the studio's
// storage, a drawn pointer, the header's CA chip hidden, and the DevTools screencast resampled to 30 fps.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs in the page before its own scripts: the kit (when `store` is given), the pointer, the hidden CA chip. */
export const dress = (store) => {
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
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
  const hide = () => { for (const e of document.querySelectorAll("header *")) if (!e.children.length && /^(CA|Incoming)$/.test(e.textContent?.trim() ?? "")) { const chip = e.closest("button,a,div")?.parentElement; if (chip) chip.style.visibility = "hidden"; } };
  new MutationObserver(hide).observe(document, { subtree: true, childList: true });
};

export async function open({ pw, exe, ffmpeg, out }) {
  const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
  const errors = [], takes = {};
  const watch = (page, tag) => { page.on("pageerror", (e) => errors.push(`${tag} PAGE ${e.message}`)); page.on("console", (m) => { if (m.type() === "error") errors.push(`${tag} CONSOLE ${m.text().slice(0, 200)}`); }); };
  const box = async (loc) => { const b = await loc.boundingBox(); return b && { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; };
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
    takes[name] = { ...marks, ...extra, width, height, end: n };
    console.log(name, (t1 - t0).toFixed(1), "s,", frames.length, "frames,", JSON.stringify(takes[name]));
  }
  /** A pointer glide and press on a locator, as a person would. */
  const hand = (page) => {
    const glide = async (loc, steps = 24) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); };
    const press = async (loc, steps = 24) => { await glide(loc, steps); await wait(120); await page.mouse.down(); await wait(70); await page.mouse.up(); };
    /** Eased scroll so `top` px of the page sits at the viewport's top. */
    const scroll = (top, n = 45) => page.evaluate(async ([to, n]) => { const from = scrollY; for (let i = 1; i <= n; i++) { scrollTo(0, from + ((to - from) * (1 - Math.cos((i / n) * Math.PI))) / 2); await new Promise((r) => setTimeout(r, 16)); } }, [top, n]);
    return { glide, press, scroll };
  };
  return { browser, errors, takes, watch, box, record, hand };
}
