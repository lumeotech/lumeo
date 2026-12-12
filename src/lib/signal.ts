import { blend, contrast, hexToRgb, rgbToHex } from "./color.ts";

/**
 * The Signal palette: monochrome (black, white, one grey) plus one signal color, the kit's own accent. The accent
 * keeps its hue and is lifted toward white only as far as it needs to read on black, so every pairing a layout can
 * make passes the kit's minimum contrast.
 */
export const SIGNAL_BLACK = "#0A0A0A";
export const SIGNAL_WHITE = "#FFFFFF";
const GREY = "#8C8C8C";

/** `hex` mixed toward white in 2% steps until it reaches `min` against `on` (the first step that does). */
function lift(hex: string, on: string, min: number): string {
  for (let t = 0; t <= 1; t += 0.02) {
    const c = rgbToHex(blend([255, 255, 255], hexToRgb(hex), t));
    if (contrast(c, on) >= min) return c;
  }
  return SIGNAL_WHITE;
}

/** [ground, accent, text, extra] like a stored kit: black ground, the lifted accent, white text, grey for small print. */
export function signalColors(accent: string, min = 4.5): string[] {
  return [SIGNAL_BLACK, lift(accent.toUpperCase(), SIGNAL_BLACK, min), SIGNAL_WHITE, lift(GREY, SIGNAL_BLACK, min)];
}

/**
 * Every foreground/background pairing a layout makes with the palette: text, accent and grey on the black ground, and
 * black ink on an accent block or a white tile (badges, the signal figure block, the proof QR).
 */
export function signalPairs(colors: string[]): { fg: string; bg: string; ratio: number }[] {
  const [black, accent, white, grey] = colors;
  const pairs: [string, string][] = [[white, black], [accent, black], [grey, black], [black, accent], [black, white]];
  return pairs.map(([fg, bg]) => ({ fg, bg, ratio: contrast(fg, bg) }));
}
