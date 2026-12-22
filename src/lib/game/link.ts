import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { hexToRgb, isHex, rgbToHex, type RGB } from "../color.ts";
import { buildPalette } from "../design/gif.ts";
import type { FontKey } from "../kit.ts";
import { parseShader } from "../shader-scene.ts";

/**
 * The brand game's share link: the whole game is in the part after the #, which browsers do not send to a server. A link
 * can come from anyone, so nothing in it is ever markup or an address to load. The logo travels as a small picture, a
 * list of palette numbers, and never as the SVG it came from; words are drawn as words; the one web address must be https.
 */
export type Pixels = { w: number; h: number; rgba: Uint8ClampedArray<ArrayBuffer> };
export type Game = { name: string; title: string; message: string; url: string; colors: string[]; display: FontKey; body: FontKey; scene: string | null };
export type Shared = { game: Game; logo: Pixels };

export const LIMITS = { name: 40, title: 36, message: 90, url: 200 } as const;
/** The logo's largest side in a link, and the bytes it may take: a whole link stays short enough for a chat message. A photo gets a second, longer limit, which even noise at the smallest size stays under. */
export const LOGO_SIDES = [160, 128, 112, 96, 80, 64], LOGO_BYTES = [1500, 2700];
const FADE = 7, FONTS: FontKey[] = ["display", "text", "mono"], MAX_LINK = 6000, PREFIX = "1.";

/** Words from anyone: one line, no control or direction marks, cut to size by whole characters. */
export const cleanWords = (v: unknown, most: number) => (typeof v === "string" ? [...v.replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\u2028\u2029]/gu, (c) => (c === "\u200d" ? c : " ")).replace(/\s+/g, " ").trim()].slice(0, most).join("").trim() : "");

/** The one link a game may carry, or "" when it is not a plain https address. What a person types may leave out https://. */
export function cleanUrl(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s || s.length > LIMITS.url || /[\s\p{Cc}\p{Cf}\\]/u.test(s)) return "";
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(s) && !/^[\w.-]+:\d/.test(s) ? s : `https://${s}`);
    return u.protocol === "https:" && !u.username && !u.password && /^[^.].*\.[^.\d][^.]*$/.test(u.hostname) && u.href.length <= LIMITS.url ? u.href : "";
  } catch { return ""; }
}

export function cleanGame(v: Partial<Record<keyof Game, unknown>>): Game | null {
  if (!Array.isArray(v.colors) || v.colors.length < 3 || v.colors.length > 4 || !v.colors.every(isHex)) return null;
  const font = (f: unknown, other: FontKey) => (FONTS.includes(f as FontKey) ? (f as FontKey) : other), name = cleanWords(v.name, LIMITS.name) || "This brand";
  return {
    name, title: cleanWords(v.title, LIMITS.title) || name, message: cleanWords(v.message, LIMITS.message), url: cleanUrl(v.url),
    colors: v.colors.map((c) => c.toUpperCase()), display: font(v.display, "display"), body: font(v.body, "text"), scene: typeof v.scene === "string" && parseShader(v.scene) ? v.scene : null,
  };
}

// ---- the logo -------------------------------------------------------------------------------------------------

/**
 * Width, height, how many colors, how many pixels share one color each way (1 or 2), the colors, how solid each pixel is
 * (0 to 7), and which color each has; deflated. The outline is what makes a logo, so it keeps every pixel when colors are shared.
 */
export function packLogo({ w, h, rgba }: Pixels, most: number, cell: 1 | 2 = 1): Uint8Array {
  const palette = buildPalette([rgba], most).colors.map((c): RGB => [c >> 16, (c >> 8) & 255, c & 255]), W = Math.ceil(w / cell), H = Math.ceil(h / cell), out = new Uint8Array(4 + palette.length * 3 + w * h + W * H);
  out.set([w, h, palette.length, cell, ...palette.flat()]);
  let last = 0, at = 4 + palette.length * 3;
  for (let i = 0; i < w * h; i++) out[at++] = Math.round((rgba[i * 4 + 3] / 255) * FADE);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sum = [0, 0, 0, 0];
    for (let b = y * cell; b < Math.min(h, (y + 1) * cell); b++) for (let a = x * cell; a < Math.min(w, (x + 1) * cell); a++) { const i = (b * w + a) * 4, k = rgba[i + 3]; for (let c = 0; c < 3; c++) sum[c] += rgba[i + c] * k; sum[3] += k; }
    // A see-through pixel keeps the color before it, so it costs next to nothing.
    if (sum[3] >= 40) { let d = Infinity; palette.forEach((c, k) => { const e = c.reduce((t, v, j) => t + (v - sum[j] / sum[3]) ** 2, 0); if (e < d) { d = e; last = k; } }); }
    out[at++] = last;
  }
  return deflateSync(out, { level: 9 });
}

