import { contrast } from "./color.ts";
import { cleanWords, LIMITS } from "./game/link.ts";
import type { PatternPreset } from "./pattern.ts";

/**
 * /holo: a brand poster that behaves like a hologram card. What can be worked out without a screen lives here: the
 * layouts, the share link, how a turned phone or a mouse tilts the card, the loop a video follows, and how the headline
 * fits. Pure, no browser.
 */

/** The card's own pixels, 4:5. Every layout is placed in these. */
export const CARD = { w: 1200, h: 1500 } as const;

export const LAYOUTS = ["stack", "word", "badge"] as const;
export type HoloLayout = (typeof LAYOUTS)[number];
export const LAYOUT_NAME: Record<HoloLayout, string> = { stack: "Logo first", word: "Big words", badge: "Badge" };

/**
 * Where a layout puts things on the card, in card pixels. `logo`: the visible logo's centre and longer side. `words`:
 * the headline's box, how it lines up, and its most lines and largest size. `name`: the kit name's baseline. `depth`:
 * how far each layer stands above (+) or below (-) the card face, as a share of the card's height; that is what makes
 * them slide against each other when the card tilts.
 */
export type Plan = {
  pattern: PatternPreset;
  logo: { cx: number; cy: number; side: number };
  words: { x: number; y: number; w: number; h: number; align: "left" | "center"; lines: number; max: number };
  name: { x: number; y: number; align: "left" | "center" };
  depth: { back: number; logo: number; words: number };
};

export const PLANS: Record<HoloLayout, Plan> = {
  stack: {
    pattern: "tile",
    logo: { cx: 600, cy: 610, side: 640 },
    words: { x: 110, y: 1060, w: 980, h: 300, align: "center", lines: 2, max: 150 },
    name: { x: 600, y: 160, align: "center" },
    depth: { back: -0.05, logo: 0.07, words: 0.1 },
  },
  word: {
    pattern: "closeup",
    logo: { cx: 820, cy: 1110, side: 470 },
    words: { x: 110, y: 230, w: 980, h: 560, align: "left", lines: 3, max: 230 },
    name: { x: 110, y: 160, align: "left" },
    depth: { back: -0.05, logo: 0.06, words: 0.11 },
  },
  badge: {
    pattern: "posneg",
    logo: { cx: 600, cy: 700, side: 760 },
    words: { x: 110, y: 1180, w: 980, h: 170, align: "center", lines: 1, max: 130 },
    name: { x: 600, y: 160, align: "center" },
    depth: { back: -0.06, logo: 0.09, words: 0.05 },
  },
};

/** The video and picture sizes: square, wide and story. */
export const FORMATS = [
  { id: "1:1", name: "Square", w: 1080, h: 1080 },
  { id: "16:9", name: "Wide", w: 1920, h: 1080 },
  { id: "9:16", name: "Story", w: 1080, h: 1920 },
] as const;
export type FormatId = (typeof FORMATS)[number]["id"];

