import { markOf, type Mark } from "@/lib/logo-mark";
import { bySeat, type SizeId } from "@/lib/stands";

/** The word drawn big in the site's display type and read like a logo; a small stand spells it seat by seat instead. */
export async function wordFor(size: SizeId, word: string): Promise<Mark | string | null> {
  if (bySeat(size)) return word;
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-display") || "sans-serif", px = 240, font = `800 ${px}px ${family}`;
  await document.fonts.load(font, word).catch(() => null);
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!, set = () => { g.font = font; g.letterSpacing = "6px"; g.textBaseline = "alphabetic"; };
  set();
  const m = g.measureText(word), up = Math.ceil(m.actualBoundingBoxAscent), left = Math.ceil(m.actualBoundingBoxLeft);
  c.width = left + Math.ceil(m.actualBoundingBoxRight) - 6; c.height = up + Math.ceil(m.actualBoundingBoxDescent);
  set();
  g.fillText(word, left, up);
  return markOf({ w: c.width, h: c.height, rgba: g.getImageData(0, 0, c.width, c.height).data }, ["#000000"]);
}
