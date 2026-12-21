// Builds Brand type's fonts, reads the files back and sets them on one sheet, for looking closely at letters, spacing and kerning:
// node --no-warnings --experimental-strip-types scripts/type-specimen.mjs out.png [style|all] ["line one" "line two" ...]   (SIZE=120 for the size)
import { parse } from "opentype.js/dist/opentype.mjs";
import sharp from "sharp";
import { buildFont } from "../src/lib/type/font-file.ts";
import { STYLES } from "../src/lib/type/spec.ts";

const LINES = ["ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz", "0123456789 $€£¥%&@# ?!.,:;“”‘’", "()[]{}/\\|*+=×<>~^°•… ¿¡ -–—_", "Hamburgefonstiv AVATAR To Type. Way", "Quick wizards jumped over five boxes"];
const [out, only = "all", ...own] = process.argv.slice(2), size = +(process.env.SIZE ?? 120), W = 2600, k = size / 1000;
let y = 0, svg = "";
for (const s of STYLES.filter((s) => only === "all" || s.id === only)) {
  const font = parse(buildFont(s.spec, s.name).buffer);
  y += size * 0.35;
  for (const line of own.length ? own : LINES) {
    let x = 40, last = null;
    y += size * 1.12;
    for (const ch of line) {
      const g = font.charToGlyph(ch);
      if (last) x += font.getKerningValue(last, g) * k;
      if (x + g.advanceWidth * k > W - 20) { x = 40; y += size * 1.12; }
      svg += `<path transform="translate(${x.toFixed(2)} ${y}) scale(${k} ${-k})" d="${g.path.commands.map((c) => c.type + (c.type === "Z" ? "" : [c.x1, c.y1, c.x2, c.y2, c.x, c.y].filter((n) => n !== undefined).join(" "))).join("")}"/>`;
      x += g.advanceWidth * k; last = g;
    }
  }
  y += size * 0.35;
}
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Math.round(y)}"><rect width="100%" height="100%" fill="#fff"/>${svg}</svg>`)).png().toFile(out);
