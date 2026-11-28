import type { Layout } from "./layout.ts";
import WEIGHTS from "./ranker-weights.json" with { type: "json" };

/**
 * The layout ranker: a tiny linear model that orders the engine's candidate layouts so the one people are most likely
 * to keep comes first. It only reorders layouts that already passed the brand checks; it never draws or moves
 * anything. Weights live in ranker-weights.json and are retrained offline by scripts/train-ranker.mjs from opt-in
 * studio events (which layout was shown, which was downloaded, how it was edited).
 */

export const FEATURES = [
  "bias", "stack", "center", "panel", "logoArea", "textArea", "headSize", "textCenterX", "textCenterY", "whitespace", "lines", "aspect",
] as const;
export type FeatureVector = number[];

export function features(l: Layout): FeatureVector {
  const area = l.width * l.height;
  const safeArea = l.safe.w * l.safe.h || area;
  let logoArea = 0, textArea = 0, headSize = 0, lines = 0, tx = 0.5, ty = 0.5, tw = 0;
  for (const x of l.layers) {
    if (x.type === "logo") logoArea += x.rect.w * x.rect.h;
    if (x.type === "text") {
      const b = x.block;
      textArea += b.box.w * b.box.h;
      lines += b.lines.length;
      if (b.role === "headline") headSize = b.size / l.height;
      const w = b.box.w * b.box.h;
      tx = (tx * tw + ((b.box.x + b.box.w / 2) / l.width) * w) / (tw + w || 1);
      ty = (ty * tw + ((b.box.y + b.box.h / 2) / l.height) * w) / (tw + w || 1);
      tw += w;
    }
  }
  return [
    1,
    l.variant === "stack" ? 1 : 0,
    l.variant === "center" ? 1 : 0,
    l.variant === "panel" ? 1 : 0,
    logoArea / area,
    textArea / area,
    headSize,
    tx,
    ty,
    Math.max(0, 1 - (logoArea + textArea) / safeArea),
    lines / 6,
    Math.min(3, l.width / l.height) / 3,
  ];
}

export const weights: number[] = (WEIGHTS as { weights: number[] }).weights;

export function score(f: FeatureVector, w: number[] = weights) {
  return f.reduce((s, v, i) => s + v * (w[i] ?? 0), 0);
}

/** Passing layouts first, then by score; the original order breaks ties so results stay deterministic. */
export function rank(ls: Layout[], w: number[] = weights): Layout[] {
  return ls
    .map((l, i) => ({ l, i, s: score(features(l), w) }))
    .sort((a, b) => Number(b.l.pass) - Number(a.l.pass) || b.s - a.s || a.i - b.i)
    .map((x) => x.l);
}
