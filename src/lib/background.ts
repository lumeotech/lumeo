import { colorName, hexToRgb, luminance } from "./color.ts";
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
  // 768 on the long side: at 512 the folds come out coarse. These PNGs are 0.5 to 0.85 MB, over the upscale step's 500,000
  // bytes, so jobs.ts skips that step; the shader in finish.ts enlarges them instead.
  sd15: { minSide: 256, maxSide: 768, steps: 30 },
};

export const NEGATIVE =
  "text, letters, words, numbers, logo, watermark, signature, people, face, hands, body, clothes, furniture, blurry, low quality, noisy, grainy, scratches, frame, border";

/**
 * The takes a variation walks through: a style and the seed it was tried with, on SD 1.5 with the node's own code and in
 * four kits. Free seeds gave more black pictures (the model's safety filter) and colors nobody asked for; these takes gave
 * 2 black ones in 63, which finish.ts catches.
 */
const TAKES = [["wavy layers", 0], ["wavy layers", 2], ["flowing ribbed waves", 2], ["wavy layers", 8], ["flowing ribbed waves", 5], ["wavy layers", 6], ["wavy layers", 4]] as const;

/** Largest size inside the model's limits with the format's orientation (wide formats crop the middle). */
export function workerSize(f: Pick<Format, "width" | "height">, model: ImageModel) {
  const { minSide, maxSide } = MODEL_LIMITS[model];
  const r = f.width / f.height;
  if (Math.abs(r - 1) < 0.01) return { width: maxSide, height: maxSide };
  // Tall formats use the same rule turned on its side: the long side is maxSide, the short side follows the ratio.
  const short = Math.max(minSide, Math.round(maxSide / (r > 1 ? r : 1 / r) / 64) * 64);
  return r > 1 ? { width: maxSide, height: short } : { width: short, height: maxSide };
}

/** Deterministic: the same palette, format, model and seed give the same job. */
export function backgroundJob(palette: string[], f: Pick<Format, "width" | "height">, model: ImageModel, seed: number): ImageJobParams {
  const [ground, accent = ground, , extra] = palette, dark = luminance(hexToRgb(ground)) < 0.4;
  const [style, noise] = TAKES[(seed >>> 0) % TAKES.length];
  const colors = [...new Set([accent, extra].filter(Boolean).map(colorName))].join(" and ");
  const prompt = `abstract ${colors} ${style}, smooth 3d curves, ${colorName(ground)} background, glossy, octane render, desktop wallpaper`;
  return { model, prompt, negative: `${NEGATIVE}, ${dark ? "white" : "black"}`, ...workerSize(f, model), steps: MODEL_LIMITS[model].steps, guidance: 7, seed: noise };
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

/**
 * Workers AI, the labelled fallback (GPU nodes go first): FLUX.1 schnell takes only a prompt and a step count (no size,
 * seed or negative prompt) and answers with one 1024² JPEG as base64 within the same request. About 58 neurons an
 * image at 4 steps, so the free 10,000 neurons a day cover about 170 backgrounds; wide formats crop the middle.
 */
export const WORKERS_AI_MODEL = "@cf/black-forest-labs/flux-1-schnell";
export const WORKERS_AI_STEPS = 4;

/** The model's whole input: the job's prompt with the negative prompt folded in, since FLUX.1 schnell has none. */
export function fluxInput(p: Pick<ImageJobParams, "prompt">) {
  return { prompt: `${p.prompt}, no letters, no logos, no people`.slice(0, 2048), steps: WORKERS_AI_STEPS };
}

/** The base64 JPEG from the model's answer, or null when it is anything else (base64 of a JPEG starts with /9j/). */
export function fluxImage(out: unknown): string | null {
  const image = (out as { image?: unknown } | null)?.image;
  if (typeof image !== "string" || image.length < 1000 || image.length > 8_000_000) return null;
  return image.startsWith("/9j/") && /^[A-Za-z0-9+/]+={0,2}$/.test(image) ? image : null;
}
