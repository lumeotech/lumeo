import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { contrast, hexToRgb, isHex } from "./color.ts";
import { cleanWords, from64, to64, unpackLogo, type Pixels } from "./game/link.ts";
import { SLUG } from "./hub.ts";

/**
 * Collab (/collab): two brands as one launch kit. A side is a name, its colors (ground, accent, then text and extra when
 * it has them) and either a Hub slug or a logo. The share link carries both sides after the #, which browsers never send
 * to a server. A side named by a Hub is read from that Hub when the link opens, so a link cannot dress a stranger up as
 * a verified project: the name and colors in the link only stand in until the Hub answers. Pure, so all of it is tested.
 */
export type Side = { name: string; colors: string[]; hub: string | null };
export type Collab = { a: Side; b: Side; style: StyleId; line: string };
export type Opened = { collab: Collab; logos: { a: Pixels | null; b: Pixels | null } };

export const STYLES = [
  { id: "coins", name: "Chrome coins" },
  { id: "split", name: "Split" },
  { id: "tiles", name: "Tiles" },
] as const;
export type StyleId = (typeof STYLES)[number]["id"];
export const FORMATS = [
  { id: "16x9", name: "16:9", w: 1920, h: 1080 },
  { id: "1x1", name: "Square", w: 1080, h: 1080 },
  { id: "9x16", name: "Story", w: 1080, h: 1920 },
] as const;
export type FormatId = (typeof FORMATS)[number]["id"];
export const LIMITS = { name: 32, line: 60 } as const;
export const DEFAULT_LINE = "Partners, starting today";
const PREFIX = "c1", MAX_LINK = 9000;

/** A side as anyone could send it: 2 to 4 hex colors, a clean name, a slug that a Hub could have. Null when it is off. */
export function cleanSide(v: Partial<Record<keyof Side, unknown>>): Side | null {
  if (!Array.isArray(v.colors) || v.colors.length < 2 || v.colors.length > 4 || !v.colors.every(isHex)) return null;
  const hub = typeof v.hub === "string" && SLUG.test(v.hub) ? v.hub : null;
  return { name: cleanWords(v.name, LIMITS.name) || "Partner", colors: v.colors.map((c) => c.toUpperCase()), hub };
}

// ---- the palette -----------------------------------------------------------------------------------------------

const far = (x: string, y: string) => { const a = hexToRgb(x), b = hexToRgb(y); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) >= 56; };
export type Swatch = { hex: string; from: "a" | "b" };

/**
 * Four colors, two from each brand, so both are still recognisable: A's ground and accent, then B's accent and ground.
 * When a color is too close to one already taken, that brand's next color stands in (accent, extra, text, ground), so two
 * brands that share a blue still give four colors you can tell apart. When a brand has nothing else, its color stays.
 */
export function mergePalette(a: string[], b: string[]): Swatch[] {
  const out: Swatch[] = [];
  const take = (colors: string[], order: number[], from: "a" | "b") => {
    const tries = order.map((i) => colors[i]).filter(Boolean);
    const hex = tries.find((c) => out.every((s) => far(s.hex, c))) ?? tries[0];
    out.push({ hex, from });
  };
  take(a, [0, 2, 1], "a");
  take(a, [1, 3, 2, 0], "a");
  take(b, [1, 3, 2, 0], "b");
  take(b, [0, 2, 3, 1], "b");
  return out;
}

/** Of `inks`, the one that reads best on every ground in `grounds` (the highest worst-case contrast). */
export function inkOn(grounds: string[], inks: string[] = ["#FFFFFF", "#0B0B0F"]): string {
  const worst = (ink: string) => Math.min(...grounds.map((g) => contrast(ink, g)));
  return inks.reduce((best, ink) => (worst(ink) > worst(best) ? ink : best));
}

/** "Orbit × Lumeo". */
export const lockupName = (c: { a: { name: string }; b: { name: string } }) => `${c.a.name} × ${c.b.name}`;

// ---- the link --------------------------------------------------------------------------------------------------

/** The part after the #. A side with a Hub carries no picture: its logo comes from the Hub. */
export function encodeCollab(c: Collab, logos: { a: Uint8Array | null; b: Uint8Array | null }): string {
  const side = (s: Side) => [s.name, s.colors.map((x) => x.slice(1).toUpperCase()).join(""), s.hub ?? ""];
  const words = JSON.stringify([STYLES.findIndex((s) => s.id === c.style), c.line, side(c.a), side(c.b)]);
  const pic = (s: Side, l: Uint8Array | null) => (s.hub || !l ? "" : to64(l));
  return `${PREFIX}.${to64(deflateSync(strToU8(words), { level: 9 }))}.${pic(c.a, logos.a)}.${pic(c.b, logos.b)}`;
}

/** A collab from the part after the #, or null when anything about it is off. */
export function decodeCollab(fragment: string): Opened | null {
  const s = fragment.replace(/^#/, "");
  if (s.length > MAX_LINK || !/^c1\.[\w-]+\.[\w-]*\.[\w-]*$/.test(s)) return null;
  try {
    const [, words, pa, pb] = s.split("."), v: unknown = JSON.parse(strFromU8(inflateSync(from64(words), { out: new Uint8Array(2048) })));
    if (!Array.isArray(v) || v.length !== 4) return null;
    const side = (x: unknown) => {
      if (!Array.isArray(x) || typeof x[1] !== "string" || !/^([\dA-F]{6}){2,4}$/.test(x[1])) return null;
      return cleanSide({ name: x[0], colors: x[1].match(/.{6}/g)!.map((c) => `#${c}`), hub: x[2] || null });
    };
    const a = side(v[2]), b = side(v[3]);
    const logo = (sd: Side, p: string) => (sd.hub ? null : p ? unpackLogo(from64(p)) : null);
    if (!a || !b) return null;
    const logos = { a: logo(a, pa), b: logo(b, pb) };
    // Every side needs a logo from somewhere: its Hub, or the link.
    if ((!a.hub && !logos.a) || (!b.hub && !logos.b)) return null;
    const style = STYLES[typeof v[0] === "number" ? v[0] : -1]?.id ?? "coins";
    return { collab: { a, b, style, line: cleanWords(v[1], LIMITS.line) }, logos };
  } catch { return null; }
}
