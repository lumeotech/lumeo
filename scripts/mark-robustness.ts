/**
 * How well /mark's hidden text lives through what a site does to a picture. Marks varied pictures from this repo (posters,
 * screenshots, materials, footage stills, a flat logo), puts each through JPEG, WebP, shrinking, a crop and a second
 * save, and counts how many still read back. Then reads the unmarked pictures, their JPEGs and random noise, where any
 * find is a false one. More pictures: pass folders or files.
 *
 *   node --experimental-strip-types scripts/mark-robustness.ts [more pictures…] [--json out.json]
 */
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp, { type Sharp } from "sharp";
import { LONG_MIN, markQuietly, readMark, type Pixels, type Trial } from "../src/lib/mark.ts";

const args = process.argv.slice(2), json = args.includes("--json") ? args.splice(args.indexOf("--json"), 2)[1] : null;
const OWN = ["public/board/lumeo-board.webp", "public/guide/first-posts.webp", "public/video/lumeo-trailer-poster.jpg", "public/surfaces/folds.webp", "public/surfaces/rings.webp", "public/materials/neon-1.webp", "public/materials/paper-2.webp", "public/materials/ocean-3.webp", "public/materials/mono-1.webp",
  "video/public/self-reported/typed.jpg", "video/public/self-reported/chain.jpg", "video/public/u48/post-16x9.png", "video/public/u48/instagram-portrait.png", "video/public/cards33/pnl-post-16x9-card-paper.png", "video/public/cards33/partnership-post-16x9-card-paper.png", "brand/x/brand-alarm/brand-alarm.png",
  "brand/x/tech-updates/4-link.png", "brand/x/tech-updates/1-colors.png", "brand/x/style-study/StudyChecks.png", "brand/x/cards/CardsAdStyle.png", "brand/x/lumeo-banner-sunset.png", "brand/video/lumeo-design-demo-still.png", "public/og/robinhood-chain-hub.png", "public/lumeo-logo-on-light.png"];
const walk = (p: string): string[] => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => walk(join(p, f))) : /\.(jpe?g|png|webp)$/i.test(p) ? [p] : []);
const files = [...OWN, ...args.flatMap(walk)];

const raw = async (s: Sharp): Promise<Pixels> => { const { data, info } = await s.ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8ClampedArray(data), width: info.width, height: info.height }; };
const img = (p: Pixels) => sharp(Buffer.from(p.data.buffer, p.data.byteOffset, p.data.length), { raw: { width: p.width, height: p.height, channels: 4 } }).removeAlpha();
const scaled = async (p: Pixels, k: number) => raw(img(p).resize(Math.round(p.width * k), Math.round(p.height * k)));
const jpeg = async (p: Pixels, quality: number) => raw(sharp(await img(p).jpeg({ quality }).toBuffer()));
const webp = async (p: Pixels, quality: number) => raw(sharp(await img(p).webp({ quality }).toBuffer()));
const crop = async (p: Pixels, k: number) => raw(img(p).extract({ left: Math.round(p.width * (1 - k) * 0.4), top: Math.round(p.height * (1 - k) * 0.7), width: Math.round(p.width * k), height: Math.round(p.height * k) }));

/** The trials the page runs on every picture it marks, here through libjpeg-turbo and libwebp as a server would. */
const send = async (p: Pixels, t: Trial) => { let q = t.size < 1 ? await scaled(p, t.size) : p; for (let i = 0; i < (t.times ?? 1); i++) q = await (t.type === "jpeg" ? jpeg : webp)(q, t.quality); return q; };

const TESTS: [string, (p: Pixels) => Promise<Pixels>][] = [
  ["PNG, untouched", async (p) => p],
  ["JPEG 90", (p) => jpeg(p, 90)], ["JPEG 80", (p) => jpeg(p, 80)], ["JPEG 70", (p) => jpeg(p, 70)], ["JPEG 60", (p) => jpeg(p, 60)],
  ["WebP 80", (p) => webp(p, 80)],
  ["WebP 60", (p) => webp(p, 60)],
  ["75% size", (p) => scaled(p, 0.75)], ["50% size", (p) => scaled(p, 0.5)],
  ["75% size, JPEG 75", async (p) => jpeg(await scaled(p, 0.75), 75)], ["50% size, JPEG 75", async (p) => jpeg(await scaled(p, 0.5), 75)],
  ["JPEG 85, then JPEG 75", async (p) => jpeg(await jpeg(p, 85), 75)], ["35% size, JPEG 75", async (p) => jpeg(await scaled(p, 0.35), 75)],
  ["Cropped to 90%, JPEG 85", async (p) => jpeg(await crop(p, 0.9), 85)], ["Cropped to 75%, JPEG 85", async (p) => jpeg(await crop(p, 0.75), 85)], ["Cropped to 90%, 75% size, JPEG 75", async (p) => jpeg(await scaled(await crop(p, 0.9), 0.75), 75)], ["Cropped to 50%, JPEG 85", async (p) => jpeg(await crop(p, 0.5), 85)],
];

const TEXT = "lumeo.studio_42", rows: Record<string, unknown>[] = [], pass = TESTS.map(() => 0);
let falseFinds = 0, falseTries = 0;
const check = (p: Pixels, what: string) => { falseTries++; const f = readMark(p); if (f) { falseFinds++; console.log("FALSE FIND", what, f); } };
for (const f of [...files]) {
  // As people post them: at most 2048 on the long side.
  const src = await raw(sharp(f).resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#fff" }));
  if (Math.max(src.width, src.height) < LONG_MIN) { files.splice(files.indexOf(f), 1); continue; } // the page turns these away
  const m = await markQuietly(src, TEXT, send), out: Pixels = { ...src, data: m.data };
  const got: boolean[] = [];
  for (const [, fn] of TESTS) got.push(readMark(await fn(out))?.text === TEXT);
  got.forEach((g, i) => { if (g) pass[i]++; });
  const name = f.split(/[\\/]/).slice(-2).join("/");
  console.log(`${name.padEnd(48)} ${`${src.width}x${src.height}`.padEnd(10)} busy ${(m.busy * 100).toFixed(0).padStart(3)}%  ${m.psnr.toFixed(1)} dB  most ${m.most}  ${got.map((g) => (g ? "+" : "-")).join("")}`);
  rows.push({ name, size: [src.width, src.height], busy: +m.busy.toFixed(3), psnr: +m.psnr.toFixed(1), most: m.most, got });
  if (!process.env.FAST) { check(src, `${name} unmarked`); check(await jpeg(src, 70), `${name} unmarked, JPEG 70`); }
}
console.log();
TESTS.forEach(([n], i) => console.log(`${n.padEnd(36)} ${pass[i]} of ${files.length}`));
if (!process.env.FAST) for (let i = 0; i < 100; i++) {
  const w = 256 + ((i * 97) % 700), h = 256 + ((i * 61) % 500), data = new Uint8ClampedArray(w * h * 4);
  for (let k = 0; k < data.length; k += 4) { const v = i % 2 ? Math.random() * 255 : 128 + Math.random() * 6; for (let c = 0; c < 3; c++) data[k + c] = i % 4 < 2 ? v : v + Math.random() * 30; data[k + 3] = 255; }
  check({ data, width: w, height: h }, `noise ${i}`);
}
console.log(`\nFalse finds: ${falseFinds} in ${falseTries} unmarked pictures and noise fields`);
if (json) writeFileSync(json, JSON.stringify({ tests: TESTS.map(([n], i) => [n, pass[i]]), of: files.length, falseFinds, falseTries, rows }, null, 1));