/** Where the card stands in a frame W × H: centred, as big as fits with room around it to tilt. */
export function cardBox(W: number, H: number, room = 0.84): { x: number; y: number; w: number; h: number } {
  const k = Math.min((W * room) / CARD.w, (H * room) / CARD.h), w = CARD.w * k, h = CARD.h * k;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

export type Tilt = { x: number; y: number };
const clamp1 = (v: number) => Math.min(1, Math.max(-1, Number.isFinite(v) ? v : 0));
export const clampTilt = (t: Tilt): Tilt => ({ x: clamp1(t.x), y: clamp1(t.y) });

/** Degrees of phone tilt that take the card all the way over. */
export const FULL_TILT = 22;
/** How long the video loop is, in seconds. */
export const LOOP_SECONDS = 6;

/**
 * The card's tilt from the phone's: how far it has turned from where it was held (`base`), in the screen's own
 * directions. `angle`: the screen's orientation (0, 90, -90 or 180). x is left/right, y is towards/away from you.
 */
export function phoneTilt(now: { beta: number; gamma: number }, base: { beta: number; gamma: number }, angle: number): Tilt {
  const db = now.beta - base.beta, dg = now.gamma - base.gamma;
  const [x, y] = angle === 90 ? [db, -dg] : angle === -90 || angle === 270 ? [-db, dg] : angle === 180 ? [-dg, -db] : [dg, db];
  return clampTilt({ x: x / FULL_TILT, y: y / FULL_TILT });
}

/** The held position follows slowly, so the card settles flat wherever the phone is held, and a sudden move still shows. */
export const follow = (base: { beta: number; gamma: number }, now: { beta: number; gamma: number }, k = 0.02) =>
  ({ beta: base.beta + (now.beta - base.beta) * k, gamma: base.gamma + (now.gamma - base.gamma) * k });

/** The card's tilt from a pointer at (px, py) over a box: the card leans towards where the pointer is. */
export const pointerTilt = (px: number, py: number, box: { left: number; top: number; width: number; height: number }): Tilt =>
  clampTilt({ x: ((px - box.left) / box.width) * 2 - 1, y: ((py - box.top) / box.height) * 2 - 1 });

/** The tilt at t seconds of the video: a figure of eight that ends where it starts, so the clip loops without a jump. */
export function loopTilt(t: number): Tilt {
  const a = (2 * Math.PI * t) / LOOP_SECONDS;
  return { x: 0.85 * Math.sin(a), y: 0.5 * Math.sin(2 * a) };
}

/** A slow drift for a card nobody is touching, so it still catches the light. None for reduced motion. */
export const idleTilt = (seconds: number, calm: boolean): Tilt => (calm ? { x: 0.25, y: -0.15 } : { x: 0.55 * Math.sin(seconds * 0.7), y: 0.3 * Math.sin(seconds * 0.45 + 1) });

/** The headline's longest length: the brand game's title, so one link carries both. */
export const HEADLINE_MAX = LIMITS.title;
export const cleanHeadline = (v: unknown) => cleanWords(v, HEADLINE_MAX);

/**
 * The headline in lines at the largest size that fits the box: whole words per line, at most `lines` lines; a word too
 * long for a line at any size above `min` is drawn at the size that fits it. `measure(text, size)`: its width in pixels.
 */
export function fitHeadline(measure: (text: string, size: number) => number, text: string, box: { w: number; h: number; lines: number; max: number }, lead = 0.95, min = 28): { lines: string[]; size: number } {
  const words = text.split(" ").filter(Boolean);
  if (!words.length) return { lines: [], size: box.max };
  for (let size = box.max; size >= min; size -= 2) {
    const lines: string[] = [];
    for (const w of words) {
      const last = lines.length ? `${lines[lines.length - 1]} ${w}` : "";
      if (last && measure(last, size) <= box.w) lines[lines.length - 1] = last;
      else lines.push(w);
    }
    if (lines.length <= box.lines && lines.length * size * lead <= box.h && lines.every((l) => measure(l, size) <= box.w)) return { lines, size };
  }
  // Still too long at the smallest size: the words on as few lines as allowed, each line shrunk until it fits.
  const per = Math.ceil(words.length / box.lines), lines = Array.from({ length: Math.ceil(words.length / per) }, (_, i) => words.slice(i * per, (i + 1) * per).join(" "));
  const size = Math.min(min, ...lines.map((l) => (min * box.w) / Math.max(1, measure(l, min))), box.h / (lines.length * lead));
  return { lines, size: Math.max(8, Math.floor(size)) };
}

/** Text and card colors from a palette (ground first): the kit's text color when it reads, else the best of the rest, else black or white. */
export function holoColors(palette: string[]): { ground: string; text: string; accent: string } {
  const ground = palette[0], accent = palette[1] ?? ground, own = palette[2];
  if (own && contrast(own, ground) >= 4.5) return { ground, text: own, accent };
  const best = palette.slice(1).reduce((a, c) => (contrast(c, ground) > contrast(a, ground) ? c : a), ground);
  const text = contrast(best, ground) >= 3 ? best : contrast("#FFFFFF", ground) >= contrast("#000000", ground) ? "#FFFFFF" : "#000000";
  return { ground, text, accent };
}

/** The share link: a ready-made kit by its id with the headline in the address, or the whole poster packed after the # in /play's format. */
export function holoLink(origin: string, layout: HoloLayout, kit: { id: string; headline: string } | { packed: string }): string {
  if ("packed" in kit) return `${origin}/holo?layout=${layout}#${kit.packed}`;
  const q = new URLSearchParams({ layout, kit: kit.id });
  if (kit.headline) q.set("t", kit.headline);
  return `${origin}/holo?${q}`;
}

/** What a /holo address asks for. Without a kit or a packed poster it is the maker; with one it opens the poster full screen. */
export function readHoloLink(search: string, hash: string): { layout: HoloLayout; kit: string | null; headline: string; packed: string | null } {
  const q = new URLSearchParams(search), layout = q.get("layout") as HoloLayout, packed = hash.replace(/^#/, "");
  return { layout: LAYOUTS.includes(layout) ? layout : "stack", kit: q.get("kit") || null, headline: cleanHeadline(q.get("t")), packed: packed.length > 1 ? packed : null };
}
