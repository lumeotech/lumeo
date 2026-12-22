import { blend, contrast, hexToRgb, type RGB } from "./color.ts";

/**
 * A community emote pack from a brand kit: twelve emotes made of the logo and the kit's colors, laid out to read at
 * 28 px, and packed in the sizes Discord, Twitch and Telegram take. Pure: poses, the small-size rules, the file plan
 * and the size check. The drawing is in components/emotes.
 */

export const EMOTES = [
  { id: "gm", label: "GM", word: "GM", moves: true },
  { id: "gn", label: "GN", word: "GN", moves: true },
  { id: "lfg", label: "LFG", word: "LFG", moves: true },
  { id: "ship", label: "Ship it", word: "SHIP IT", moves: true },
  { id: "wagmi", label: "WAGMI", word: "WAGMI", moves: true },
  { id: "ty", label: "Thank you", word: "TY", moves: true },
  { id: "hi", label: "Wave", word: "HI", moves: true },
  { id: "heart", label: "Heart", word: "", moves: true },
  { id: "nod", label: "Nod", word: "", moves: true },
  { id: "spin", label: "Spin", word: "", moves: true },
  { id: "thumbs", label: "Thumbs up", word: "", moves: false },
  { id: "check", label: "Official", word: "", moves: false },
] as const;
export type EmoteId = (typeof EMOTES)[number]["id"];
export type Emote = (typeof EMOTES)[number];
export const emoteOf = (id: EmoteId): Emote => EMOTES.find((e) => e.id === id)!;

/** Every loop is this long: under Telegram's 3 s, and short enough that a GIF stays small. */
export const EMOTE_SECONDS = 2;

// ---- small sizes -----------------------------------------------------------------------------------------------

/** The smallest size a chat shows an emote at: Twitch's 28 px. */
export const TINY = 28;
/** At 28 px a word gets this many letters at most; a longer one is left out and the picture says it alone. */
export const TINY_LETTERS = 3;

/** The word an emote carries at `px`, or "" when it has none or it would not read. */
export const wordAt = (e: Emote, px: number) => (px >= 56 || e.word.replace(/ /g, "").length <= TINY_LETTERS ? e.word : "");

/** The square's share the word's band takes (bottom), and the logo's above it. */
export const WORD_BAND = 0.44;
/** One letter of a heavy display face is about this wide for its size, capitals about this tall. */
const ADVANCE = 0.68, CAP = 0.72;

/** The font size a word is set at in a square of `px`: as big as the band allows, narrower when the word is long. */
export function wordSize(word: string, px: number) {
  const longest = Math.max(...word.split(" ").map((w) => w.length)), lines = word.includes(" ") && px >= 56 ? word.split(" ").length : 1;
  const letters = lines > 1 ? longest : word.length;
  return Math.min((px * WORD_BAND) / (lines * 1.02), (px * 0.94) / Math.max(1, letters * ADVANCE));
}
/** How tall the capitals stand, in pixels. */
export const capHeight = (word: string, px: number) => wordSize(word, px) * CAP;
/** The outline around every part, in pixels: never under one pixel, or a dark logo is lost on a dark chat. */
export const outlineAt = (px: number) => Math.max(1, px * 0.035);

/** Discord's dark chat and the white of its light theme; Twitch and Telegram are close to these. */
export const CHAT_GROUNDS = { dark: "#313338", light: "#FFFFFF" } as const;

/**
 * The share of what an emote draws that stands apart from a chat ground (3:1 or more, after its own see-through
 * edge is blended onto that ground). Where the outline melts into the ground it counts as ground: on a dark chat a
 * dark outline is not seen, so what is left has to read. Under about a third it turns into a smudge at 28 px.
 */
export function readsOn(rgba: Uint8ClampedArray | Uint8Array, ground: string, outline?: string): number {
  const g: RGB = hexToRgb(ground), line = outline ? hexToRgb(outline) : null;
  let drawn = 0, apart = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255;
    if (a < 0.5) continue;
    const c = blend([rgba[i], rgba[i + 1], rgba[i + 2]], g, a), seen = contrast(c, g) >= 3;
    if (!seen && line && contrast(c, blend(line, g, a)) < 1.5) continue;
    drawn++;
    if (seen) apart++;
  }
  return drawn ? apart / drawn : 0;
}
export const READS = 0.35;

// ---- motion ----------------------------------------------------------------------------------------------------

/** Where the logo is at a moment: moved (share of the square), scaled, turned (radians), squashed. `k`: the prop's own beat, 0 to 1. */
export type EmotePose = { x: number; y: number; scale: number; rot: number; sx: number; sy: number; k: number };
export const REST: EmotePose = { x: 0, y: 0, scale: 1, rot: 0, sx: 1, sy: 1, k: 0 };

const TAU = 2 * Math.PI;
const part = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
/** A bump from 0 up to 1 and back between `a` and `b`, at rest outside. */
const bump = (p: number, a: number, b: number) => Math.sin(Math.PI * part(p, a, b));
const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x);

