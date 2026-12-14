import { contrast, isHex } from "./color.ts";

/** A brand kit, as in the docs ("Brand kit"): logo, up to four colors with roles, type and rules. */
export type ColorRole = "ground" | "accent" | "text" | "extra";
export type FontKey = "display" | "text" | "mono";
/** A logo's main colors with their share of it, read from its pixels on upload. Empty: the logo brings its own plate. */
export type LogoInk = { hex: string; share: number }[];

export type Kit = {
  version: number;
  name: string;
  ticker: string;
  /** The logo stays in the browser (data: URL or a path under /public); it is never sent to a GPU worker. */
  logo: { src: string; aspect: number; /** Missing where the pixels were never read (kits saved earlier, the API). */ ink?: LogoInk };
  colors: { role: ColorRole; value: string }[];
  type: { display: FontKey; text: FontKey };
  rules: { logoClearSpace: number; minTextContrast: number; own?: OwnRules };
  /** The scene every post of this kit stands on (shader-scene.ts). Missing: each post gets the next one. */
  scene?: string;
};

/**
 * A team's own rules, kept with the kit (update 40) and run as a seventh check on every post: words it never uses, a
 * line every post carries (a disclaimer), a handle every post mentions, and the logo's smallest width (% of the post's
 * width, 0 = no minimum). Empty fields are off.
 */
export type OwnRules = { banned: string[]; disclaimer: string; handle: string; minLogo: number };

export const SAMPLE_KIT: Kit = {
  version: 1,
  name: "Lumeo",
  ticker: "LUMEO",
  logo: { src: "/lumeo-icon.svg", aspect: 1 },
  colors: [
    { role: "ground", value: "#0B0A0A" },
    { role: "accent", value: "#FF6B35" },
    { role: "text", value: "#F4F1EA" },
  ],
  type: { display: "display", text: "text" },
  rules: { logoClearSpace: 0.5, minTextContrast: 4.5 },
};

export const MAX_COLORS = 4;

export const colorOf = (kit: Kit, role: ColorRole) => kit.colors.find((c) => c.role === role)?.value ?? null;
export const palette = (kit: Kit) => kit.colors.map((c) => c.value.toUpperCase());

/** The palette a generate request may carry: 1 to 4 exact hex values. Throws with a readable message. */
export function cleanPalette(v: unknown): string[] {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_COLORS || !v.every(isHex)) {
    throw new Error(`palette: 1 to ${MAX_COLORS} colors like "#3A1D5C"`);
  }
  return v.map((c) => c.toUpperCase());
}

/** Text and ground colors for a layout: the kit's own pair when it passes, else the kit pair with the best contrast. */
export function textPair(kit: Kit): { text: string; ground: string } {
  const text = colorOf(kit, "text"), ground = colorOf(kit, "ground");
  if (text && ground && contrast(text, ground) >= kit.rules.minTextContrast) return { text, ground };
  let best = { text: kit.colors[0].value, ground: kit.colors[0].value, ratio: 0 };
  for (const a of kit.colors) for (const b of kit.colors) {
    const r = contrast(a.value, b.value);
    if (r > best.ratio) best = { text: a.value, ground: b.value, ratio: r };
  }
  return { text: best.text, ground: best.ground };
}
