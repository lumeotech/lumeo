// Checks /emotes on the live site end to end and records the takes of its film (RealEmotesFilm.tsx). With the made-up
// Kestrow kit as the person's own: the twelve emotes and their 28 px checks, the chat preview, then "Make and check the
// pack" and the ZIP downloaded. The ZIP is opened here and every file read back: its kind, its size in pixels, its
// bytes against the platform's limit, and whether the moving ones have more than one frame.
// Clips go to <out dir> (public/rec/real-emotes/, not committed); what was checked to ../src/real-emotes-takes.json.
// Usage: node record-real-emotes.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> [base]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_STORE } from "./real-demo-kit.mjs";
import { dress, open, wait } from "./real-rec.mjs";

const [pw, exe, ffmpeg, out, base = "https://lumeo.technology"] = process.argv.slice(2);
const JSONFILE = fileURLToPath(new URL("../src/real-emotes-takes.json", import.meta.url));
const { browser, errors, takes, watch, box, record, hand } = await open({ pw, exe, ffmpeg, out });
const checks = {};
const LIMIT = { discord: { gif: 256_000, png: 256_000 }, twitch: { png: 1_000_000 }, telegram: { webp: 512_000, webm: 256_000 } };

/** What a file really is, read from its bytes. */
function readFile(buf) {
  const s = (a, b) => buf.subarray(a, b).toString("latin1");
  if (s(1, 4) === "PNG") return { kind: "png", w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (s(0, 6) === "GIF89a" || s(0, 6) === "GIF87a") { let frames = 0; for (let i = 0; i < buf.length - 2; i++) if (buf[i] === 0x21 && buf[i + 1] === 0xf9 && buf[i + 2] === 0x04) frames++; return { kind: "gif", w: buf.readUInt16LE(6), h: buf.readUInt16LE(8), frames }; }
  if (s(0, 4) === "RIFF" && s(8, 12) === "WEBP") {
    const c = s(12, 16);
    if (c === "VP8X") return { kind: "webp", w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (c === "VP8L") { const b = buf.readUInt32LE(21); return { kind: "webp", w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
    return { kind: "webp", w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  }
  if (buf.readUInt32BE(0) === 0x1a45dfa3) return { kind: "webm" };
  return { kind: "unknown" };
}

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  watch(page, "emotes");
  await page.addInitScript(dress, DEMO_STORE);
  const { glide, press, scroll } = hand(page);
  await page.goto(`${base}/emotes`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await page.getByRole("img", { name: /emote/ }).first().waitFor({ timeout: 90_000 });
  await page.waitForFunction(() => document.querySelectorAll("li").length && [...document.querySelectorAll("li span")].filter((s) => /at 28 px/.test(s.textContent)).length === 12, null, { timeout: 60_000 });
  await wait(1500);
  checks.kit = (await page.locator("main button").filter({ hasText: "Kestrow" }).count()) > 0;
  checks.tiles = await page.getByRole("img", { name: /emote/ }).evaluateAll((a) => a.map((c) => c.getAttribute("aria-label")));
  checks.reads = await page.locator("li span").evaluateAll((a) => a.map((s) => s.textContent).filter((t) => /at 28 px/.test(t)));
  const at = async (loc) => page.evaluate((y) => y + scrollY, (await loc.boundingBox()).y);
  const gridTop = await at(page.locator("ul").filter({ has: page.getByRole("img", { name: /emote/ }) }).first());
  const chatTop = await at(page.getByRole("region", { name: "The emotes in a chat at real size" }));
  const packTop = await at(page.getByRole("heading", { name: "The pack" }));
  await page.mouse.move(1200, 300, { steps: 4 });

  // 1. The page opening, then down to the twelve emotes moving, each with its 28 px check.
  await record(page, "grid", async (mark) => {
    await wait(1200);
    mark("down"); await scroll(gridTop - 110, 60); await wait(2600);
    mark("hover"); await glide(page.getByRole("img", { name: /emote/ }).nth(5), 30); await wait(1800);
    mark("chat"); await scroll(chatTop - 120, 55); await wait(2600);
  });
  await page.screenshot({ path: path.join(out, "check-chat.png") });
  await scroll(gridTop - 110, 2); await wait(400);
  await page.screenshot({ path: path.join(out, "check-grid.png") });

  // 2. Make and check the pack, then download it.
  await scroll(packTop - 120, 2); await wait(600);
  let file = null;
  await record(page, "pack", async (mark) => {
    await wait(700);
    mark("make"); await press(page.getByRole("button", { name: "Make and check the pack" }), 26);
    await page.getByRole("button", { name: /Download ZIP/ }).waitFor({ timeout: 180_000 }); mark("made"); await wait(1600);
    const dl = page.waitForEvent("download");
    mark("download"); await press(page.getByRole("button", { name: /Download ZIP/ }), 26);
    const d = await dl; file = path.join(out, d.suggestedFilename()); await d.saveAs(file); await wait(1200);
  }, { cards: await box(page.getByRole("heading", { name: "The pack" }).locator("..")) });
  await page.screenshot({ path: path.join(out, "check-pack.png") });
  checks.underLimitLine = await page.getByText("Every file is under its platform's limit.").isVisible();
  checks.cardsText = (await page.getByRole("heading", { name: "The pack" }).locator("..").innerText()).replace(/\s+/g, " ").slice(0, 600);

  // 3. The ZIP, opened and read back.
  const dir = path.join(out, "zip");
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  execFileSync("C:/Windows/System32/tar.exe", ["-xf", file, "-C", dir]);
  const files = [];
  for (const p of ["discord", "twitch", "telegram"]) for (const n of fs.existsSync(path.join(dir, p)) ? fs.readdirSync(path.join(dir, p)) : []) {
    const buf = fs.readFileSync(path.join(dir, p, n)), r = readFile(buf), ext = n.split(".").pop(), limit = LIMIT[p][ext];
    files.push({ path: `${p}/${n}`, bytes: buf.length, limit, under: buf.length <= limit, realKind: r.kind === ext, ...r });
  }
  checks.zip = { name: path.basename(file), files: files.length, readme: fs.readFileSync(path.join(dir, "README.txt"), "utf8").split("\n").slice(0, 3).join(" | ") };
  checks.allUnder = files.every((f) => f.under);
  checks.allRealKind = files.every((f) => f.realKind);
  checks.byPlatform = Object.fromEntries(["discord", "twitch", "telegram"].map((p) => [p, files.filter((f) => f.path.startsWith(p)).length]));
  checks.sizes = [...new Set(files.filter((f) => f.w).map((f) => `${f.path.split("/")[0]} ${f.kind} ${f.w}x${f.h}`))];
  checks.largest = Object.fromEntries(["discord", "twitch", "telegram"].map((p) => { const b = files.filter((f) => f.path.startsWith(p)).sort((a, z) => z.bytes / z.limit - a.bytes / a.limit)[0]; return [p, b && `${b.path} ${Math.ceil(b.bytes / 1000)} KB of ${b.limit / 1000} KB`]; }));
  checks.gifFrames = files.filter((f) => f.kind === "gif").map((f) => `${f.path.split("/")[1]}:${f.frames}`);
  await ctx.close();
} catch (e) { console.error(e); process.exitCode = 1; }
fs.writeFileSync(JSONFILE, JSON.stringify({ takes, checks, errors }, null, 1) + "\n");
console.log(JSON.stringify(checks, null, 1), "\nerrors:", errors);
await browser.close();
