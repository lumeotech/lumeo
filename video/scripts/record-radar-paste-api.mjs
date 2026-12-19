// Records the live material for two films: Paste any token link into Radar (RadarPaste.tsx) and Radar for bots and
// automation (RadarApi.tsx). Same capture as record-radar-page.mjs: a real browser, a drawn pointer, the DevTools
// screencast resampled to 30 fps, 1920 x 1080. Clips land in <out> (public/radar-paste/, not committed).
// e-contract: from the Official card of Spillway (closed), a pasted Limen contract opens its case file.
// e-gmgn:     from there, a pasted GMGN token link (Frontier Finance) opens its case file.
// e-pons:     from there, a pasted Pons launch link (Ebbdial) opens its case file.
// e-official: from there, a pasted contract (Spillway) opens an Official case file.
// f-feed:     /api/radar/feed?since=now in the browser, Pretty-print ticked.
// f-docs:     /docs#radar-api, the top of the section (it stops above the status table).
// calls:      the terminal calls RadarApi.tsx replays, run for real with curl against live; written to src/radar-api-calls.json.
// Each take starts from a page that shows only launches already checked by eye, so no other flagged name is in the picture.
// Usage: node record-radar-paste-api.mjs <playwright-core dir> <browser exe> <ffmpeg exe> <out dir> [ONLY=a,b]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out] = process.argv.slice(2);
const base = "https://lumeo.technology";
const want = (name) => !process.env.ONLY || process.env.ONLY.split(",").includes(name);
const T = {
  limen: "0x6f46a28b787fa9e1fc78ae23d73b83aa81dad809",
  frontier: "0x940f0e88b5212b509a8f8a868cd64214fc2198ba",
  ebbdial: "0xcb21943874301897fe4ccb1baf28968ab434dd24",
  spillway: "0xb8572ed2fee7b4433f5ecaab1b223bb82afa6176",
};
fs.mkdirSync(out, { recursive: true });

// The terminal calls, run first: each is a real command against live, kept with its output, the time and how long it took.
if (want("calls")) {
  const calls = [
    `curl -s "${base}/api/radar/check?tokens=${T.limen},${T.spillway},0x0000000000000000000000000000000000000001" | json_pp -json_opt canonical,pretty`,
    `curl -sI "${base}/api/radar/check?token=${T.limen}" | grep -i -E "^HTTP|^access-control-allow-origin"`,
    `curl -s ${base}/llms.txt | grep "Radar API"`,
  ].map((cmd) => {
    const at = new Date(), t = Date.now();
    const text = execFileSync("bash", ["-c", cmd], { encoding: "utf8" }).replace(/\r/g, "");
    return { cmd, out: text.trimEnd(), ms: Date.now() - t, at: at.toISOString() };
  });
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/radar-api-calls.json");
  fs.writeFileSync(file, JSON.stringify(calls, null, 2) + "\n");
  console.log("calls", file, calls.map((c) => `${c.ms} ms`).join(", "));
}

const { chromium } = createRequire(import.meta.url)(pw);
const b = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars"] });
let ctx, page;
/** A new tab of css size w x h drawn at 1920 x 1080, with the drawn pointer. */
async function tab(w, h) {
  if (ctx) await ctx.close();
  ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1920 / w });
  page = await ctx.newPage();
  await page.addInitScript(() => {
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: `translate(${(window.__cx ?? -100) - 4}px,${(window.__cy ?? -100) - 2}px)`, filter: "drop-shadow(0 2px 4px rgba(0,0,0,.5))" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      Object.assign(r.style, { position: "fixed", left: `${e.clientX - 18}px`, top: `${e.clientY - 18}px`, width: "36px", height: "36px", borderRadius: "50%", border: "2px solid rgba(255,138,92,.9)", zIndex: "2147483646", pointerEvents: "none", transition: "transform .45s ease-out, opacity .45s ease-out" });
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; });
      setTimeout(() => r.remove(), 500);
    }, true);
    // The header's $LUMEO contract chip stays out of recordings (the end card carries the CA).
    const hide = () => { for (const e of document.querySelectorAll("span,a,div,code,p")) if (e.children.length === 0 && /0x5be7/i.test(e.textContent ?? "")) e.style.visibility = "hidden"; };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
    hide();
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
  });
}
await tab(1600, 900);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let cx = 800, cy = 450;
const glide = async (x, y, steps = 24) => { await page.mouse.move(x, y, { steps }); cx = x; cy = y; };
async function press(loc, pause = 300) {
  const bb = await loc.boundingBox();
  await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await wait(150);
  await page.mouse.down(); await wait(60); await page.mouse.up();
  await wait(pause);
}
/** After a page load the drawn pointer is new: put it back where the mouse is. */
const repoint = async () => { await page.evaluate(([x, y]) => { window.__cx = x; window.__cy = y; const c = document.getElementById("__demo_cursor"); if (c) c.style.transform = `translate(${x - 4}px,${y - 2}px)`; }, [cx, cy]); await page.mouse.move(cx + 1, cy); };

