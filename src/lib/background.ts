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
 * Scenes: the pictures Studio asks a GPU node for, each with the kind of news it suits. They are asked for in black and
 * white under hard light, because finish.ts turns light and dark into the kit's own colors: one picture fits any brand.
 * `job` is a render of it that Lumeo keeps under /public/scenes, so every kit starts with one, at once and for free.
 */
export const SCENES = [
  { id: "peaks", name: "Peaks", prompt: "layered mountain ridges in mist, sharp peaks, telephoto", suits: /milestone|reach|passed|crossed|record|holders|users|growth|grew|all[- ]time|top \d|\d%/i, job: "0xce08c709d1bb224d09152d9e56e97a4efc4673d15230d68b93807b2aa0ab685f" },
  { id: "canyon", name: "Canyon", prompt: "slot canyon, smooth flowing sandstone walls, light beam", suits: /partner|collab|integrat|bridge|join|together|welcome|\bwith\b/i, job: "0x0d08fad8fdb776b16bae149cb843e036245ac93b2e74dfcccd616d7d7f074250" },
  { id: "stairs", name: "Stairs", prompt: "spiral staircase seen from below, curved concrete architecture", suits: /roadmap|upgrade|update|version|\bv\d|phase|step|next|build/i, job: "0x23df70a5f71eca95ed63baefd60dac1f26c91cdfdac232011bf4aeaebe871742" },
  { id: "agate", name: "Agate", prompt: "cut agate slice, concentric bands, macro", suits: /audit|secur|verif|lock|proof|safe|protect|brand/i, job: "0xca7c4241b3acea3b4a6832c3f1ddce4c6d72344e8a1c261b3b8438314dd23c0a" },
  { id: "dunes", name: "Dunes", prompt: "sand dunes from above, many sharp knife edge ridges", suits: /community|event|season|soon|thank|\bgm\b|recap/i, job: "0x17ceca0faf74e0a3682898ae96762055dbd7c029d95a475ab78ee2c27534c9d8" },
  { id: "wave", name: "Wave", prompt: "giant ocean wave breaking, curling crest, spray", suits: /launch|live|release|ship|open|start|new/i, job: "0xf80821e193409a05306a558085832519f067f52f4b8e19799bc3e0e2b49de436" },
] as const;
export type SceneId = (typeof SCENES)[number]["id"];
const LIGHT = "black and white photography, dramatic side light, deep black shadows, high contrast, minimal, sharp focus, 8k";

/** The scene Lumeo picks for a sentence: the one whose word comes first in it, or the wave. */
export function sceneFor(text: string): SceneId {
  const hits = SCENES.map((s) => ({ id: s.id, at: text.search(s.suits) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at);
  return hits[0]?.id ?? "wave";
}

/**
 * The kept render a post starts with: the one for its sentence, then each variation (the seed) the next one. Every
 * seventh has none and shows the poster's flat pattern.
 */
export function readyScene(text: string, seed: number) {
  const n = SCENES.length, turn = (((seed - 1) % (n + 1)) + n + 1) % (n + 1);
  const s = turn < n ? SCENES[(SCENES.findIndex((x) => x.id === sceneFor(text)) + turn) % n] : null;
  return s && { id: s.id, src: `/scenes/${s.id}.webp`, job: s.job };
}

/** One scene as a job: a square, so it fills a poster's field and covers every format. The sentence and the kit stay out of it. */
export function sceneJob(scene: SceneId, model: ImageModel, seed: number): ImageJobParams {
  const side = MODEL_LIMITS[model].maxSide;
  return { model, prompt: `${SCENES.find((s) => s.id === scene)!.prompt}, ${LIGHT}`, negative: `${NEGATIVE}, collage, buildings, birds`, width: side, height: side, steps: MODEL_LIMITS[model].steps, guidance: 7, seed: seed >>> 0 };
}

/**
 * Surfaces: what Cast (lib/cast.ts) makes a logo of. Each is a look and the picture behind it: smooth folds that a
 * mirror reflects, that a liquid ripples with, and that the backdrop is laid in. A picture fits any logo and any colors,
 * so it is rendered once, always with the same seed, and kept under /public/surfaces. `job` is the job that rendered it.
 */
const FOLDS = { file: "folds", prompt: "glossy satin fabric, soft wide folds", seed: 1, job: null };
const SWIRLS = { file: "swirls", prompt: "poured cream, smooth concentric swirls", seed: 1, job: null };
const RINGS = { file: "rings", prompt: "melted wax, soft round drips", seed: 1, job: null };
type Surface = { id: string; name: string; file: string; prompt: string; seed: number; job: `0x${string}` | null };
export const SURFACES = [
  { id: "chrome", name: "Chrome", ...FOLDS },
  { id: "liquid", name: "Liquid", ...SWIRLS },
  { id: "satin", name: "Satin", ...FOLDS },
  { id: "holo", name: "Holo", ...RINGS },
] as const satisfies readonly Surface[];
export type SurfaceId = (typeof SURFACES)[number]["id"];
const surface = (id: SurfaceId): Surface => SURFACES.find((s) => s.id === id)!;
export const surfaceSrc = (id: SurfaceId) => `/surfaces/${surface(id).file}.webp`;

export function surfaceJob(id: SurfaceId, model: ImageModel): ImageJobParams {
  const side = MODEL_LIMITS[model].maxSide, s = surface(id);
  return {
    model, width: side, height: side, steps: MODEL_LIMITS[model].steps, guidance: 7, seed: s.seed,
    prompt: `${s.prompt}, seamless smooth surface filling the whole frame, macro, seen straight from above, black and white photography, soft side light, smooth gradients, clean, minimal, sharp focus, 8k`,
    negative: `${NEGATIVE}, collage, buildings, birds, object, bowl, table, horizon, sky, perspective, rough, cracks, dirt`,
  };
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
