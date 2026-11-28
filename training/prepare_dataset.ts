// Builds the training set for the Lumeo background LoRA.
// Usage: node --experimental-strip-types training/prepare_dataset.ts <approved dir> <out dir>
//
// <approved dir> holds background renders that passed review, each as name.png with a name.json sidecar:
//   { "palette": ["#0B0A0A", "#FF6B35", "#F4F1EA"], "format": "post-16x9", "source": "lumeo-render" }
// Only renders Lumeo produced itself are allowed (source "lumeo-render"): no uploaded logos, no customer files.
// Output: the images copied as-is plus metadata.jsonl in the layout the diffusers LoRA example reads
// ({"file_name": ..., "text": ...}), with captions built from the palette's color names.
import fs from "node:fs";
import path from "node:path";
import { colorName } from "../src/lib/color.ts";

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error("usage: prepare_dataset.ts <approved dir> <out dir>"); process.exit(1); }
fs.mkdirSync(out, { recursive: true });

const TRIGGER = "lumeo style";
const rows: string[] = [];
let skipped = 0;
for (const f of fs.readdirSync(src).filter((x) => x.endsWith(".png"))) {
  const side = path.join(src, f.replace(/\.png$/, ".json"));
  if (!fs.existsSync(side)) { skipped++; continue; }
  const meta = JSON.parse(fs.readFileSync(side, "utf8")) as { palette?: string[]; source?: string };
  if (meta.source !== "lumeo-render" || !Array.isArray(meta.palette) || !meta.palette.length) { skipped++; continue; }
  const names = [...new Set(meta.palette.map(colorName))];
  const text = `${TRIGGER}, abstract brand background, soft light and depth, empty space for a headline, no text, no logo, colors: ${names.join(", ")}`;
  fs.copyFileSync(path.join(src, f), path.join(out, f));
  rows.push(JSON.stringify({ file_name: f, text }));
}
fs.writeFileSync(path.join(out, "metadata.jsonl"), rows.join("\n") + "\n");
console.log(`${rows.length} images, ${skipped} skipped → ${out}`);
