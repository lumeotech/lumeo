import React, { useEffect, useRef, useState } from "react";
import { continueRender, delayRender, staticFile } from "remotion";
import { planCard } from "../../src/lib/cards.ts";
import { formatById } from "../../src/lib/formats.ts";
import { SAMPLE_KIT, type Kit } from "../../src/lib/kit.ts";
import { drawBrandSheet, drawPatternSheet } from "@/components/brand-sheet";
import { drawLayout, loadAssets } from "@/components/render";
import { DISPLAY, MONO, TEXT } from "./Ad";

/**
 * Stills of the identity-system tools, drawn by the site's own canvas code (src/components/brand-sheet.ts and
 * render.ts) on the Lumeo kit: the four pattern presets, the brand sheet and a poster card on the giant-crop pattern.
 * Render with src/index-identity.tsx --config=remotion.site.config.js.
 */
const LUMEO: Kit = { ...SAMPLE_KIT, ticker: "LUMEO", logo: { src: staticFile("teaser/lumeo-icon.svg"), aspect: 1 }, colors: [...SAMPLE_KIT.colors, { role: "extra", value: "#7B3FE4" }] };
const FONTS = `:root{--font-display:${DISPLAY};--font-text:${TEXT};--font-jetbrains:${MONO}}`;

/** A canvas the site's code draws into, holding the render until it is done. */
const Drawn: React.FC<{ draw: () => Promise<HTMLCanvasElement> }> = ({ draw }) => {
  const [handle] = useState(() => delayRender("drawing"));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void document.fonts.ready.then(draw).then((c) => {
      c.style.width = "100%";
      c.style.display = "block";
      box.current?.replaceChildren(c);
      continueRender(handle);
    });
  }, [draw, handle]);
  return <><style>{FONTS}</style><div ref={box} /></>;
};

export const PatternPresets: React.FC = () => <Drawn draw={() => drawPatternSheet(LUMEO, 3)} />;
export const IdentitySheet: React.FC = () => <Drawn draw={() => drawBrandSheet(LUMEO, 3)} />;
export const PosterCard: React.FC = () => (
  <Drawn draw={async () => {
    const l = planCard(LUMEO, formatById("square")!, { kicker: "LUMEO · NEW IN STUDIO", hero: "Logo pattern", heroLines: 2, sub: "Your own mark, never redrawn", proof: { line: "", qr: null } }, 1).find((x) => x.variant === "poster" && x.pass);
    if (!l) throw new Error("no poster card");
    const bg = { imageUrl: null, palette: LUMEO.colors.map((c) => c.value), seed: 2, style: "mark-giant" as const };
    const c = document.createElement("canvas");
    c.width = l.width; c.height = l.height;
    drawLayout(c.getContext("2d")!, l, await loadAssets(l, LUMEO.logo.src, bg), bg);
    return c;
  }} />
);