/** Screencast `run` (across page loads) and write it as <name>.mp4; prints when each named moment happened, in seconds. */
async function record(name, run) {
  if (!want(name)) return;
  const cdp = await ctx.newCDPSession(page);
  const frames = [], marks = [];
  cdp.on("Page.screencastFrame", (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null);
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const t0 = Date.now() / 1000;
  const mark = (m) => marks.push(`${m} ${(Date.now() / 1000 - t0).toFixed(2)}`);
  await wait(400);
  try { await run(mark); } finally {
    await wait(700);
    await cdp.send("Page.stopScreencast").catch(() => null);
    await cdp.detach().catch(() => null);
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
  execFileSync(ffmpeg, ["-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", mp4]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("clip", mp4, `${(count / 30).toFixed(1)} s from ${frames.length} painted frames;`, marks.join(", "));
}

const BOX = "#radar-q", DIALOG = '[role="dialog"]';
/** Waits until every picture in the case file has loaded (an empty logo box must not be filmed). */
const logos = () => page.waitForFunction(() => [...document.querySelectorAll('[role="dialog"] img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 45_000 });
/** Opens /radar on one contract and closes its case file, so the list shows that one checked launch only. */
async function openOn(token) {
  await page.goto(`${base}/radar?q=${token}`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.locator(DIALOG).waitFor();
  await logos();
  await wait(1200);
  await page.keyboard.press("Escape"); await wait(900);
  await repoint();
}
/** Clicks the search box, pastes `text` as one insert (as a paste does), then presses Search; waits for the case file. */
async function paste(text, token, mark) {
  await glide(cx, cy, 2);
  await press(page.locator(BOX), 250);
  await page.keyboard.press("Control+A");
  mark("paste");
  await page.keyboard.insertText(text);
  await wait(1100);
  mark("search");
  await press(page.getByRole("button", { name: "Search", exact: true }), 0);
  await page.waitForURL((u) => u.searchParams.get("t") === token, { timeout: 60_000 });
  await page.locator(DIALOG).waitFor();
  await repoint();
  mark("case");
}
/** The pointer over both logos of the case file, then a rest. */
async function look(mark, both = true) {
  const d = await page.locator(DIALOG).boundingBox();
  await logos().catch(() => console.log("a logo did not load"));
  mark("logos");
  await wait(700);
  await glide(d.x + d.width * 0.3, d.y + d.height * 0.42, 30); await wait(900);
  if (both) { await glide(d.x + d.width * 0.78, d.y + d.height * 0.42, 34); await wait(1100); }
  mark("rest");
  await wait(900);
}

if (["e-contract", "e-gmgn", "e-pons", "e-official"].some(want)) {
  // Every case file once off camera, so its logos come from the cache when filmed.
  for (const t of Object.values(T)) await openOn(t);
  await openOn(T.spillway);
  await glide(560, 560, 4);
  await record("e-contract", async (mark) => { await wait(500); await paste(T.limen, T.limen, mark); await look(mark); });
  if (!want("e-contract")) await openOn(T.limen);
  else { await page.keyboard.press("Escape"); await wait(900); }
  await record("e-gmgn", async (mark) => { await wait(500); await paste(`https://gmgn.ai/robinhood/token/${T.frontier}`, T.frontier, mark); await look(mark); });
  if (!want("e-gmgn")) await openOn(T.frontier);
  else { await page.keyboard.press("Escape"); await wait(900); }
  await record("e-pons", async (mark) => { await wait(500); await paste(`https://ponsfamily.com/launchpad/${T.ebbdial}`, T.ebbdial, mark); await look(mark); });
  if (!want("e-pons")) await openOn(T.ebbdial);
  else { await page.keyboard.press("Escape"); await wait(900); }
  await record("e-official", async (mark) => { await wait(500); await paste(T.spillway, T.spillway, mark); await look(mark, false); });
}

// The JSON viewer's text is small: this tab is 800 x 450 drawn at 1920 x 1080, so it is filmed large and sharp.
await tab(800, 450);
if (want("f-feed")) { await page.goto(`${base}/api/radar/feed?since=now`, { waitUntil: "networkidle" }); await glide(300, 200, 2); await repoint(); }
await record("f-feed", async (mark) => {
  await wait(1200);
  // Chrome's own JSON viewer: its Pretty-print box is not in the page, so it is clicked where it sits.
  await glide(97, 10, 30); await wait(150); await page.mouse.down(); await wait(60); await page.mouse.up(); mark("pretty");
  await wait(600);
  await glide(300, 120, 30); await wait(2200);
});

await tab(1600, 900);
if (want("f-docs")) { await page.goto(`${base}/docs#radar-api`, { waitUntil: "networkidle" }); await wait(800); await glide(900, 300, 2); await repoint(); }
await record("f-docs", async (mark) => {
  const bold = page.locator("#radar-api strong").first().boundingBox();
  const bb = await bold;
  await glide(bb.x + 20, bb.y + bb.height + 10, 40); await wait(600);
  await glide(bb.x + bb.width - 10, bb.y + bb.height + 10, 40); await wait(1400);
  await page.mouse.wheel(0, 260); await wait(1600); mark("scrolled");
  await glide(900, 420, 30); await wait(1400);
});

await b.close();
