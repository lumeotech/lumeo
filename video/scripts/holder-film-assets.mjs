// Pictures for HolderFilm.tsx: the site's own board (public/board) and the brand board's renders (brand/x/brand-board in
// commit d986973, not on main).
// Run from video/: node scripts/holder-film-assets.mjs <folder with the brand-board files>
import { copyFileSync, mkdirSync } from "node:fs";
import sharp from "sharp";

const from = process.argv[2], to = "public/holder-film";
mkdirSync(to, { recursive: true });
// overview-11-kits.jpg is a 3 x 4 sheet: each board's column, row and the pixels it starts at
const X = [23, 1147, 2271], Y = [23, 665, 1309, 1952];
const BOARDS = { ocean: [1, 0], forest: [0, 1], candy: [1, 1], neon: [2, 1], paper: [0, 2], midnight: [1, 2], lime: [2, 2], sunset: [0, 3] };
for (const [name, [c, r]] of Object.entries(BOARDS))
  await sharp(`${from}/overview-11-kits.jpg`).extract({ left: X[c], top: Y[r], width: 1102, height: 620 }).webp({ quality: 90 }).toFile(`${to}/${name}.webp`);
await sharp(`${from}/board-signal.png`).resize(1600).webp({ quality: 90 }).toFile(`${to}/signal.webp`);
await sharp("../public/board/lumeo-board.webp").webp({ quality: 90 }).toFile(`${to}/board.webp`);
copyFileSync(`${from}/board-lumeo-loop-16x9.mp4`, `${to}/lumeo.mp4`);
