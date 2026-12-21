// Records the takes of the brand sound film (BrandSoundFilm.tsx) on /sound: a real Chrome on the GPU (the picture is
// WebGL), a drawn pointer, the DevTools screencast resampled to 30 fps at 2560 x 1440 (a 1280 x 720 window at 2x).
// A screencast is silent, so the script notes the frame each sound starts on; the film puts the WAV the page saved there.
// The notes (names, times, places on the logo) come from the site's own composer, run on the page for the same kits, and
// are checked against the starts it heard. Files go to <out dir>/files, timings and notes to ../src/sound-takes.json.
// To change what is heard, pass another mood and take for each brand and render again; nothing else needs an edit.
// Usage: node record-sound.mjs <playwright-core dir> <chrome exe> <ffmpeg exe> <out dir> [lumeo take, bright:1] [midnight take, bright:1] [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, lumeoTake = "bright:1", midnightTake = "bright:1", base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
const root = fileURLToPath(new URL("../../", import.meta.url)), { buildSync } = createRequire(path.join(root, "x.js"))("esbuild");
const files = path.join(out, "files");
fs.rmSync(files, { recursive: true, force: true }); fs.mkdirSync(files, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The two kits, as the studio keeps them: Lumeo's sample, and the ready-made Midnight with its display font set to the text face.
const KITS = [
  { id: "kit_sample", name: "Lumeo sample", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false, logo: { src: "/lumeo-icon.svg", aspect: 1, name: "lumeo-icon.svg" }, display: "display", body: "text" },
  { id: "kit_midnight", name: "Midnight", colors: ["#0D1B2A", "#3DDC97", "#F2F5FA", "#5B8CFF"], useExtra: true, logo: { src: "/kits/midnight.svg", aspect: 1, name: "midnight.svg" }, display: "text", body: "text" },
];
const TAKES = [lumeoTake, midnightTake].map((t) => ({ mood: t.split(":")[0], seed: Number(t.split(":")[1]) }));
const composer = buildSync({
  stdin: { resolveDir: root, loader: "ts", contents: `
    import { compose, explain, KEYS, moodOf, readTraits } from "@/lib/brand-sound";
    import { kitFromStored } from "@/lib/design/kits";
    import { readMark } from "@/components/sound/stage";
    globalThis.__notes = async (stored, { mood, seed }) => {
      const kit = kitFromStored(stored), traits = readTraits(kit, await readMark(kit.logo.src)), s = compose(traits, moodOf(mood), "logo", seed);
      return { id: traits.id, key: KEYS[traits.key], minor: traits.minor, says: explain(traits, kit).map((x) => x.says), notes: s.melody.map((m, i) => ({ midi: m, name: KEYS[m % 12], at: s.hits[i].at })) };
    };` },
  bundle: true, write: false, format: "iife", alias: { "@": path.join(root, "src") },
}).outputFiles[0].text;

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const dress = (store) => {
  if (!localStorage.getItem("lumeo.kits.v2")) localStorage.setItem("lumeo.kits.v2", store);
  // When each sound is heard, on the wall clock the screencast uses. Asking for it is not enough: the first press also
  // wakes the audio device. So it is read off the page's progress bar (200 wide), which follows what is being heard.
  window.__starts = [];
  const start = AudioBufferSourceNode.prototype.start, set = Element.prototype.setAttribute;
  AudioBufferSourceNode.prototype.start = function (...a) { window.__starts.push({ seconds: this.buffer.duration, seen: [] }); return start.apply(this, a); };
  Element.prototype.setAttribute = function (name, value) {
    const now = window.__starts.at(-1), t = this.localName === "rect" && name === "width" && now ? (Number(value) / 200) * now.seconds : 0;
    if (t > 0.1 && t < 0.6) now.seen.push(Date.now() / 1000 - t);
    return set.call(this, name, value);
  };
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
      Object.assign(r.style, { position: "fixed", left: `${e.clientX - 18}px`, top: `${e.clientY - 18}px`, width: "36px", height: "36px", borderRadius: "50%", border: "2px solid rgba(255,255,255,.9)", zIndex: "2147483646", pointerEvents: "none", transition: "transform .45s ease-out, opacity .45s ease-out" });
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; });
      setTimeout(() => r.remove(), 500);
    }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
};
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, acceptDownloads: true });

// The contract address, from the live site only. It is hidden in the takes; the end card shows it.
const home = await ctx.newPage();
await home.goto("https://lumeo.technology", { waitUntil: "domcontentloaded", timeout: 60_000 });
const ca = /0x[0-9a-fA-F]{40}/.exec(await home.locator("header").first().evaluate(async (h) => { await new Promise((r) => setTimeout(r, 4000)); return h.outerHTML; }))?.[0];
if (!ca) throw new Error("the live header has no contract address in it");
await home.close();