export function unpackLogo(bytes: Uint8Array): Pixels | null {
  const top = LOGO_SIDES[0], room = new Uint8Array(4 + 16 * 3 + top * top * 2 + 1);
  let b: Uint8Array;
  try { b = inflateSync(bytes, { out: room }); } catch { return null; }
  const [w, h, n, cell] = b, W = Math.ceil(w / cell), fade = 4 + n * 3;
  if (!(w >= 1 && w <= top && h >= 1 && h <= top && n >= 1 && n <= 16 && (cell === 1 || cell === 2)) || b.length !== fade + w * h + W * Math.ceil(h / cell)) return null;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const a = b[fade + i], c = b[fade + w * h + Math.floor(Math.floor(i / w) / cell) * W + Math.floor((i % w) / cell)];
    if (a > FADE || c >= n) return null;
    rgba.set([b[4 + c * 3], b[5 + c * 3], b[6 + c * 3], Math.round((a / FADE) * 255)], i * 4);
  }
  return { w, h, rgba };
}

/** The best copy of a logo that fits in a link. `draw` gives the logo with its longer side this many pixels; `most`: the bytes it may take, and the longer limit for a photo. */
export function fitLogo(draw: (side: number) => Pixels, most: readonly number[] = LOGO_BYTES): { bytes: Uint8Array; side: number; colors: number } {
  const tries = LOGO_SIDES.flatMap((side) => {
    const px = draw(side);
    // Coarser colors before a smaller logo, and fewer colors last.
    return ([[16, 1], [16, 2], ...(side > 96 ? [] : [[8, 1], [8, 2], [4, 2]])] as [number, 1 | 2][]).map(([colors, cell]) => ({ bytes: packLogo(px, colors, cell), side, colors }));
  });
  return tries.find((t) => t.bytes.length <= most[0]) ?? tries.find((t) => t.bytes.length <= most[1]) ?? tries[tries.length - 1];
}

// ---- the link -------------------------------------------------------------------------------------------------

export const to64 = (b: Uint8Array) => btoa(Array.from(b, (v) => String.fromCharCode(v)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const from64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export function encodeGame(g: Game, logo: Uint8Array): string {
  const words = JSON.stringify([g.name, g.title === g.name ? "" : g.title, g.message, g.url, g.colors.map((c) => rgbToHex(hexToRgb(c)).slice(1)).join(""), FONTS.indexOf(g.display), FONTS.indexOf(g.body), g.scene ?? ""]);
  return `${PREFIX}${to64(deflateSync(strToU8(words), { level: 9 }))}.${to64(logo)}`;
}

/** A game from the part after the #, or null when anything about it is off. */
export function decodeGame(fragment: string): Shared | null {
  const s = fragment.replace(/^#/, "");
  if (s.length > MAX_LINK || !/^1\.[\w-]+\.[\w-]+$/.test(s)) return null;
  try {
    const [, words, picture] = s.split("."), b = inflateSync(from64(words), { out: new Uint8Array(4096) });
    const v: unknown = JSON.parse(strFromU8(b));
    if (!Array.isArray(v) || typeof v[4] !== "string" || !/^([\dA-F]{6}){3,4}$/.test(v[4])) return null;
    const game = cleanGame({ name: v[0], title: v[1], message: v[2], url: v[3], colors: v[4].match(/.{6}/g)!.map((c) => `#${c}`), display: FONTS[v[5]], body: FONTS[v[6]], scene: v[7] }), logo = unpackLogo(from64(picture));
    return game && logo ? { game, logo } : null;
  } catch { return null; }
}
