// Records the takes of the rebrand film (RebrandFilm.tsx) on the live /rebrand: a fresh Chrome profile gets one kit,
// "Orbit", and six designs made with it in /design (and one exported as a PNG post), then the kit is changed in place, as
// a team does in Studio, and /rebrand is filmed: the kits, the grid filling, a Fix, Apply, a picture, the card.
// A drawn pointer; the DevTools screencast resampled to 30 fps at 2x. Clips, the post PNG and the card PNG go to
// <out dir> (public/rebrand/, not committed); crops and marks go to ../src/rebrand-takes.json.
// Usage: node record-rebrand.mjs <playwright-core dir> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [pw, exe, ffmpeg, out, base = "https://lumeo.technology"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const JSONFILE = fileURLToPath(new URL("../src/rebrand-takes.json", import.meta.url));
const saved = { takes: {} };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const OLD = { id: "kit_orbit", name: "Orbit", colors: ["#120B2E", "#FF3D9A", "#F5F3FF", "#00E5FF"], useExtra: true, logo: { src: "/kits/neon.svg", aspect: 1, name: "neon.svg" }, display: "display", body: "text" };
const NEW = { ...OLD, colors: ["#F6F1E7", "#2B59C3", "#1C1917", "#D9480F"], logo: { src: "/kits/paper.svg", aspect: 1, name: "paper.svg" }, body: "mono" };
const store = (kit) => JSON.stringify({ kits: [kit], activeId: kit.id, doc: { text: "", formatId: "post-16x9", style: "glow" } });
const DESIGNS = [
  ["post-16x9", "stack", "Season 2 is open: 40 new quests"],
  ["square", "center", "Staking is live on mainnet"],
  ["post-16x9", "panel", "The bridge now takes USDC"],
  ["square", "stat", "12,400 wallets joined this week"],
  ["post-16x9", "quote", "We ship every Friday. This one is big."],
  ["square", "badge", "AMA tonight at 9 PM ET"],
];

