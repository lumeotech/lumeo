// Records the captions film's takes (Captions.tsx) in /design: a real Chrome on the GPU (the materials are WebGL), a drawn
// pointer, the DevTools screencast resampled to 30 fps, 1920 x 1080 (a 1600 x 900 window at 1.2x). It opens the design
// made by captions-design.mjs, then works on it as anyone would; the exports it saves are the editor's own MP4s.
// Writes <out>/on.mp4, style.mp4, move.mp4, fix.mp4 (takes), pop.mp4, line.mp4, karaoke.mp4 (exports) and size-*.mp4 (the ZIP).
// Once the feature is live, run it again with https://lumeo.technology as the base url and render again.
// Usage: node --experimental-strip-types record-captions.mjs <playwright-core dir> <chrome exe> <ffmpeg exe> <out dir> [base url]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
const SAY = ["Every word lands on screen, right as you say it.", "Big letters, set in your own brand font."];
fs.mkdirSync(out, { recursive: true });
const file = path.join(out, "design.lumeo");
execFileSync(process.execPath, ["--experimental-strip-types", path.join(path.dirname(fileURLToPath(import.meta.url)), "captions-design.mjs"), file], { stdio: ["ignore", "inherit", "ignore"] });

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
    const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; // the dev server's own badge
    document.documentElement.append(c, s);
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

const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2, acceptDownloads: true })).newPage();
page.setDefaultTimeout(30_000);
await page.addInitScript(dress);
await page.goto(`${base}/design`, { waitUntil: "load", timeout: 180_000 });
await wait(5000);
await page.locator('input[type=file][accept^=".lumeo"]').setInputFiles(file);
await wait(7000);

const glide = (x, y, steps = 26) => page.mouse.move(x, y, { steps });
const to = async (loc) => { const b = await loc.boundingBox(); await glide(b.x + b.width / 2, b.y + b.height / 2); await wait(120); };
const press = async (loc, pause = 400) => { await to(loc); await page.mouse.down(); await wait(60); await page.mouse.up(); await wait(pause); };
/** A native select: the pointer goes to it, the value changes (headless shows no drop-down). */
const choose = async (loc, value, pause = 600) => { await to(loc); await page.mouse.down(); await page.mouse.up(); await loc.selectOption(value); await wait(pause); };
const btn = (name) => page.getByRole("button", { name, exact: true }).first();
const scene = (n) => page.getByRole("list", { name: "Scenes" }).getByRole("button").filter({ hasText: new RegExp(`^${n}\\.`) }).first();
const line = page.getByRole("textbox", { name: "Caption words in this scene" });
const style = page.getByRole("combobox", { name: "Caption style" });
const word = (w) => page.getByRole("button", { name: new RegExp(`^"${w}"`) }).first();

/** Screencasts `run` into <name>.mp4 (30 fps); `mark(x)` inside prints the second at which something starts. */
async function record(name, run) {
  const cdp = await page.context().newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080 });
  await wait(400);
  const t0 = Date.now() / 1000;
  await run((x) => console.log(`  ${name}: ${x} at ${(Date.now() / 1000 - t0).toFixed(2)} s`));
  await wait(500);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast"); await cdp.detach();
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-g", "30", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(name, (t1 - t0).toFixed(1), "s,", frames.length, "painted");
}
/** The editor's own MP4 of the design as it stands. */
async function save(name) {
  const [d] = await Promise.all([page.waitForEvent("download", { timeout: 180_000 }), btn("Export MP4").click()]);
  await d.saveAs(path.join(out, `${name}.mp4`));
  console.log("exported", name);
  await wait(800);
}

await page.mouse.move(700, 520);
// 1. Captions on, the line typed, the words on the track
await page.getByRole("button", { name: "Close panel" }).first().click(); await wait(400);
await btn("Video").click(); await wait(3500);
await page.keyboard.press("Shift+1"); await wait(800);
await record("on", async (mark) => {
  await wait(300);
  await press(btn("Captions"), 900); mark("captions on");
  await press(line, 300);
  await page.keyboard.type(SAY[0], { delay: 42 }); mark("typed");
  await page.keyboard.press("Tab"); await wait(700);
  await press(btn("Play"), 3600); mark("played");
});
const rest = async () => { if (await btn("Pause").count()) await btn("Pause").click(); await wait(300); };
await rest();
// 2. The words do not read over the material: Auto-fix puts a panel in the kit's ground behind them
await record("fix", async (mark) => {
  await wait(600);
  await press(page.getByRole("group", { name: /^Captions of/ }).getByRole("button", { name: "Auto-fix" }), 900); mark("fixed");
  await press(btn("Play"), 3200);
});
await rest();
await scene(2).click(); await wait(500);
await line.fill(SAY[1]); await page.keyboard.press("Tab"); await wait(1200);
await page.screenshot({ path: path.join(out, "probe.jpg"), type: "jpeg", quality: 88 });
await save("pop");
if (process.env.PROBE) { await browser.close(); process.exit(0); }

// 3. The same words as a line, then as karaoke
await scene(1).click(); await wait(500);
await record("style", async (mark) => {
  await choose(style, "line", 500); mark("line");
  await press(btn("Play"), 3300); if (await btn("Pause").count()) await btn("Pause").click();
  await choose(style, "karaoke", 500); mark("karaoke");
  await press(btn("Play"), 3300);
});
await rest();
await save("karaoke");
await choose(style, "line"); await save("line");

// 4. A word dragged later: the ones after it come along
await scene(1).click(); await wait(500);
await record("move", async (mark) => {
  const b = await word("right").boundingBox();
  await glide(b.x + 14, b.y + b.height / 2); await page.mouse.down(); await wait(250); mark("drag");
  await glide(b.x + 74, b.y + b.height / 2, 40); await wait(250); await page.mouse.up(); mark("dropped");
  await wait(900);
});

// 5. Every size, with the same captions in each MP4
await btn("Export").click(); await wait(1200);
const make = page.getByRole("button", { name: /^Make \d sizes?$/ });
for (let k = 0; k < 2; k++) {
  await scene(k + 1).click(); await wait(800);
  if (await make.count()) { await make.first().click(); await wait(6000); }
}
await page.screenshot({ path: path.join(out, "sizes.jpg"), type: "jpeg", quality: 88 });
const [zip] = await Promise.all([page.waitForEvent("download", { timeout: 400_000 }), btn("Download every size (ZIP)").click()]);
await zip.saveAs(path.join(out, "sizes.zip"));
// Windows' own tar reads a ZIP
const bin = process.platform === "win32" ? "C:/Windows/System32/tar.exe" : "unzip";
execFileSync(bin, process.platform === "win32" ? ["-xf", "sizes.zip"] : ["-o", "sizes.zip"], { cwd: out });
for (const n of fs.readdirSync(out)) { const m = /-(\d+x\d+)\.mp4$/.exec(n); if (m) fs.renameSync(path.join(out, n), path.join(out, `size-${m[1]}.mp4`)); }
// the first scene between its last word and the cut: the picture with no words on it
execFileSync(ffmpeg, ["-v", "error", "-y", "-ss", "3.6", "-i", path.join(out, "pop.mp4"), "-frames:v", "1", path.join(out, "no-words.png")]);
console.log(fs.readdirSync(out).join(" "));
await browser.close();
