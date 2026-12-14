// The material for the Cast film (src/CastFilm.tsx).
// node scripts/record-cast.mjs <playwright dir> turns          one logo turning in each look, from lib/cast.ts with a closer, wider camera
//   for another project: turns <name> <logo file> <ground,accent,text,extra>, saved as public/cast/<name>-<look>.mp4
// node scripts/record-cast.mjs <playwright dir> clips [base]   six brands' videos, as Studio itself exports them
// node scripts/record-cast.mjs <playwright dir> own [base]     three logo files uploaded to the untouched sample kit, for CastColors
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const [, , pw, what, base = "https://lumeo.technology"] = process.argv, [, , , , name, logoFile, kitColors] = process.argv, root = path.resolve(import.meta.dirname, "../.."), out = path.resolve(import.meta.dirname, "../public/cast");
const ffmpeg = process.env.FFMPEG ?? path.resolve(import.meta.dirname, "../node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe");
const { chromium } = createRequire(path.join(pw, "x.js"))("playwright-core");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu"] });

if (what === "turns") {
  const LOOKS = { chrome: "folds", liquid: "swirls", satin: "folds", holo: "rings" }, KIT = logoFile ? kitColors.split(",") : ["#0D1B2A", "#3DDC97", "#F2F5FA", "#5B8CFF"], LOGO = logoFile ? `data:image/${logoFile.endsWith(".svg") ? "svg+xml" : "png"};base64,${fs.readFileSync(logoFile).toString("base64")}` : "/kits/midnight.svg", FRAMES = 344;
  const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error(`lib/cast.ts changed: ${a}`); return s.replace(a, () => b); };
  let js = createRequire(path.join(root, "package.json"))("esbuild").buildSync({ entryPoints: [path.join(root, "src/lib/cast.ts")], bundle: true, format: "iife", globalName: "Cast", write: false }).outputFiles[0].text;
  // A wide frame with the logo large and right of the middle, turning steadily: uAt is its angle here.
  js = swap(js, "canvas.width = canvas.height = size;", "canvas.width = 1920; canvas.height = 1080;");
  js = swap(js, `gl.uniform2f(at("uSize"), size, size);`, `gl.uniform2f(at("uSize"), 1920, 1080);`);
  js = swap(js, "gl.viewport(0, 0, size, size);", "gl.viewport(0, 0, 1920, 1080);");
  js = swap(js, "vec3(uv * mix(0.45, 0.36, uWide), -1.0)", "vec3(uv * 0.27 - vec2(0.0925, 0.0), -1.0)");
  js = swap(js, "float y = mix(-0.5, -0.24, uWide) + s * mix(1.45, 0.95, uWide), x = mix(0.2, 0.12, uWide) + s * 0.25;", "float y = mix(0.85, -0.62, uAt), x = 0.16;");
  const server = http.createServer((q, r) => {
    const file = path.join(root, "public", new URL(q.url, "http://x").pathname);
    if (q.url === "/") { r.setHeader("content-type", "text/html"); return r.end("<body></body>"); }
    if (!fs.existsSync(file)) { r.statusCode = 404; return r.end(); }
    r.setHeader("content-type", file.endsWith(".svg") ? "image/svg+xml" : "image/webp");
    r.end(fs.readFileSync(file));
  }).listen(0);
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.addScriptTag({ content: js });
  for (const [look, file] of Object.entries(LOOKS)) {
    await page.evaluate(async ([look, file, kit, logo]) => { window.scene?.close(); window.scene = await Cast.openCast(logo, { src: `/surfaces/${file}.webp`, look }, kit); }, [look, file, KIT, LOGO]);
    const enc = spawn(ffmpeg, ["-nostdin", "-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", "60", "-i", "pipe:0", "-c:v", "libx264", "-crf", "14", "-g", "15", "-pix_fmt", "yuv420p", path.join(out, `${logoFile ? name : "turn"}-${look}.mp4`)].filter((a) => a !== "-nostdin"), { stdio: ["pipe", "inherit", "inherit"] });
    for (let i = 0; i < FRAMES; i++) {
      const jpg = await page.evaluate((at) => { window.scene.draw(at); return window.scene.canvas.toDataURL("image/jpeg", 0.96).split(",")[1]; }, i / (FRAMES - 1));
      if (!enc.stdin.write(Buffer.from(jpg, "base64"))) await new Promise((ok) => enc.stdin.once("drain", ok));
    }
    enc.stdin.end();
    await new Promise((ok) => enc.once("close", ok));
    console.log(look, fs.statSync(path.join(out, `${logoFile ? name : "turn"}-${look}.mp4`)).size);
  }
  server.close();
} else {
  const TAKES = [
    ["lumeo", null, "Chrome", "Cast is live: your logo in 3D"], ["forest", "Forest", "Liquid", "Community call on Friday"], ["neon", "Neon", "Holo", "Partner week starts Monday"],
    ["paper", "Paper", "Satin", "Verified builds are here"], ["signal", "Signal", "Chrome", "We passed 10,000 builders"], ["lime", "Lime", "Liquid", "The roadmap is out"],
  ];
  const svg = (name) => ({ name: `${name}.svg`, mimeType: "image/svg+xml", buffer: fs.readFileSync(path.join(root, `public/kits/${name}.svg`)) });
  const word = () => createRequire(path.join(root, "package.json"))("sharp")(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="820" height="220"><text x="20" y="150" font-family="Arial Black" font-size="120" font-weight="900" fill="#111">northwind</text></svg>`)).trim().png().toBuffer();
  const OWN = [
    ["own-1", null, "Chrome", "Drop in your logo", svg("signal")], ["own-2", null, "Holo", "It brings its own colors", svg("candy")],
    ["own-3", null, "Satin", "Wordmarks work too", { name: "northwind.png", mimeType: "image/png", buffer: await word() }],
  ];
  for (const [id, kit, look, text, logo] of what === "own" ? OWN : TAKES) {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })).newPage();
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => console.log("[page]", e.message));
    await page.goto(`${base}/studio`, { timeout: 120_000 });
    await page.waitForTimeout(3500);
    await page.locator("#sentence").fill(text);
    if (kit) {
      await page.getByRole("button", { name: /^Brand kit/ }).last().click();
      await page.getByRole("button", { name: `Add the ${kit} kit` }).click();
      await page.waitForTimeout(1000);
    }
    if (logo) {
      await page.locator('input[aria-label^="Upload a logo"]').setInputFiles(logo);
      await page.getByText("Your kit now has your logo's colors").waitFor();
      await page.waitForTimeout(1000);
    }
    await page.getByRole("button", { name: /^Cast/ }).first().click();
    await page.getByRole("button", { name: look, exact: true }).click();
    await page.locator('#studio-canvas svg image[href^="blob:"]').first().waitFor({ state: "attached" });
    await page.getByRole("radio", { name: /video/i }).or(page.getByRole("button", { name: /^Video$/i })).first().click();
    const [file] = await Promise.all([page.waitForEvent("download", { timeout: 280_000 }), page.getByRole("button", { name: /^Download video/i }).first().click()]);
    await file.saveAs(path.join(out, `${id}.mp4`));
    console.log(id, look, file.suggestedFilename(), fs.statSync(path.join(out, `${id}.mp4`)).size);
    await page.context().close();
  }
}
await browser.close();
process.exit();
