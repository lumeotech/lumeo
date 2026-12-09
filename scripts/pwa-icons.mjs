// Makes the installed app's icons (update 25) from Lumeo's mark in public/lumeo-icon.svg:
//   node scripts/pwa-icons.mjs  ->  public/icons/*.png
// "any" icons are the mark on a rounded ink tile (transparent corners); the maskable one is full-bleed ink with the
// mark inside the 80% safe circle, so a launcher can cut it to any shape; the Apple icon is a square tile.
import { mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";

const INK = "#0B0A0A";
const svg = readFileSync("public/lumeo-icon.svg", "utf8");
const inner = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");

/** The mark at `scale` of the tile, centred, on an ink tile with corner radius `radius` (share of the side). */
const tile = (scale, radius) => {
  const off = (1024 * (1 - scale)) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">` +
    `<rect width="1024" height="1024" rx="${1024 * radius}" fill="${INK}"/>` +
    `<g transform="translate(${off} ${off}) scale(${scale})">${inner}</g></svg>`;
};

mkdirSync("public/icons", { recursive: true });
const out = [
  ["icon-96.png", 96, tile(0.86, 0.22)],
  ["icon-192.png", 192, tile(0.86, 0.22)],
  ["icon-512.png", 512, tile(0.86, 0.22)],
  ["icon-maskable-512.png", 512, tile(0.7, 0)],
  ["apple-touch-icon.png", 180, tile(0.8, 0)],
];
for (const [name, size, src] of out) {
  await sharp(Buffer.from(src)).resize(size, size).png({ compressionLevel: 9 }).toFile(`public/icons/${name}`);
  console.log(`public/icons/${name} ${size}×${size}`);
}
