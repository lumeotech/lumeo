// Renders review stills: node scripts/stills.mjs <composition> <frame,frame,...> [outDir]
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";

const [id = "Ad16x9", frames = "60", outDir = "out/stills"] = process.argv.slice(2);
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const composition = await selectComposition({ serveUrl, id });
for (const f of frames.split(",").map(Number)) {
  const output = path.resolve(outDir, `${id}-${String(f).padStart(3, "0")}.png`);
  await renderStill({ composition, serveUrl, frame: f, output, scale: 0.5 });
  console.log("still", output);
}