const browser = await chromium.launch({ executablePath: exe, args: ["--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const dress = () => {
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
};
const hideCa = (page) => page.evaluate(() => { const at = (e) => /0x[0-9a-f]{4}|Incoming/i.test(e.textContent ?? ""); for (const e of [...document.querySelectorAll("header *")].filter((e) => !e.children.length && at(e))) (e.closest("button,a,div") ?? e).parentElement.style.visibility = "hidden"; return /0x[0-9a-fA-F]{40}/.exec(document.querySelector("header")?.outerHTML ?? "")?.[0] ?? null; });

/** Screencasts `run` into <name>.mp4 (30 fps, 2x). `mark` notes the frame something happens on. */
async function record(ctx, page, name, run, extra = {}) {
  const { width, height } = page.viewportSize(), cdp = await ctx.newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: width * 2, maxHeight: height * 2 });
  await wait(400);
  const t0 = Date.now() / 1000, marks = {};
  await run((m) => { marks[m] = Math.round((Date.now() / 1000 - t0) * 30); });
  await wait(300);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast"); await cdp.detach();
  const dir = path.join(out, `${name}-frames`), n = Math.round((t1 - t0) * 30);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0, j = 0; i < n; i++) { while (j + 1 < frames.length && frames[j + 1].t <= t0 + i / 30) j++; fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64")); }
  execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${width * 2}:${height * 2}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-crf", "14", "-g", "15", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  saved.takes[name] = { width, height, end: n, ...marks, ...extra };
  console.log(name, (t1 - t0).toFixed(1), "s", JSON.stringify(saved.takes[name]));
}
const box = (loc) => loc.boundingBox();
/** Glides the pointer to the middle of `loc` and clicks it. */
const press = async (page, loc, steps = 22) => { const r = await box(loc); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps }); await wait(120); await page.mouse.down(); await wait(70); await page.mouse.up(); };
const glideScroll = async (page, to, ms) => { await page.evaluate(([y, ms]) => new Promise((ok) => { const y0 = scrollY, t0 = performance.now(); const step = (t) => { const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; scrollTo(0, y0 + (y - y0) * e); if (k < 1) requestAnimationFrame(step); else ok(); }; requestAnimationFrame(step); }), [to, ms]); };

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  await page.addInitScript(dress);

  // The team's kit and their designs, made in /design.
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  await page.evaluate((s) => localStorage.setItem("lumeo.kits.v2", s), store(OLD));
  const ids = [];
  for (const [f, v, t] of DESIGNS) {
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
    await page.goto(`${base}/design#start&${new URLSearchParams({ f, t, v, k: OLD.id })}`, { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/design\?d=/, { timeout: 60_000 });
    await wait(2500);
    ids.push(new URL(page.url()).searchParams.get("d"));
    console.log("design", ids.at(-1), t);
  }
  // One of them as a PNG post, as the team posted it.
  await page.goto(`${base}/design?d=${ids[0]}`, { waitUntil: "networkidle" });
  await wait(4000);
  await page.mouse.click(640, 450); await page.keyboard.press("Control+A"); await wait(500); // the export needs the frame selected
  await page.keyboard.press("Control+Shift+E"); await wait(1200);
  const got = page.waitForEvent("download", { timeout: 60_000 });
  await page.getByRole("button", { name: "PNG", exact: true }).first().click();
  await (await got).saveAs(path.join(out, "post.png"));
  console.log("post.png", fs.statSync(path.join(out, "post.png")).size);

  // The rebrand, done in Studio: new colors, a new logo, a new body face. Same kit.
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  await page.evaluate((s) => localStorage.setItem("lumeo.kits.v2", s), store(NEW));

  // 1. The page and its two kits, then the grid filling in.
  await page.goto(`${base}/rebrand`, { waitUntil: "domcontentloaded" });
  await page.getByText("Saved designs").waitFor();
  saved.ca = await hideCa(page);
  await page.mouse.move(900, 300);
  await record(ctx, page, "open", async (mark) => {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByText("From the kit they were made in").waitFor(); await hideCa(page); mark("kits");
    const from = page.locator("select").first(), to = page.locator("select").nth(1);
    const a = await box(from), b = await box(to);
    await page.mouse.move(a.x + a.width * 0.6, a.y + a.height / 2, { steps: 25 }); await wait(900);
    await page.mouse.move(b.x + b.width * 0.6, b.y + b.height / 2, { steps: 30 }); await wait(1200);
    mark("scroll");
    const grid = await page.evaluate(() => document.getElementById("rb-designs").getBoundingClientRect().top + scrollY - 90);
    await glideScroll(page, grid, 1400);
    await page.getByRole("button", { name: /^Apply to/ }).and(page.locator(":enabled")).waitFor({ timeout: 60_000 });
    mark("drawn"); await wait(1500);
  }, { kits: await box(page.locator("section[aria-label=Kits]")) });

  // 2. A design that now fails a check, and its Fix.
  const fix = page.getByRole("button", { name: "Fix", exact: true }).first();
  const card = fix.locator("xpath=ancestor::li[1]");
  await card.scrollIntoViewIfNeeded(); await page.evaluate(() => scrollBy(0, -120)); await wait(600);
  const failing = await box(card);
  await record(ctx, page, "fix", async (mark) => {
    await wait(700); mark("press");
    await press(page, fix);
    await page.getByText("Fixed: every check passes").waitFor({ timeout: 20_000 }); mark("fixed");
    await wait(1600);
  }, { card: failing, checks: (await card.locator("span").allTextContents()).join(" | ") });

  // 3. Apply to all, and the old versions kept.
  await glideScroll(page, await page.evaluate(() => document.getElementById("rb-designs").getBoundingClientRect().top + scrollY - 110), 10);
  await wait(500);
  const apply = page.getByRole("button", { name: /^Apply to/ });
  const bar = await box(page.locator("#rb-designs").locator(".."));
  await record(ctx, page, "apply", async (mark) => {
    await wait(500); mark("press");
    await press(page, apply, 26);
    await page.getByText(/now in Orbit/).waitFor(); mark("done");
    await wait(900);
    await glideScroll(page, await page.evaluate(() => document.getElementById("rb-undo").getBoundingClientRect().top + scrollY - 420), 900);
    mark("kept"); await wait(1400);
  }, { bar });
  saved.applied = await page.getByRole("status").first().textContent();

  // 4. An old post picture.
  await glideScroll(page, await page.evaluate(() => document.getElementById("rb-pics").getBoundingClientRect().top + scrollY - 110), 10);
  await wait(500);
  await record(ctx, page, "picture", async (mark) => {
    await wait(400);
    const chooser = page.waitForEvent("filechooser");
    mark("press");
    await press(page, page.getByRole("button", { name: "Add pictures" }));
    await (await chooser).setFiles(path.join(out, "post.png"));
    await page.getByRole("button", { name: "Download", exact: true }).waitFor({ timeout: 30_000 }); mark("done");
    await page.mouse.move(640, 500, { steps: 30 });
    await wait(1800);
  });
  saved.pictureNotes = await page.locator("section[aria-labelledby=rb-pics] ul ul li").allTextContents();
  const afterGot = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await (await afterGot).saveAs(path.join(out, "after.png"));

  // 5. The old vs new card, as the page saves it.
  await page.evaluate(() => scrollTo(0, 0)); await wait(400);
  const cardGot = page.waitForEvent("download", { timeout: 60_000 });
  await page.getByRole("button", { name: "Old vs new card" }).click();
  await (await cardGot).saveAs(path.join(out, "card.png"));
  console.log("card.png", fs.statSync(path.join(out, "card.png")).size);
  await ctx.close();
} catch (e) { console.error(e); process.exitCode = 1; }
fs.writeFileSync(JSONFILE, JSON.stringify(saved, null, 1) + "\n");
console.log("CA on the live site:", saved.ca);
await browser.close();
