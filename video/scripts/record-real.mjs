// Records /neon, /drones and /ar on lumeo.technology for films 35 to 37, with the made-up Halvo kit, and keeps the
// files each page exports. 1280x720 viewport at 1.5x = 1920x1080 clips. The site header (CA chip) is hidden.
// Usage (puppeteer-core installed beside it, Chrome and the video ffmpeg at the paths in record-real-harness.mjs):
//   node record-real.mjs <out dir> <neon|neonfiles|drones|ar>[,...]   (ar also needs desk.y4m from fake-desk.py in the cwd)
import fs from "node:fs";
import path from "node:path";
import { launch, BASE, probe } from "./record-real-harness.mjs";

const [outArg = "out/rec", onlyArg = "neon,drones,ar"] = process.argv.slice(2);
const out = path.resolve(outArg), only = onlyArg.split(",");
fs.mkdirSync(out, { recursive: true });

async function neon() {
  const dl = path.join(out, "neon-dl");
  fs.rmSync(dl, { recursive: true, force: true });
  const h = await launch({ downloads: dl });
  const { page, wait, clickText, typeInto, record, glide, waitFile } = h;
  await page.goto(`${BASE}/neon`, { waitUntil: "networkidle2", timeout: 90000 });
  await wait(3000);
  await record(out, "neon-make", async () => {
    await glide(1000, 300); await wait(600);
    await typeInto("#neon-words", "Halvo", 140);
    await wait(1800);
    for (const w of ["Concrete", "Tile", "Dark glass", "Brick"]) await clickText(w, 2200, "button,[role=radio]");
    await clickText("Switch it on again", 2600);
  });
  await record(out, "neon-save", async () => {
    await clickText("Wide", 500, "button,[role=radio]");
    await clickText("Video loop", 300);
    await waitFile(dl, /\.mp4$/, 120000);
    await wait(1200);
    await clickText("Picture", 1200);
  });
  // the full-screen sign, from the maker's own link
  const link = await page.evaluate(() => [...document.querySelectorAll("a")].find((a) => /full screen/i.test(a.textContent))?.href);
  console.log("viewer link", link?.slice(0, 120), link?.length);
  for (const w of ["glass", "brick"]) {
    await page.goto(link.replace(/wall=\w+/, `wall=${w}`), { waitUntil: "networkidle2" });
    await record(out, `neon-viewer-${w}`, async () => {
      await wait(3500);
      await clickText("Switch off", 1800);
      await clickText("Switch on", 3500);
    });
  }
  await h.b.close();
}

async function neonFiles() {
  const dl = path.join(out, "neon-dl");
  const h = await launch({ downloads: dl });
  const { page, wait, clickText } = h;
  // stills and loops on every wall, straight from the maker's export
  await page.goto(`${BASE}/neon`, { waitUntil: "networkidle2" });
  await wait(3000);
  await clickText("Wide", 300, "button,[role=radio]");
  for (const w of ["Brick", "Concrete", "Tile", "Dark glass"]) {
    await clickText(w, 1500, "button,[role=radio]");
    const tag = w.toLowerCase().replace(" ", "-");
    for (const f of fs.readdirSync(dl)) fs.rmSync(path.join(dl, f));
    const before = new Set(fs.readdirSync(dl));
    await clickText("Picture", 300);
    await wait(2500);
    for (const f of fs.readdirSync(dl)) if (!before.has(f) && f.endsWith(".png")) fs.renameSync(path.join(dl, f), path.join(out, `neon-${tag}.png`));
    const b2 = new Set(fs.readdirSync(dl));
    await clickText("Video loop", 300);
    const t = Date.now();
    while (Date.now() - t < 120000) { const f = fs.readdirSync(dl).find((n) => !b2.has(n) && n.endsWith(".mp4")); if (f) { await wait(800); fs.renameSync(path.join(dl, f), path.join(out, `neon-${tag}.mp4`)); break; } await wait(300); }
    console.log(tag, probe(path.join(out, `neon-${tag}.mp4`)).replace(/\n/g, " "));
  }
  await h.b.close();
}

