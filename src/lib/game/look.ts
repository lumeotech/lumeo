import { contrast, hexToRgb, luminance, type RGB } from "../color.ts";
import { shaderScene } from "../shader-scene.ts";
import { seedOf } from "./rules.ts";

/** What a kit's world is made of: its own scene behind the course, its colors on the walls, and how the walls are cut and polished. */
export type Look = { seed: number; scene: string; palette: string[]; ground: string; text: string; light: boolean; walls: string[]; cut: 0 | 1 | 2 | 3; metal: number };

const far = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** `ink`: the logo's main color, so no wall hides it. */
export function lookOf(name: string, colors: string[], scene: string | null, ink: string): Look {
  const seed = seedOf(`${name}|${colors.join()}`), [ground, accent, text, extra] = colors, readable = contrast(text, ground) >= 4.5 ? text : contrast("#FFFFFF", ground) >= contrast("#0B0A0A", ground) ? "#FFFFFF" : "#0B0A0A";
  const own = [accent, ...(extra ? [extra] : []), text].filter((c) => far(hexToRgb(c), hexToRgb(ground)) > 70);
  // Walls in the logo's own color come last, not first.
  const walls = [...own.filter((c) => far(hexToRgb(c), hexToRgb(ink)) > 90), ...own.filter((c) => far(hexToRgb(c), hexToRgb(ink)) <= 90)];
  return { seed, scene: shaderScene(colors, 0, scene).src, palette: colors, ground, text: readable, light: luminance(hexToRgb(ground)) > 0.4, walls: walls.length ? walls : [readable], cut: (seed % 4) as Look["cut"], metal: 0.25 + ((seed >>> 8) % 100) / 100 * 0.55 };
}
