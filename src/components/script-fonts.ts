"use client";

import { notoCssUrl, notoFamilies } from "@/lib/scripts";

/**
 * The Noto fallbacks for scripts the kit faces do not draw (update 34), loaded only when a visual carries that script:
 * one Google Fonts stylesheet per family, added once to the page. Its faces are split by unicode-range, so only the
 * slices with the letters on the visual are downloaded.
 */

const sheets = new Map<string, Promise<void>>();

function addSheet(family: string): Promise<void> {
  let p = sheets.get(family);
  if (!p) {
    p = new Promise<void>((ok) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = notoCssUrl([family])!;
      link.dataset.script = family;
      link.onload = () => ok();
      link.onerror = () => ok(); // offline: the text still draws, in the kit face and the system's
      document.head.appendChild(link);
    });
    sheets.set(family, p);
  }
  return p;
}

/**
 * Makes the letters of these texts ready to draw on a canvas: the Noto families they need, and the kit faces' own
 * extended-Latin slices (Turkish, Vietnamese). Resolves true when something new was loaded, so a canvas can redraw.
 */
export async function loadScriptFonts(texts: string[], fonts: string[] = []): Promise<boolean> {
  if (typeof document === "undefined") return false;
  const sample = [...new Set(texts.filter((t) => /[^\u0000-\u007f]/.test(t)))].join(" ");
  if (!sample) return false;
  const families = notoFamilies(sample);
  await Promise.all(families.map(addSheet));
  const loads = [
    ...families.flatMap((f) => [400, 800].map((w) => `${w} 32px '${f}'`)),
    ...fonts,
  ];
  const got = await Promise.all(loads.map((f) => document.fonts.load(f, sample).then((fs) => fs.length > 0).catch(() => false)));
  return got.some(Boolean);
}