/** Every loop starts and ends at rest, so the still a chat shows first (and the PNG) is the whole emote. */
export function emotePose(id: EmoteId, t: number): EmotePose {
  const p = (((t / EMOTE_SECONDS) % 1) + 1) % 1;
  switch (id) {
    case "gm": return { ...REST, y: -0.02 * bump(p, 0.1, 0.7), k: bump(p, 0.1, 0.7) }; // rises, the rays come out
    case "gn": return { ...REST, rot: -0.22 * bump(p, 0.05, 0.95), y: 0.02 * bump(p, 0.05, 0.95), k: p };
    case "lfg": { const s = bump(p, 0.08, 0.5); return { ...REST, scale: 1 + 0.12 * s, x: 0.025 * Math.sin(TAU * 6 * p) * s, k: s }; }
    case "ship": {
      // Lifts off to the top right, comes back in from the bottom left.
      const out = ease(part(p, 0.35, 0.62)), back = 1 - ease(part(p, 0.62, 0.92)), d = p < 0.62 ? out : -back;
      return { ...REST, x: 0.9 * d, y: -0.9 * d, rot: 0.12 * bump(p, 0.25, 0.4), k: part(p, 0.3, 0.62) };
    }
    case "wagmi": return { ...REST, k: p };
    case "ty": return { ...REST, rot: 0.1 * bump(p, 0.08, 0.38), k: part(p, 0.3, 0.9) };
    case "hi": return { ...REST, rot: 0.28 * Math.sin(TAU * 2 * part(p, 0.05, 0.85)) * bump(p, 0.05, 0.85) };
    case "heart": { const b = 0.1 * bump(p, 0.05, 0.25) + 0.07 * bump(p, 0.25, 0.45); return { ...REST, scale: 1 + b, k: b }; }
    case "nod": { const n = bump(p, 0.1, 0.35) + bump(p, 0.4, 0.65); return { ...REST, sy: 1 - 0.14 * n, y: 0.05 * n, rot: 0 }; }
    case "spin": return { ...REST, sx: Math.cos(TAU * ease(part(p, 0.1, 0.9))) };
    default: return REST;
  }
}

/** For WAGMI: how high each of the three logos is lifted, a wave from left to right. */
export const crowdLift = (k: number) => [0, 1, 2].map((i) => 0.1 * bump(k, 0.1 + i * 0.15, 0.45 + i * 0.15));

// ---- platforms -------------------------------------------------------------------------------------------------

export type Platform = "discord" | "twitch" | "telegram";
export type FileKind = "png" | "gif" | "webp" | "webm";
/**
 * What each one takes. Discord: emoji up to 256 KB, shown at 128 at most (support.discord.com, "Discord Emoji").
 * Twitch: 28, 56 and 112 PNGs, 1 MB each (help.twitch.tv, "Emote Guidelines"). Telegram: a 512 px sticker, a static
 * WebP up to 512 KB and a VP9 WebM up to 256 KB (core.telegram.org/stickers).
 */
export const LIMITS = {
  discord: { label: "Discord", px: [128], png: 256_000, gif: 256_000 },
  twitch: { label: "Twitch", px: [28, 56, 112], png: 1_000_000 },
  telegram: { label: "Telegram", px: [512], webp: 512_000, webm: 256_000 },
} as const;
const limitOf = (p: Platform, kind: FileKind) => (LIMITS[p] as unknown as Record<string, number>)[kind];

/** Discord and Twitch names: letters, digits and underscores, 2 to 32 long. */
export function emoteName(kit: string, id: EmoteId) {
  const base = kit.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32 - id.length - 1) || "kit";
  return `${base}_${id}`;
}

export type PackFile = { path: string; platform: Platform; id: EmoteId; px: number; kind: FileKind; seconds: number; limit: number };

/** Every file of the pack. A moving emote is a GIF on Discord and a WebM on Telegram (when the browser can make one). */
export function packPlan(kit: string, ids: EmoteId[], webm: boolean): PackFile[] {
  const out: PackFile[] = [];
  const add = (platform: Platform, id: EmoteId, px: number, kind: FileKind, path: string) =>
    out.push({ path, platform, id, px, kind, seconds: kind === "gif" || kind === "webm" ? EMOTE_SECONDS : 0, limit: limitOf(platform, kind) });
  for (const id of ids) {
    const e = emoteOf(id), n = emoteName(kit, id);
    add("discord", id, 128, e.moves ? "gif" : "png", `discord/${n}.${e.moves ? "gif" : "png"}`);
    for (const px of LIMITS.twitch.px) add("twitch", id, px, "png", `twitch/${n}_${px}.png`);
    add("telegram", id, 512, "webp", `telegram/${n}.webp`);
    if (e.moves && webm) add("telegram", id, 512, "webm", `telegram/${n}.webm`);
  }
  return out;
}

export const kb = (bytes: number) => (bytes >= 1_000_000 && bytes % 1_000_000 === 0 ? `${bytes / 1_000_000} MB` : `${Math.ceil(bytes / 1000)} KB`);
/** The files a platform would turn away, with a line saying why. */
export function overLimit<F extends { path: string; platform: Platform; bytes: number; limit: number }>(files: F[]) {
  return files.filter((f) => f.bytes > f.limit).map((f) => ({ ...f, why: `${f.path} is ${kb(f.bytes)}; ${LIMITS[f.platform].label} takes ${kb(f.limit)}.` }));
}

/** The note inside the ZIP: where each folder goes. */
export function packReadme(kit: string, files: PackFile[], left: string[]) {
  const n = (p: Platform) => files.filter((f) => f.platform === p).length;
  return [
    `${kit} emotes, made with Lumeo (lumeo.technology/emotes).`,
    "",
    `discord/ (${n("discord")} files): Server Settings > Emoji > Upload Emoji. Moving ones are GIFs and need an animated emoji slot.`,
    `twitch/ (${n("twitch")} files): Creator Dashboard > Emotes. Upload the 28, 56 and 112 of each emote together.`,
    `telegram/ (${n("telegram")} files): send them to @Stickers. Use /newpack with the .webp files, /newvideo with the .webm ones.`,
    ...(left.length ? ["", "Left out because they are over a size limit:", ...left.map((l) => `- ${l}`)] : []),
    "",
  ].join("\n");
}
