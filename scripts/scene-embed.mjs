// Builds public/scene.js, the moving background for other websites, from src/lib/scene-embed.ts. Runs before `next dev`
// and every build. Not committed.
import { buildSync } from "esbuild";

buildSync({ entryPoints: ["src/lib/scene-embed.ts"], bundle: true, minify: true, format: "iife", target: "es2022", outfile: "public/scene.js" });
