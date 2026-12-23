// Checks /qr on the live site end to end and records the takes of its film (RealQrFilm.tsx). With the made-up Kestrow
// kit as the person's own: a link typed, modules in the logo's shape, the read-back, the sticker and the poster with a
// call to action, then Save PNG and Save SVG. Each saved file is then opened in a blank page and decoded with jsQR: the
// PNG at full size, at phone-camera size (scaled down, a little rotated and blurred), and the SVG drawn by the browser.
// Clips go to <out dir> (public/rec/real-qr/, not committed); what was checked to ../src/real-qr-takes.json.
// Usage: node record-real-qr.mjs <dir with playwright-core> <chrome exe> <ffmpeg exe> <out dir> <jsQR.js> [base]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_STORE } from "./real-demo-kit.mjs";
import { dress, open, wait } from "./real-rec.mjs";

const [pw, exe, ffmpeg, out, jsqr, base = "https://lumeo.technology"] = process.argv.slice(2);
const JSONFILE = fileURLToPath(new URL("../src/real-qr-takes.json", import.meta.url));
const { browser, errors, takes, watch, box, record, hand } = await open({ pw, exe, ffmpeg, out });
const LINK = "https://kestrow.example/app", checks = { link: LINK, saved: {} };

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  watch(page, "qr");
  await page.addInitScript(dress, DEMO_STORE);
  const { glide, press, scroll } = hand(page);
  const status = page.getByRole("status").filter({ hasText: /Scans|Will not scan|Reading it back/ });
  const verdict = async () => (await status.innerText()).replace(/\s+/g, " ").trim();
  const passes = () => page.waitForFunction(() => [...document.querySelectorAll("[role=status]")].some((s) => /^\s*Scans/.test(s.textContent)), null, { timeout: 30_000 });
  await page.goto(`${base}/qr`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => null);
  await page.locator("#qr-text").waitFor({ timeout: 90_000 });
  await passes(); await wait(1200);
  checks.kit = (await page.locator("main button").filter({ hasText: "Kestrow" }).count()) > 0;
  const settings = page.getByRole("region", { name: "Code settings" });
  const top = await page.evaluate((y) => y + scrollY, (await settings.boundingBox()).y);
  await scroll(top - 96, 2); await wait(500);
  await page.mouse.move(1200, 260, { steps: 4 });
  const pill = (name) => page.getByRole("radio", { name, exact: true });
  const verdicts = {};

  // 1. The link, the logo-shaped modules, the read-back.
  await record(page, "make", async (mark) => {
    await wait(600);
    mark("link"); await press(page.locator("#qr-text"), 24); await page.keyboard.press("Control+A"); await wait(150);
    await page.keyboard.type(LINK, { delay: 55 }); await passes(); verdicts.round = await verdict(); await wait(900);
    mark("logo"); await press(pill("Logo shape"), 24); await passes(); verdicts.logo = await verdict(); await wait(1600);
    mark("sticker"); await press(pill("Sticker"), 22); await passes(); verdicts.sticker = await verdict(); await wait(1700);
  }, { settings: await box(settings), preview: await box(page.getByRole("region", { name: "Preview and check" })) });
  await page.screenshot({ path: path.join(out, "check-sticker.png") });

  // 2. A call to action, the poster, then both saves.
  const files = {};
  const save = async (kind, mark) => {
    const btn = page.getByRole("button", { name: `Save ${kind.toUpperCase()}` }), y = (await btn.boundingBox()).y;
    if (y > 760 || y < 100) { await scroll(await page.evaluate((y) => y + scrollY - 560, y), 30); await wait(300); }
    const dl = page.waitForEvent("download");
    mark(`save${kind}`); await press(btn, 22);
    const d = await dl; files[kind] = path.join(out, d.suggestedFilename()); await d.saveAs(files[kind]);
  };
  await record(page, "poster", async (mark) => {
    await wait(500);
    mark("cta"); await press(page.locator("#qr-cta"), 22); await page.keyboard.type("Scan for the app", { delay: 60 }); await wait(500);
    mark("poster"); await press(pill("Poster"), 22); await passes(); verdicts.poster = await verdict(); await wait(1500);
    await save("png", mark); await wait(1200);
    await save("svg", mark); await wait(1500);
  }, { settings: await box(settings), preview: await box(page.getByRole("region", { name: "Preview and check" })) });
  await page.screenshot({ path: path.join(out, "check-poster.png") });
  checks.verdicts = verdicts;
  checks.toast = await page.getByText(/SVG saved|PNG saved/).first().isVisible().catch(() => false);
  // Saving is refused while the check fails: eyes in a colour too close to the ground.
  await pill("Code").click(); await passes();
  checks.saveEnabledWhenScans = await page.getByRole("button", { name: "Save PNG" }).isEnabled();
  await ctx.close();

  // 3. The saved files, decoded on their own.
  const blank = await (await browser.newContext()).newPage();
  await blank.addScriptTag({ path: jsqr });
  const read = (src, steps) => blank.evaluate(async ([src, steps]) => {
    const img = new Image(); img.src = src; await img.decode();
    const out = [];
    for (const s of steps) {
      const w = Math.round(img.naturalWidth * s.k) || s.w, h = Math.round(w * (img.naturalHeight / img.naturalWidth)), c = document.createElement("canvas");
      c.width = w + 40; c.height = h + 40;
      const x = c.getContext("2d"); x.fillStyle = "#808080"; x.fillRect(0, 0, c.width, c.height);
      x.filter = s.blur ? `blur(${s.blur}px)` : "none"; x.translate(c.width / 2, c.height / 2); x.rotate(((s.deg ?? 0) * Math.PI) / 180); x.drawImage(img, -w / 2, -h / 2, w, h);
      const d = x.getImageData(0, 0, c.width, c.height), r = globalThis.jsQR(d.data, d.width, d.height);
      out.push({ ...s, size: `${w}x${h}`, data: r?.data ?? null });
    }
    return { natural: `${img.naturalWidth}x${img.naturalHeight}`, reads: out };
  }, [src, steps]);
  const png = fs.readFileSync(files.png), svg = fs.readFileSync(files.svg, "utf8");
  checks.saved.png = { name: path.basename(files.png), bytes: png.length, isPng: png.subarray(1, 4).toString() === "PNG", ...(await read(`data:image/png;base64,${png.toString("base64")}`, [{ k: 1 }, { k: 0.5 }, { k: 0.28, deg: 7, blur: 0.8 }, { k: 0.2, deg: -12, blur: 0.6 }])) };
  checks.saved.svg = { name: path.basename(files.svg), bytes: svg.length, isSvg: svg.trimStart().startsWith("<svg") || svg.includes("<svg"), ...(await read(`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, [{ k: 1 }, { k: 0.4, deg: 5 }])) };
  checks.allDecodeToLink = [...checks.saved.png.reads, ...checks.saved.svg.reads].every((r) => r.data === LINK);
} catch (e) { console.error(e); process.exitCode = 1; }
fs.writeFileSync(JSONFILE, JSON.stringify({ takes, checks, errors }, null, 1) + "\n");
console.log(JSON.stringify(checks, null, 1), "\nerrors:", errors);
await browser.close();
