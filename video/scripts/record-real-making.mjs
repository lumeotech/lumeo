// Records the takes of the Making-of film (RealMakingFilm.tsx): a real design built by hand in /design with a made-up kit
// (Veer: a V whose right arm turns off like a road), its undone wrong turn included, then the Making-of dialog playing it.
// The film also uses the MP4 the page saves and the finished PNG. A drawn pointer, the DevTools screencast at 30 fps,
// 1920 x 1080 (a 1280 x 720 page at 1.5x). Clips go to <out dir> (public/rec/real/, not committed); the frame each step
// happens on goes to ../src/real-making-takes.json.
// Usage: node record-real-making.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "http://localhost:3344"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), W = 1280, H = 720, DPR = 1.5, saved = {};
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><path fill="#12492F" d="M14 40H60L92 118L112 68Q123 40 153 40H190V80H158Q149 80 145 89L112 166H72Z"/></svg>`;
const KIT = { id: "kit_veer", name: "Veer", colors: ["#F3F0E6", "#12492F", "#0E1512", "#D6F24B"], useExtra: true, logo: { src: `data:image/svg+xml;base64,${Buffer.from(MARK).toString("base64")}`, aspect: 1, name: "veer.svg" }, display: "display", body: "text" };
const STORE = JSON.stringify({ kits: [KIT], activeId: KIT.id, doc: { text: "", formatId: "post-16x9", style: "glow" } });

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, acceptDownloads: true });
await ctx.addInitScript((store) => {
  if (!location.protocol.startsWith("http")) return;
  if (!localStorage.getItem("lumeo.kits.v2")) localStorage.setItem("lumeo.kits.v2", store);
  const mount = () => {
    const st = document.createElement("style"); st.textContent = "nextjs-portal{display:none!important}"; document.documentElement.appendChild(st);
    const c = document.createElement("div");
    c.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
}, STORE);
const page = await ctx.newPage();
page.setDefaultTimeout(8_000);
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));

const glide = async (loc, steps = 24) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); };
const press = async (loc, steps = 24) => { await glide(loc, steps); await wait(120); await page.mouse.down(); await wait(60); await page.mouse.up(); };
async function record(name, run) {
  const cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, maxWidth: W * DPR, maxHeight: H * DPR });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(300);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast").catch(() => null); await cdp.detach().catch(() => null);
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "12", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved[name] = { end: n, ...marks };
  console.log(name, frames.length, "frames,", JSON.stringify(saved[name]));
}

try {
  await page.goto(`${base}/design`, { waitUntil: "networkidle", timeout: 180_000 }).catch(() => null);
  await page.getByRole("toolbar", { name: "Tools" }).waitFor({ timeout: 120_000 }); await wait(2500);
  await page.getByRole("button", { name: "Lumeo menu" }).click(); await page.getByRole("menuitem", { name: "New design" }).click(); await wait(600);
    await page.keyboard.press("Escape"); await page.keyboard.press("Shift+2"); await wait(600);
  // Where the frame stands on this window at "zoom to fit": 1600 units are 428 px from 460, 230.
  const z = 428 / 1600, at = (x, y) => [460 + x * z, 230 + y * z];
  const drag = async (p, q) => { await page.mouse.move(...at(...p), { steps: 4 }); await page.mouse.down(); await page.mouse.move(...at(...q), { steps: 8 }); await page.mouse.up(); await wait(250); };
  const set = async (l, v) => { const f = page.getByLabel(l, { exact: true }).first(); await f.fill(String(v)); await f.press("Enter"); await wait(180); };
  const box = async (x, y, w, h) => { await set("X", x); await set("Y", y); if (w) await set("W", w); if (h) await set("H", h); };
  const paint = async (role) => { await page.getByRole("button", { name: new RegExp(`^${role} #`) }).first().click(); await wait(200); };
  const off = async () => { await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await wait(150); };
  // A text of the starting frame, picked on the canvas and typed again in the panel.
  const retype = async (x, y, words, size, y2, w) => {
    await off(); await page.keyboard.down("Control"); await page.mouse.click(...at(x, y)); await page.keyboard.up("Control"); await wait(300);
    const t = page.getByLabel("Text", { exact: true }).first(); await t.click(); await page.keyboard.press("Control+a"); await page.keyboard.type(words, { delay: 25 }); await wait(250);
    await set("Size", size); await set("W", w); await set("Y", y2);
  };
  await page.mouse.click(...at(100, 100)); await wait(200); if (process.env.DEBUG) await page.screenshot({ path: path.join(out, "mk-dbg0.png") });
  await page.locator("select").filter({ has: page.locator('option:text-is("None")') }).last().selectOption(""); await wait(300); // a plain ground
  await off(); await page.keyboard.press("r"); await drag([1000, 40], [1560, 860]); await box(860, 0, 740, 900); // the panel
  await off(); await page.keyboard.press("o"); await drag([950, 200], [1250, 500]); await box(960, 180, 540, 540); await paint("Extra"); // the headlight
  await off(); await page.keyboard.press("r"); await drag([300, 700], [800, 880]); await wait(300); await page.keyboard.press("Control+z"); await wait(200); // a wrong turn, undone
  await retype(200, 420, "Ride after dark", 128, 330, 740);
  await retype(200, 785, "Saturday, 8 PM. Meet at the bridge.", 40, 640, 700);
  await off(); await page.keyboard.press("r"); await drag([900, 760], [1300, 860]); await box(860, 640, 740, 44); await paint("Ground");
  if (process.env.DEBUG) await page.screenshot({ path: path.join(out, "mk-dbg1.png") });
  await off(); await page.keyboard.press("Shift+2"); await wait(3500);
  await page.mouse.click(...at(400, 860)); await wait(300);
  await page.getByRole("radio", { name: "Export" }).click(); await wait(500);
  if (process.env.DEBUG) { await page.screenshot({ path: path.join(out, "mk-dbg2.png") }); }
  if (process.env.DEBUG) { await page.getByRole("radio", { name: "Checks" }).click(); await wait(400); await page.screenshot({ path: path.join(out, "mk-dbg3.png") }); await page.getByRole("radio", { name: "Export" }).click(); }
  const dl = async (loc, to) => { const d = page.waitForEvent("download", { timeout: 240_000 }); await loc(); const f = await d; await f.saveAs(to); return { name: f.suggestedFilename(), bytes: fs.statSync(to).size }; };
  saved.png = await dl(() => page.getByRole("button", { name: "PNG", exact: true }).click(), path.join(out, "making-final.png"));
  const dlg = page.getByRole("dialog", { name: "Making-of" }), open = page.getByRole("button", { name: "Play the making-of" });
  await page.mouse.move(640, 300);
  await record("making", async (mark) => {
    await wait(500);
    mark("open"); await press(open, 26); await dlg.waitFor();
    mark("play"); await wait(10_600);
    mark("save"); saved.mp4 = await dl(() => press(dlg.getByRole("button", { name: "Save MP4" }), 26), path.join(out, "making-saved.mp4"));
    mark("done"); await wait(900);
  });
  saved.says = (await dlg.innerText()).replace(/\n+/g, " / ");
  // The name of each step and when it starts, read off the dialog as it is scrubbed.
  saved.steps = await page.evaluate(async () => {
    const r = document.querySelector("[role=dialog] input[type=range]"), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set, out = [];
    for (let t = 0; t <= 10; t += 0.05) { set.call(r, t); r.dispatchEvent(new Event("input", { bubbles: true })); await new Promise((q) => setTimeout(q, 25)); const n = document.querySelector("[role=dialog] canvas").getAttribute("aria-label"); if (out.at(-1)?.name !== n) out.push({ at: Math.round(t * 100) / 100, name: n }); }
    return out;
  });
  console.log(saved);
} catch (e) { await page.screenshot({ path: path.join(out, "mk-fail.png") }); throw e;
} finally {
  fs.writeFileSync(fileURLToPath(new URL("../src/real-making-takes.json", import.meta.url)), JSON.stringify(saved, null, 1) + "\n");
  await browser.close();
}