const page = await ctx.newPage();
page.setDefaultTimeout(20_000);
await page.addInitScript(dress, JSON.stringify({ kits: KITS, activeId: "kit_sample" }));
const ready = () => page.getByRole("button", { name: "Loop for videos as WAV" }).and(page.locator(":enabled")).waitFor({ timeout: 60_000 });
const open = async () => { await page.goto(`${base}/sound`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null); await ready(); await page.evaluate((a) => { for (const e of document.querySelectorAll("header *")) if (!e.children.length && (e.textContent ?? "").toLowerCase().includes(a)) (e.closest("button,a") ?? e.parentElement).style.visibility = "hidden"; }, ca.slice(0, 6).toLowerCase()); };
await open();
await page.evaluate(composer);
const songs = await page.evaluate(([kits, takes]) => Promise.all(kits.map((k, i) => __notes(k, takes[i]))), [KITS, TAKES]);
await page.evaluate(([songs, takes]) => localStorage.setItem("lumeo.sound.v1", JSON.stringify(Object.fromEntries(songs.map((s, i) => [s.id, takes[i]])))), [songs, TAKES]);
await open();

const glide = (x, y, steps = 24) => page.mouse.move(x, y, { steps });
const to = async (loc) => { const b = await loc.boundingBox(); await glide(b.x + b.width / 2, b.y + b.height / 2); await wait(120); };
const click = async () => { await page.mouse.down(); await wait(60); await page.mouse.up(); };
const press = async (loc) => { await to(loc); await click(); };
const btn = (name) => page.getByRole("button", { name, exact: true }).first();
const scroll = (y) => page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), y);

const takes = {};
/** Screencasts `run` into <name>.mp4 (30 fps); `sounds` are the frames a sound starts on. */
async function record(name, run) {
  const cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await page.evaluate(() => { window.__starts.length = 0; });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 2560, maxHeight: 1440 });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(400);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast"); await cdp.detach();
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=2560:1440:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "15", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  const sounds = (await page.evaluate(() => window.__starts)).map((s) => Math.round((s.seen.sort((a, b) => a - b)[s.seen.length >> 1] - t0) * 300) / 10);
  takes[name] = { ...marks, sounds, end: n };
  const inside = frames.filter((f) => f.t > t0 && f.t < t1), gaps = inside.slice(1).map((f, i) => f.t - inside[i].t);
  console.log(name, (t1 - t0).toFixed(1), "s,", (inside.length / (t1 - t0)).toFixed(1), "fps, longest gap", Math.max(...gaps).toFixed(2), JSON.stringify(takes[name]));
}

// 1. Press the logo: it plays.
const stage = page.getByRole("button", { name: /^(Play the .* logo sound|Stop)$/ }).first();
await scroll(0); await glide(1010, 210); await wait(600);
await record("press", async (mark) => {
  await wait(500);
  for (let i = 1; i <= 24; i++) { await scroll(Math.round(214 * (1 - (1 - i / 24) ** 3))); await wait(16); }
  await glide(640, 372, 22); mark("press"); await click(); await wait(250); await glide(905, 610, 30);
  await wait(3300);
});
// 2. Another kit: the page plays it by itself.
await scroll(150); await glide(560, 330); await wait(500);
await record("switch", async (mark) => {
  await wait(300);
  mark("open"); await press(page.getByRole("button", { name: /^Brand kit:/ }).first()); await wait(700);
  mark("pick"); await press(page.locator("button[title=Midnight]").first());
  await wait(400); await glide(1010, 640, 30); await wait(4000);
});
await ready();
/** Saves what a button makes, under a plain name. */
async function save(button, name) {
  const got = page.waitForEvent("download", { timeout: 90_000 });
  await button.click();
  const d = await got; await d.saveAs(path.join(files, name));
  console.log(d.suggestedFilename(), "→", name, fs.statSync(path.join(files, name)).size);
}
const all = async (who, sizes) => {
  for (const [label, n] of [["Logo sound as WAV", "logo"], ["Notification as WAV", "tick"], ["Loop for videos as WAV", "loop"]]) await save(btn(label), `${who}-${n}.wav`);
  for (const s of sizes) { await save(btn(`Logo video ${s} as MP4`), `${who}-${s.replace(":", "x")}.mp4`); await wait(500); }
};
await all("midnight", ["9:16"]);
// 3. Back to Lumeo: the three sounds and their files.
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("lumeo.kits.v2")); s.activeId = "kit_sample"; localStorage.setItem("lumeo.kits.v2", JSON.stringify(s)); });
await open();
await all("lumeo", ["16:9", "1:1", "9:16"]);
const list = await btn("Play the logo sound").boundingBox();
await scroll(Math.round((await page.evaluate(() => scrollY)) + list.y - 170)); await glide(560, 420); await wait(500);
await record("rows", async (mark) => {
  await wait(300);
  mark("logo"); await press(btn("Play the logo sound")); await wait(1700);
  mark("tick"); await press(btn("Play the notification")); await wait(1000);
  mark("loop"); await press(btn("Play the loop for videos")); await wait(5000);
});
// Each video's last picture, to hold once its three seconds are over.
for (const f of fs.readdirSync(files).filter((n) => n.endsWith(".mp4"))) execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-ss", "2.95", "-i", path.join(files, f), "-frames:v", "1", path.join(files, f.replace(".mp4", "-last.png"))]);
fs.writeFileSync(new URL("../src/sound-takes.json", import.meta.url), JSON.stringify({ takes, songs: { lumeo: { ...TAKES[0], ...songs[0] }, midnight: { ...TAKES[1], ...songs[1] } } }, null, 1) + "\n");
fs.writeFileSync(path.join(out, "ca.txt"), ca);
console.log(ca, JSON.stringify(songs.map((s) => s.notes.map((n) => n.name).join(" "))));
await browser.close();
