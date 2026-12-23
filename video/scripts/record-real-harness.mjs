// Shared helpers for verifying and recording lumeo.technology routes (follows video/scripts/record-cards.mjs).
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
export const FFMPEG = "D:/Projects/lumeo/video/node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe";
export const FFPROBE = "D:/Projects/lumeo/video/node_modules/@remotion/compositor-win32-x64-msvc/ffprobe.exe";
export const BASE = "https://lumeo.technology";

// The made-up demo kit: Halvo, an H whose crossbar climbs (one idea: rising).
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#FF5A36" d="M16 12h20v76H16zM64 12h20v76H64zM36 52 64 34v20L36 72z"/></svg>`;
export const KIT = {
  id: "kit_halvo", name: "Halvo", colors: ["#0E1116", "#FF5A36", "#F4F1EA", "#2EC4B6"], useExtra: true,
  logo: { src: `data:image/svg+xml;base64,${Buffer.from(MARK).toString("base64")}`, aspect: 1, name: "halvo.svg" },
  display: "display", body: "text",
};

export async function launch({ downloads, args = [], w = 1280, h = 720, scale = 1.5, storage = true } = {}) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars", `--window-size=${w},${h}`, ...args] });
  const page = await b.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: scale });
  const cdp = await page.createCDPSession();
  await cdp.send("Network.enable");
  await cdp.send("Network.setBlockedURLs", { urls: ["*cloudflareinsights.com*"] });
  if (downloads) {
    fs.mkdirSync(downloads, { recursive: true });
    await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: path.resolve(downloads), eventsEnabled: true });
  }
  if (storage) await page.evaluateOnNewDocument((kit) => {
    if (location.hostname !== "lumeo.technology") return;
    if (!localStorage.getItem("__seeded")) {
      localStorage.setItem("lumeo.kits.v2", JSON.stringify({ kits: [kit], activeId: kit.id, doc: { text: "", formatId: "post-16x9", style: "glow" } }));
      localStorage.setItem("__seeded", "1");
    }
  }, KIT);
  // Save files to disk instead of opening the OS share sheet.
  await page.evaluateOnNewDocument(() => { try { Object.defineProperty(navigator, "canShare", { value: () => false }); } catch {} });
  // Visible pointer and click ripple.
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
  // No contract address: hide the fixed site header (CA chip) and any element whose own text is the address.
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
  const glide = (x, y, steps = 22) => page.mouse.move(x, y, { steps });
  async function box(target) {
    const hd = typeof target === "string" ? await page.waitForSelector(target, { visible: true }) : target;
    await hd.evaluate((e) => e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" }));
    await wait(250);
    return { h: hd, bb: await hd.boundingBox() };
  }
  async function click(target, pause = 250) {
    const { bb } = await box(target);
    await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await wait(120);
    await page.mouse.down(); await wait(60); await page.mouse.up();
    await wait(pause);
  }
  async function byText(t, scope = "button,[role=radio],[role=tab],[role=option],[role=menuitem],label,a") {
    const hd = await page.evaluateHandle((t, scope) => [...document.querySelectorAll(scope)].find((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      return [e.getAttribute("aria-label") ?? "", e.textContent.trim()].some((x) => x.toLowerCase().startsWith(t.toLowerCase()));
    }), t, scope);
    if (!hd.asElement()) throw new Error(`no visible control "${t}"`);
    return hd.asElement();
  }
  const clickText = async (t, pause, scope) => click(await byText(t, scope), pause);
  async function typeInto(sel, text, delay = 70) {
    await click(sel, 100);
    await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace");
    await page.keyboard.type(text, { delay });
  }

  async function record(out, name, run) {
    const sc = await page.createCDPSession();
    const frames = [];
    sc.on("Page.screencastFrame", (f) => {
      frames.push({ t: f.metadata.timestamp, data: f.data });
      sc.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null);
    });
    await sc.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    const t0 = Date.now() / 1000;
    await wait(400);
    try { await run(); } finally {
      await wait(700);
      await sc.send("Page.stopScreencast");
      await sc.detach();
    }
    const t1 = Date.now() / 1000;
    const dir = path.join(out, `${name}-frames`);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const count = Math.round((t1 - t0) * 30);
    let j = 0;
    for (let i = 0; i < count; i++) {
      const t = t0 + i / 30;
      while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
      fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64"));
    }
    const mp4 = path.join(out, `${name}.mp4`);
    execFileSync(FFMPEG, ["-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-preset", "slow", "-movflags", "+faststart", mp4]);
    fs.rmSync(dir, { recursive: true, force: true });
    console.log("clip", mp4, `${(count / 30).toFixed(1)} s from ${frames.length} painted frames`);
  }

  async function waitFile(dir, re, ms = 120000) {
    const t = Date.now();
    while (Date.now() - t < ms) {
      const f = fs.readdirSync(dir).find((n) => re.test(n) && !n.endsWith(".crdownload"));
      if (f) { await wait(500); return path.join(dir, f); }
      await wait(300);
    }
    throw new Error(`no download matching ${re}`);
  }

  return { b, page, cdp, wait, glide, box, click, byText, clickText, typeInto, record, waitFile };
}

export function probe(file) {
  return execFileSync(FFPROBE, ["-v", "error", "-show_entries", "stream=codec_name,width,height,r_frame_rate,nb_frames:format=duration,size", "-of", "compact", file]).toString().trim();
}
export function frameAt(file, t, png) {
  execFileSync(FFMPEG, ["-v", "error", "-y", "-ss", String(t), "-i", file, "-frames:v", "1", png]);
}
