// Lumeo × Idlex: the collab video (the collab template with Idlex's kit and its stats card) and the kit's example
// exports. Everything is drawn by the site's own engine from brand/x/idlex-collab (the kit file and stats.json), so
// render with the site config.
// npx remotion render src/index-idlex.tsx LumeoXIdlex ../brand/video/lumeo-x-idlex.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
// npx remotion still src/index-idlex.tsx IdlexStill out.png --props='{"kind":"card","format":"square"}' --config=remotion.site.config.js
import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { planCard, type CardSpec } from "../../src/lib/cards.ts";
import { kitFromStored } from "../../src/lib/design/kits.ts";
import { formatById, type FormatId } from "../../src/lib/formats.ts";
import { planLayouts } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import LayoutSvg from "../../src/components/LayoutSvg";
import { DISPLAY, MONO, TEXT } from "./Ad";
import { COLLAB_FPS, Collab, collabFrames, type CollabProps } from "./Collab";
import kitFile from "../../brand/x/idlex-collab/kit/idlex.lumeo-kit.json";
import stats from "../../brand/x/idlex-collab/stats.json";

const [ground, accent, text, extra] = kitFile.colors;
const POST = "Idlex × Lumeo: Same team, now rendering on Idlex";

export const IDLEX_COLLAB: CollabProps = {
  partnerName: "Idlex",
  partnerLogo: "collab/idlex-mark.svg",
  partnerColors: { ground, accent, text, extra },
  partnerUrl: "idlex.network",
  lines: [
    "Lumeo and Idlex are built by the same team",
    "Idlex's brand kit, built from one link",
    "Lumeo's sd15 backgrounds now render on Idlex",
    "Idlex stats cards, every figure with its source",
  ],
  post: POST,
  endLine: "Designed in Lumeo. Rendered on Idlex.",
  card: stats.spec as CardSpec,
};

const SIZE: Record<string, [number, number]> = { "post-16x9": [1920, 1080], square: [1080, 1080], story: [1080, 1920] };
type StillProps = { kind: "card" | "post"; format: FormatId };

/** One export in the Idlex kit: the stats card, or the announcement post. */
const IdlexStill: React.FC<StillProps> = ({ kind, format }) => {
  const kit = kitFromStored(kitFile as Parameters<typeof kitFromStored>[0]);
  const f = formatById(format)!;
  const ls = kind === "card" ? planCard(kit, f, stats.spec as CardSpec) : planLayouts(kit, f, parseAnnouncement(POST), 3, {});
  const l = ls.find((x) => x.pass);
  if (!l) throw new Error(`no layout passes for ${kind} ${format}`);
  const vars = { "--font-display": DISPLAY, "--font-text": TEXT, "--font-jetbrains": MONO } as React.CSSProperties;
  return (
    <AbsoluteFill style={vars}>
      <LayoutSvg layout={l} logoSrc={kit.logo.src} bg={{ imageUrl: null, palette: kit.colors.map((c) => c.value), seed: 3, style: "glow" }} label={`Idlex ${kind}`} />
    </AbsoluteFill>
  );
};

const Root: React.FC = () => (
  <>
    <Composition id="LumeoXIdlex" component={Collab} defaultProps={IDLEX_COLLAB} durationInFrames={collabFrames(IDLEX_COLLAB)} fps={COLLAB_FPS} width={1920} height={1080} />
    <Composition id="IdlexStill" component={IdlexStill} defaultProps={{ kind: "card", format: "post-16x9" } as StillProps} durationInFrames={1} fps={30} width={1920} height={1080}
      calculateMetadata={({ props }) => { const [width, height] = SIZE[props.format]; return { width, height }; }} />
  </>
);

registerRoot(Root);
