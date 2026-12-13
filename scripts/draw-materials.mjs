// Redraws /public/materials (see src/lib/materials.ts) after a ready-made kit's logo or colors change.
// Start `npm run dev`, then: node scripts/draw-materials.mjs <folder with playwright-core installed> [http://localhost:3000]
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import sharp from "sharp";

const [dir, base = "http://localhost:3000"] = process.argv.slice(2);
if (!dir) throw new Error("Give the folder that has playwright-core");
const { chromium } = createRequire(resolve(dir, "package.json"))("playwright-core"), page = "src/app/draw-materials";
mkdirSync(page, { recursive: true });
copyFileSync("scripts/materials-page.tsx", `${page}/page.tsx`);
const browser = await chromium.launch({ channel: "msedge", args: ["--ignore-gpu-blocklist"] });
try {
  const p = await browser.newPage();
  await p.goto(`${base}/draw-materials`, { timeout: 180_000 });
  await p.waitForSelector("main[data-ready='1']", { state: "attached", timeout: 180_000 });
  const pics = await p.evaluate(() => [...document.querySelectorAll("main img")].map((i) => [i.id, i.src]));
  for (const [id, src] of pics) writeFileSync(`public/materials/${id}.webp`, await sharp(Buffer.from(src.split(",")[1], "base64")).webp({ quality: 72 }).toBuffer());
  console.log(`${pics.length} pictures drawn`);
} finally {
  await browser.close();
  rmSync(page, { recursive: true, force: true });
  rmSync(".next/dev/types/app/draw-materials", { recursive: true, force: true }); // left behind, it fails the next build
}
