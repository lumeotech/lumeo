import { colorName } from "./color.ts";
import type { Format } from "./formats.ts";

/**
 * Step 3 of the pipeline ("Generate"): the background job sent to a GPU worker. It carries everything the worker
 * needs (model, prompt, palette, size, seed) and nothing else: no logo, no headline, no kit name. The prompt asks for
 * an empty abstract scene and the negative prompt rules out text and logos, because the layout engine draws those.
 */
export type ImageModel = "sdxl" | "sd15";

export type ImageJobParams = {
  model: ImageModel;
  prompt: string;
  negative: string;
  width: number;
  height: number;
  steps: number;
  guidance: number;
  seed: number;
};

/** GpuNode IMAGE_LIMITS (node/src/protocol.ts): sides in steps of 64. */
export const MODEL_LIMITS: Record<ImageModel, { minSide: number; maxSide: number; steps: number }> = {
  sdxl: { minSide: 768, maxSide: 1024, steps: 25 },
  sd15: { minSide: 256, maxSide: 768, steps: 20 },
};

export const NEGATIVE =
  "text, letters, words, typography, numbers, logo, watermark, signature, caption, label, people, faces, hands, cluttered, noisy, blurry, low quality";

const STYLES = ["soft abstract gradient", "flowing abstract shapes", "minimal geometric abstract", "smooth layered paper waves"];

/** Largest size inside the model's limits with the format's orientation (wide formats crop the middle). */
export function workerSize(f: Pick<Format, "width" | "height">, model: ImageModel) {
  const { minSide, maxSide } = MODEL_LIMITS[model];
  const r = f.width / f.height;
  if (Math.abs(r - 1) < 0.01) return { width: maxSide, height: maxSide };
  // Tall formats use the same rule turned on its side: the long side is maxSide, the short side follows the ratio.
  const short = Math.max(minSide, Math.floor(maxSide / (r > 1 ? r : 1 / r) / 64) * 64);
  return r > 1 ? { width: maxSide, height: short } : { width: short, height: maxSide };
}

/** Deterministic: the same palette, format, model and seed give the same job. */
export function backgroundJob(palette: string[], f: Pick<Format, "width" | "height">, model: ImageModel, seed: number): ImageJobParams {
  const names = [...new Set(palette.map(colorName))];
  const style = STYLES[seed % STYLES.length];
  const prompt = `${style} background, color palette of ${names.join(", ")}, ${names[0]} dominant, smooth lighting, clean composition with calm empty areas, no text, high quality`;
  return { model, prompt, negative: NEGATIVE, ...workerSize(f, model), steps: MODEL_LIMITS[model].steps, guidance: 7, seed: seed >>> 0 };
}

/**
 * GpuNode listed price in micro-USDG (priceSpec in node/src/protocol.ts): SDXL 0.012 USDG for 1024² at 25 steps,
 * SD 1.5 0.004 USDG for 512² at 20 steps, both scaled by pixels × steps, with a floor. The network may match a
 * cheaper node; this is the most a job is charged, and only once it is verified.
 */
export function listedMicroUsdg(p: Pick<ImageJobParams, "model" | "width" | "height" | "steps">) {
  if (p.model === "sdxl") return Math.max(4_000, Math.round((12_000 * p.width * p.height * p.steps) / (1024 * 1024 * 25)));
  return Math.max(1_000, Math.round((4_000 * p.width * p.height * p.steps) / (512 * 512 * 20)));
}
