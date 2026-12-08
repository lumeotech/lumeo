"use client";

import { formatById, type FormatId } from "@/lib/formats";
import { SAMPLE_KIT, palette } from "@/lib/kit";
import { planLayouts, type BgStyle, type Variant } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { drawLayout, loadAssets, type Background } from "./render";

/**
 * The visuals that orbit the hero: real engine output, planned by the same layout engine the studio uses with
 * Lumeo's own kit, in every format, and drawn on canvases the 3D scene uses as textures. Loaded lazily with the scene.
 */
const CARDS: { format: FormatId; line: string; seed: number; style: BgStyle; variant?: Variant }[] = [
  { format: "x-banner", line: "One brand. Every visual.", seed: 3, style: "glow", variant: "stack" },
  { format: "story", line: "Launch day: the studio opens", seed: 11, style: "orbit", variant: "center" },
  { format: "post-16x9", line: "Weekly update: three new formats shipped", seed: 5, style: "mesh" },
  { format: "square", line: "Proof links are live", seed: 14, style: "orbit", variant: "center" },
  { format: "link-preview", line: "API v1: a sentence in, a layout out", seed: 16, style: "calm" },
  { format: "post-16x9", line: "Release notes: v2.1 is out", seed: 12, style: "glow", variant: "center" },
];

export type HeroCard = { canvas: HTMLCanvasElement; aspect: number };

export async function heroCards(maxSide = 640): Promise<HeroCard[]> {
  const pal = palette(SAMPLE_KIT);
  const out: HeroCard[] = [];
  for (const c of CARDS) {
    const f = formatById(c.format);
    if (!f) continue;
    const all = planLayouts(SAMPLE_KIT, f, parseAnnouncement(c.line), c.seed);
    const l = all.find((x) => x.pass && (!c.variant || x.variant === c.variant)) ?? all.find((x) => x.pass) ?? all[0];
    if (!l) continue;
    const bg: Background = { imageUrl: null, palette: pal, seed: c.seed, style: c.style };
    const k = maxSide / Math.max(l.width, l.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(l.width * k);
    canvas.height = Math.round(l.height * k);
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    ctx.scale(k, k);
    try {
      drawLayout(ctx, l, await loadAssets(l, SAMPLE_KIT.logo.src, bg), bg);
    } catch {
      continue;
    }
    out.push({ canvas, aspect: l.width / l.height });
  }
  return out;
}