async function drones() {
  const dl = path.join(out, "drones-dl");
  fs.rmSync(dl, { recursive: true, force: true });
  const h = await launch({ downloads: dl });
  const { page, wait, clickText, click, typeInto, record, glide, waitFile } = h;
  await page.goto(`${BASE}/drones`, { waitUntil: "networkidle2", timeout: 90000 });
  await wait(3000);
  await record(out, "drones-make", async () => {
    await glide(900, 260); await wait(500);
    await typeInto("#drones-words", "HALVO", 150);
    await wait(700);
    // drag the drone count from 500 to 800
    const r = await page.$eval("#drones-count", (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
    const at = (v) => r.x + 8 + ((v - 100) / 900) * (r.w - 16);
    await glide(at(500), r.y + r.h / 2); await page.mouse.down();
    await glide(at(800), r.y + r.h / 2, 30); await page.mouse.up();
    await wait(800);
    await click('button[aria-label="From the start"]', 300);
    await wait(25500);
  });
  await record(out, "drones-save", async () => {
    await clickText("Video 1920", 300);
    await waitFile(dl, /\.mp4$/, 240000);
    await wait(1500);
  });
  const f = fs.readdirSync(dl).find((n) => n.endsWith(".mp4"));
  fs.renameSync(path.join(dl, f), path.join(out, "drones-export.mp4"));
  console.log("export", probe(path.join(out, "drones-export.mp4")).replace(/\n/g, " "));
  // the viewer, from the show's own link
  const link = await page.evaluate(() => [...document.querySelectorAll("a")].find((a) => /viewer/i.test(a.textContent))?.href);
  if (link) {
    await page.goto(link, { waitUntil: "networkidle2" });
    await record(out, "drones-viewer", async () => { await wait(26000); });
  }
  await h.b.close();
}

async function ar() {
  const dl = path.join(out, "ar-dl");
  fs.rmSync(dl, { recursive: true, force: true });
  const h = await launch({ downloads: dl, args: ["--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${path.resolve("desk.y4m")}`, "--use-fake-ui-for-media-stream"] });
  const { page, wait, clickText, click, record, glide } = h;
  await h.b.defaultBrowserContext().overridePermissions(BASE, ["camera"]);
  await page.goto(`${BASE}/ar`, { waitUntil: "networkidle2", timeout: 90000 });
  const ready = async () => { for (let i = 0; i < 240; i++) { const d = await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /webcam/i.test(b.textContent))?.disabled); if (d === false) return; await wait(250); } };
  await ready(); await wait(1000);
  const save = async () => clickText(await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /^(Download|Share or save)/.test(b.textContent.trim()))?.textContent.trim()), 900);
  const keep = async (name) => { await wait(1500); const f = fs.readdirSync(dl).filter((n) => !n.endsWith(".crdownload")).map((n) => path.join(dl, n)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0]; if (f) fs.renameSync(f, path.join(out, name)); };
  const dragLogo = async (x0, y0, x1, y1) => { await glide(x0, y0); await page.mouse.down(); await glide(x1, y1, 40); await page.mouse.up(); };
  for (const finish of ["Chrome", "Liquid", "Holo"]) {
    await record(out, `ar-${finish.toLowerCase()}`, async () => {
      await clickText(finish, 300, "[role=radio]");
      await ready(); await wait(1500);
      await clickText("Try it with the webcam", 2200);
      await dragLogo(640, 250, 560, 330); await wait(600);
      await page.mouse.wheel({ deltaY: -240 }); await wait(900);
      if (finish === "Liquid") {
        await click('button[aria-label^="Record a clip"]', 300); await wait(3500);
        await click('button[aria-label="Stop recording"]', 2200);
      } else {
        await click('button[aria-label="Take a photo"]', 2000);
      }
      await save();
      await keep(`ar-${finish.toLowerCase()}-export.${finish === "Liquid" ? "mp4" : "jpg"}`);
      await clickText("Back to the camera", 700);
      await click('button[aria-label="Close"]', 800);
    });
  }
  await h.b.close();
}

if (only.includes("neon")) await neon();
if (only.includes("neon") || only.includes("neonfiles")) await neonFiles();
if (only.includes("drones")) await drones();
if (only.includes("ar")) await ar();
console.log("files", fs.readdirSync(out));
