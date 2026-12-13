import { palette, SAMPLE_KIT, type Kit } from "./kit.ts";
import type { Layout } from "./layout.ts";
import { STARTER_KITS } from "./starter-kits.ts";

/**
 * Ready pictures of the brand board's material (brand-material.ts) for the sample kit and the ready-made kits, a few
 * takes each, under /public/materials. They are drawn from the kit's own logo and colors, so a kit that changed either
 * has none and its posters use the flat patterns. scripts/draw-materials.mjs draws them again.
 */
const TAKES: Record<string, number> = { lumeo: 4, midnight: 3, paper: 3, neon: 3, forest: 3, signal: 3, sunset: 3, ocean: 3, mono: 3, candy: 3, lime: 3 };

const KITS = [{ id: "lumeo", logo: SAMPLE_KIT.logo.src, colors: palette(SAMPLE_KIT).join() }, ...STARTER_KITS.map((k) => ({ id: k.id, logo: k.logo.src, colors: k.colors.join() }))];

/** The picture for a kit and a seed, or null when the kit has none. */
export function materialOf(kit: Kit, seed: number): string | null {
  const k = KITS.find((x) => x.logo === kit.logo.src && x.colors === palette(kit).join().toUpperCase());
  return k ? `/materials/${k.id}-${(seed % TAKES[k.id]) + 1}.webp` : null;
}

/** A planned card with the material in place of its drawn background. Its text sits on the panel, checked against any picture. */
export function onMaterial(l: Layout, src: string | null): Layout {
  if (!src || !l.usesBackground) return l;
  const picture = { type: "image" as const, rect: { x: 0, y: 0, w: l.width, h: l.height }, src, radius: 0, opacity: 1 };
  return { ...l, usesBackground: false, layers: [picture, ...l.layers.filter((x) => x.type !== "background")] };
}
