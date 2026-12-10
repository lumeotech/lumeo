// Records the update 34 clips (languages, wider) and the two stills of its video, the same way as record-update35.mjs:
// a real browser, a visible pointer, the DevTools screencast resampled to 30 fps, 1920 x 1080. Runs against a local
// preview of the same code (next dev), since update 34 is not deployed yet; the video's badge says so. The words in
// each language are typed (the local preview has no AI key), exactly as a person would type them.
// Usage: node record-update34.mjs <chrome exe> <ffmpeg exe> <out dir> <stills dir> [base url]
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [exe, ffmpeg, out, stills, base = "http://localhost:3108"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stills, { recursive: true });
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--hide-scrollbars", "--window-size=1600,900", "--lang=en-US"] });
const page = await b.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });
const downloads = path.join(out, "downloads");
fs.mkdirSync(downloads, { recursive: true });
const browserCdp = await b.target().createCDPSession();
await browserCdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: path.resolve(downloads), eventsEnabled: true });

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
  // The header's contract-address chip and the dev-mode badge are left out of the picture; nothing else changes.
  const css = 'div:has(> span > [aria-label="Copy contract address"]),div:has(> span > [aria-label="Contract address not published yet"]){display:none !important} nextjs-portal{display:none !important}';
  const add = () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); };
  if (document.head) add(); else addEventListener("DOMContentLoaded", add);
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const glide = (x, y, steps = 24) => page.mouse.move(x, y, { steps });
async function at(h) {
  await h.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "smooth" }));
  await wait(700);
  const bb = await h.boundingBox();
  return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
}
async function press(h, pause = 300) {
  const c = await at(h);
  await glide(c.x, c.y);
  await wait(120);
  await page.mouse.down(); await wait(60); await page.mouse.up();
  await wait(pause);
}
/** The first visible button whose text (or aria-label) starts with `t`. */
async function button(t) {
  for (const h of await page.$$("button")) {
    const ok = await h.evaluate((e, t) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && [e.getAttribute("aria-label") ?? "", e.textContent.trim()].some((x) => x.startsWith(t));
    }, t);
    if (ok) return h;
  }
  throw new Error(`no visible button "${t}"`);
}
const pressText = async (t, pause) => press(await button(t), pause);
async function type(label, text, delay = 55) {
  const h = await page.waitForSelector(`input[aria-label="${label}"]`, { visible: true });
  await press(h, 120);
  await page.keyboard.type(text, { delay });
  await wait(250);
}

async function record(name, run) {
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
const still = async (file) => { await page.screenshot({ path: path.join(stills, file), type: "jpeg", quality: 92 }); console.log("still", file); };

async function fresh(route) {
  await page.goto(`${base}${route}`, { waitUntil: "networkidle2", timeout: 120_000 });
  await page.evaluate(async () => { localStorage.clear(); for (const d of (await indexedDB.databases?.()) ?? []) if (d.name) indexedDB.deleteDatabase(d.name); });
  await page.goto(`${base}${route}`, { waitUntil: "networkidle2", timeout: 120_000 });
  await page.evaluate(() => document.fonts.ready);
  await wait(1500);
}

/* ---------- Studio: the post in five languages, in one step, one ZIP ---------- */
const STUDIO = [
  ["Spanish", "Novedades del fin de semana", "v2 ya está aquí"],
  ["Japanese", "週末のアップデート", "v2 が公開されました"],
  ["Arabic", "تحديث نهاية الأسبوع", "الإصدار v2 متاح الآن"],
  ["Thai", "อัปเดตสุดสัปดาห์", "v2 มาแล้ว"],
  ["Hindi", "सप्ताहांत अपडेट", "v2 आ गया"],
];
await fresh("/studio");
await record("b34-studio", async () => {
  await glide(1100, 300);
  await wait(800);
  await pressText("Languages", 700);
  await pressText("Thai", 250);
  await pressText("Hindi", 500);
  for (const [lang, head, sup] of STUDIO) {
    await type(`Headline in ${lang}`, head, lang === "Spanish" ? 40 : 90);
    await type(`Supporting line in ${lang}`, sup, 35);
  }
  // The five versions, each checked: pass over them, then download all of them at once.
  const thumbs = await page.$$('svg[aria-label$=" version"]');
  if (thumbs.length) await at(thumbs[0]);
  for (const t of thumbs) { const bb = await t.boundingBox(); await glide(bb.x + bb.width / 2, bb.y + bb.height / 2, 16); await wait(650); }
  await wait(800);
  await pressText("Download every language", 3500);
});
await still("u34-open.jpg");

/* ---------- Design: a frame in four scripts, then every language as a ZIP ---------- */
const DESIGN = [
  ["Japanese", "ひとつのブランド。", "すべてのビジュアルに。"],
  ["Arabic", "علامة واحدة.", "لكل تصميم."],
  ["Thai", "แบรนด์เดียว", "ทุกภาพของคุณ"],
  ["Hindi", "एक ब्रांड।", "हर विज़ुअल के लिए।"],
];
await fresh("/design");
await record("b34-design", async () => {
  const frame = await page.waitForSelector("text/Post image", { visible: true });
  await press(frame, 500);
  await press(await page.waitForSelector('xpath///button[@role="tab" and normalize-space(.)="Lumeo"]', { visible: true }), 600);
  for (const t of ["Indonesian", "Spanish", "Portuguese"]) await pressText(t, 200);
  for (const t of ["Japanese", "Arabic", "Thai", "Hindi"]) await pressText(t, 250);
  for (const [lang, head, sup] of DESIGN) {
    await type(`Headline in ${lang}`, head, 80);
    await type(`Supporting line in ${lang}`, sup, 35);
  }
  await pressText("Make 4 language frames", 1500);
  await glide(760, 520, 30);
  await wait(3500);
  await pressText("Download every language", 4000);
});
await still("u34-end.jpg");

console.log("downloads", fs.readdirSync(downloads));
await b.close();
