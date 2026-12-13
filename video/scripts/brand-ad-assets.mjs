// Pictures for the wall in BrandAd.tsx: its worlds without words, and the coin on a clear ground.
// Run from video/: node scripts/brand-ad-assets.mjs  ->  public/brand-ad/*.webp
import { execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

const out = new URL("../public/brand-ad/", import.meta.url), dir = mkdtempSync(join(tmpdir(), "brand-ad-"));
mkdirSync(out, { recursive: true });
execSync(`npx remotion render src/index-brand-ad.tsx Assets "${dir}" --sequence --image-format=png --gl=angle --config=remotion.site.config.js`, { stdio: "inherit" });
const files = readdirSync(dir).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
for (const [i, f] of files.entries()) {
  const img = sharp(join(dir, f)), last = i === files.length - 1;
  const to = (name) => decodeURIComponent(new URL(name, out).pathname).replace(/^\/(\w:)/, "$1");
  if (last) await img.extract({ left: 420, top: 0, width: 1080, height: 1080 }).resize(540).webp({ quality: 90 }).toFile(to("coin.webp"));
  else await img.extract({ left: 420, top: 0, width: 1080, height: 1080 }).resize(800).webp({ quality: 86 }).toFile(to(`world-${i}.webp`));
}
rmSync(dir, { recursive: true });
console.log(files.length, "pictures");
