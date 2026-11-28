// Renders the web trailer for the site: 1280x720 H.264 (smaller file) and a JPEG poster frame.
// Usage: node scripts/web.mjs <outDir> [posterFrame]
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";

const [outDir = "out/web", posterFrame = "620"] = process.argv.slice(2);
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const composition = await selectComposition({ serveUrl, id: "Ad16x9" });
const scale = 1280 / composition.width;
await renderStill({ composition, serveUrl, frame: Number(posterFrame), output: path.resolve(outDir, "lumeo-trailer-poster.jpg"), imageFormat: "jpeg", jpegQuality: 82, scale });
console.log("poster done");
await renderMedia({ composition, serveUrl, codec: "h264", crf: 26, scale, outputLocation: path.resolve(outDir, "lumeo-trailer.mp4") });
console.log("video done");
