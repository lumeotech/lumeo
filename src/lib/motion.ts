import type { Layout } from "./layout.ts";

/**
 * Short announcement video: the checked layout, animated in. Every layer enters on a timeline derived from its role
 * (scrims, then the logo, then each headline line, then the supporting line) and settles exactly where the plan put
 * it. After the intro every frame IS the checked layout, so the brand checks hold for the whole hold time.
 */

export const MOTION_PRESETS = ["rise", "reveal", "zoom"] as const;
export type MotionPreset = (typeof MOTION_PRESETS)[number];
export const MOTION_LABEL: Record<MotionPreset, string> = { rise: "Rise", reveal: "Reveal", zoom: "Zoom" };

export const VIDEO_SECONDS = [5, 8] as const;
export type VideoSeconds = (typeof VIDEO_SECONDS)[number];
export const VIDEO_FPS = 30;

/** How one layer looks at a moment: opacity, offset in layout pixels, scale about its centre, and a left-to-right wipe. */
export type LayerPose = { alpha: number; dx: number; dy: number; scale: number; wipe: number };
/** One frame: the background's slow drift, and a pose per layer (and per line for text). */
/** wipeLayers: the wipe also clips non-text layers left to right (a card's entrance, update 40); presets wipe only text. */
export type Frame = { bg: { scale: number; dx: number; dy: number }; layers: LayerPose[]; lines: (LayerPose[] | null)[]; wipeLayers?: boolean };

const REST: LayerPose = { alpha: 1, dx: 0, dy: 0, scale: 1, wipe: 1 };
const ENTER = 0.7; // seconds each element takes to settle

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** easeOutCubic: fast start, soft landing. */
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

function pose(preset: MotionPreset, e: number, h: number): LayerPose {
  if (e >= 1) return REST;
  if (preset === "rise") return { alpha: e, dx: 0, dy: (1 - e) * h * 0.06, scale: 1, wipe: 1 };
  if (preset === "zoom") return { alpha: e, dx: 0, dy: 0, scale: 0.9 + 0.1 * e, wipe: 1 };
  return { alpha: Math.min(1, e * 1.6), dx: 0, dy: 0, scale: 1, wipe: e };
}

/** Where a poster's coin starts in its layers (with the coin's shadow), or -1. What is under it is the scene. */
const coinAt = (l: Layout) => (l.variant === "poster" && !l.usesBackground ? l.layers.findIndex((x) => x.type === "gradient") : -1);

/** When each layer starts entering, in seconds. Text gets one start per line. A poster's scene is there from the first frame. */
export function schedule(l: Layout): { start: number; lines: number[] | null }[] {
  let line = 0.45;
  const coin = coinAt(l);
  const out = l.layers.map((x, i) => {
    if (coin >= 0 && x.type !== "text") return { start: i < coin ? -ENTER : 0.1, lines: null };
    // A poster without a coin has a cast logo, which moves by itself (lib/cast.ts).
    if (l.variant === "poster" && !l.usesBackground && (x.type === "image" || x.type === "fill")) return { start: -ENTER, lines: null };
    if (x.type === "fill" || x.type === "gradient" || x.type === "image") return { start: 0.05, lines: null };
    if (x.type === "path") return { start: 0.3, lines: null };
    if (x.type === "logo") return { start: 0.25, lines: null };
    if (x.type === "qr") return { start: 0.35, lines: null };
    return { start: 0, lines: null as number[] | null };
  });
  // Headline first, then the supporting line, whatever their order in the layer list.
  const order = l.layers.map((x, i) => [x, i] as const).filter(([x]) => x.type === "text").sort(([a], [b]) => (a.type === "text" && a.block.role === "headline" ? 0 : 1) - (b.type === "text" && b.block.role === "headline" ? 0 : 1));
  for (const [x, i] of order) {
    if (x.type !== "text") continue;
    const starts = x.block.lines.map((_, j) => line + j * 0.12);
    out[i] = { start: starts[0] ?? line, lines: starts };
    line = (starts.at(-1) ?? line) + (x.block.role === "headline" ? 0.3 : 0.12);
  }
  return out;
}

/** Seconds until the last element has settled. */
export const introLength = (l: Layout) => Math.max(0, ...schedule(l).flatMap((s) => [s.start, ...(s.lines ?? [])])) + ENTER;

/** The frame at time t (seconds) of a clip that lasts `seconds`. */
export function frameAt(l: Layout, preset: MotionPreset, t: number, seconds: number): Frame {
  const plan = schedule(l), coin = coinAt(l);
  const p = clamp01(t / seconds);
  const bg = { scale: 1.04 + 0.05 * p, dx: -l.width * 0.012 * p, dy: -l.height * 0.008 * p };
  const layers: LayerPose[] = [];
  const lines: (LayerPose[] | null)[] = [];
  plan.forEach((s, i) => {
    const x = l.layers[i];
    if (s.lines && x.type === "text") {
      const ps = s.lines.map((start) => pose(preset, easeOut((t - start) / ENTER), x.block.size * 3));
      lines.push(ps);
      layers.push(REST);
    } else {
      const e = easeOut((t - s.start) / ENTER);
      // The coin is many layers, so it comes in as one piece: up from below the edge, never see-through.
      layers.push(coin >= 0 && i >= coin && e < 1 ? { ...REST, dy: (1 - e) * l.height } : pose(preset, e, l.height));
      lines.push(null);
    }
  });
  return { bg, layers, lines };
}

/**
 * How far the light has crossed a GPU scene (lib/finish.ts), 0 to 1. It lands at 1 half a second before a flat clip ends
 * and as a 3D card comes to rest, and from there the scene is the still picture.
 */
export const sceneProgress = (t: number, end: number) => clamp01(t / end);

/** True when every layer is at rest: the frame is exactly the checked layout. */
export const settled = (f: Frame) => f.layers.every((p) => p === REST) && f.lines.every((ls) => !ls || ls.every((p) => p === REST));
