// Redraws /public/materials (see src/lib/materials.ts) after a ready-made kit's colors or the scenes' shader change.
// node scripts/draw-materials.mjs <folder with playwright-core installed>
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";
import sharp from "sharp";
import { KITS, TAKES } from "../src/lib/materials.ts";
import { shaderScene } from "../src/lib/shader-scene.ts";

const [dir] = process.argv.slice(2);
if (!dir) throw new Error("Give the folder that has playwright-core");
const { chromium } = createRequire(resolve(dir, "package.json"))("playwright-core");
const { outputFiles } = await build({ entryPoints: ["src/lib/shader-scene.ts"], bundle: true, write: false, format: "iife", globalName: "lumeo", platform: "browser" });
const browser = await chromium.launch({ channel: "chrome", args: ["--ignore-gpu-blocklist", "--use-angle=d3d11"] });
try {
  const p = await browser.newPage();
  await p.addScriptTag({ content: outputFiles[0].text });
  for (const k of KITS) for (let n = 1; n <= TAKES; n++) {
    // The same picture Studio draws for this take, so the poster does not change when the drawn one arrives.
    const colors = k.colors.split(","), { src } = shaderScene(colors, (n - 2 + TAKES) % TAKES);
    const png = await p.evaluate(([s, c]) => { const x = globalThis.lumeo.openShader(s, c); x.draw(1); const u = x.canvas.toDataURL("image/png"); x.close(); return u; }, [src, colors]);
    writeFileSync(`public/materials/${k.id}-${n}.webp`, await sharp(Buffer.from(png.split(",")[1], "base64")).resize(960).webp({ quality: 74 }).toBuffer());
  }
  console.log(`${KITS.length * TAKES} pictures drawn`);
} finally {
  await browser.close();
}
