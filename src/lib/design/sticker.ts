import type { LogoInk } from "../kit.ts";
import { logoLost } from "../layout.ts";

/**
 * The kit's logo as a short looping sticker on a see-through ground. Pure: what each preset does at a time `t`, and
 * the animated WebP file around frames the browser encoded. Every loop starts at rest, so the still an app shows
 * first is the whole logo.
 */

export const STICKERS = ["draw", "turn", "pulse"] as const;
export type Sticker = (typeof STICKERS)[number];
export const STICKER_LABEL: Record<Sticker, string> = { draw: "Draw in", turn: "Glossy turn", pulse: "Pulse" };
export const STICKER_SECONDS: Record<Sticker, number> = { draw: 2.4, turn: 2.8, pulse: 1.6 };

export const STICKER_SIDE = 512;
export type StickerFile = "webm" | "webp" | "gif";
/** A GIF stores every moment of a 3D turn whole: at 512 it came to almost 5 MB, so it is made smaller. */
export const STICKER_PX: Record<StickerFile, number> = { webm: STICKER_SIDE, webp: STICKER_SIDE, gif: 320 };
/** Telegram's rules for a video sticker (core.telegram.org/stickers): VP9 in WebM, one side 512, no sound. */
export const TELEGRAM = { side: STICKER_SIDE, seconds: 3, fps: 30, bytes: 256_000 };

/** The share of the square the logo's longer side takes, with room for a beat. */
const FIT = 0.9;
/** Where the visible part of a logo stands in the square, at its own ratio. */
export function stickerBox(aspect: number, side = STICKER_SIDE) {
  const w = side * FIT * Math.min(1, aspect), h = side * FIT * Math.min(1, 1 / aspect);
  return { x: (side - w) / 2, y: (side - h) / 2, w, h };
}

/**
 * One moment of a loop. `from` and `to`: the part of the logo that shows, along its diagonal (0 to 1), with a band of
 * the accent running ahead of it. `glint`: where a highlight crosses it. `turn`: how far the 3D logo is turned, -1 to 1.
 */
export type StickerPose = { scale: number; from: number; to: number; band: number; glint: number | null; turn: number };
const REST: StickerPose = { scale: 1, from: 0, to: 1, band: 0, glint: null, turn: 0 };
const part = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
/** A wipe starts and stops softly but keeps moving, so the edge can be followed across the logo. */
const sweep = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x);
/** One beat: up fast, down slower. */
const beat = (p: number, a: number, b: number) => { const x = part(p, a, b); return x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * Math.sqrt(x)); };

export function stickerPose(kind: Sticker, t: number): StickerPose {
  const p = (t / STICKER_SECONDS[kind]) % 1;
  if (kind === "turn") return { ...REST, turn: Math.sin(2 * Math.PI * p) };
  if (kind === "pulse") {
    const g = part(p, 0.45, 0.85);
    return { ...REST, scale: 1 + 0.09 * beat(p, 0.06, 0.28) + 0.06 * beat(p, 0.26, 0.5), glint: g > 0 && g < 1 ? -0.2 + 1.4 * g : null };
  }
  // Holds, is wiped off along the diagonal, and drawn again the same way.
  if (p < 0.32) return REST;
  if (p < 0.54) return { ...REST, from: sweep(part(p, 0.32, 0.54)) };
  const to = sweep(part(p, 0.54, 0.96));
  return { ...REST, to, band: to > 0 && to < 1 ? 0.16 : 0 };
}

/** Chat grounds the logo is lost on (Telegram's own light and dark ones). The 3D turn makes its own light, so it is not asked. */
export const lostOn = (ink: LogoInk | undefined): ("light" | "dark")[] =>
  ([["light", "#FFFFFF"], ["dark", "#17212B"]] as const).filter(([, hex]) => logoLost(ink, hex)).map(([name]) => name);

// ---- animated WebP ---------------------------------------------------------------------------------------------

const tag = (b: Uint8Array, at: number) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
const le = (n: number, bytes: number) => Array.from({ length: bytes }, (_, i) => Math.floor(n / 2 ** (8 * i)) & 255);

/** The picture chunks of a still WebP (its alpha and its pixels), each with its header and padding. */
function pictureOf(file: Uint8Array): Uint8Array[] {
  if (file.length < 20 || tag(file, 0) !== "RIFF" || tag(file, 8) !== "WEBP") throw new Error("This browser did not make a WebP picture.");
  const view = new DataView(file.buffer, file.byteOffset), out: Uint8Array[] = [];
  for (let at = 12; at + 8 <= file.length; ) {
    const size = view.getUint32(at + 4, true), end = at + 8 + size + (size & 1);
    if (["ALPH", "VP8 ", "VP8L"].includes(tag(file, at))) { const c = new Uint8Array(end - at); c.set(file.subarray(at, end)); out.push(c); }
    at = end;
  }
  if (!out.length) throw new Error("This WebP has no picture in it.");
  return out;
}

/** An animated WebP that loops, from still WebPs of the same size (each replaces the one before), each shown `ms` long. */
export function animatedWebp(frames: { still: Uint8Array; ms: number }[], width: number, height: number): Uint8Array {
  const parts: Uint8Array[] = [], chunk = (name: string, ...body: (Uint8Array | number[])[]) => {
    const size = body.reduce((s, b) => s + b.length, 0);
    parts.push(new TextEncoder().encode(name), Uint8Array.from(le(size, 4)), ...body.map((b) => (b instanceof Uint8Array ? b : Uint8Array.from(b))));
    if (size & 1) parts.push(new Uint8Array(1));
  };
  chunk("VP8X", [0x12, 0, 0, 0, ...le(width - 1, 3), ...le(height - 1, 3)]); // animation and alpha
  chunk("ANIM", [0, 0, 0, 0, 0, 0]); // see-through ground, loops without end
  for (const { still, ms } of frames) chunk("ANMF", [...le(0, 3), ...le(0, 3), ...le(width - 1, 3), ...le(height - 1, 3), ...le(ms, 3), 2], ...pictureOf(still));
  const size = parts.reduce((s, p) => s + p.length, 0), out = new Uint8Array(size + 12);
  out.set(new TextEncoder().encode("RIFF")); out.set(le(size + 4, 4), 4); out.set(new TextEncoder().encode("WEBP"), 8);
  let at = 12;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
