// Lumeo × Idlex: the collab video and the stats card in the badge style (IdlexBadges.tsx, the owner's pick on 12 Dec),
// and the kit's example posts (drawn by the site's own engine). Data: brand/x/idlex-collab (kit file, stats.json).
// Render with the site config.
// npx remotion render src/index-idlex.tsx LumeoXIdlexCollab ../brand/video/lumeo-x-idlex-v2.mp4 --codec h264 --crf 18 --config=remotion.site.config.js  (second cut, with music: IdlexCollab.tsx)
// npx remotion render src/index-idlex.tsx LumeoXIdlex ../brand/video/lumeo-x-idlex.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
// npx remotion still src/index-idlex.tsx IdlexStill out.png --props='{"kind":"card","format":"square"}' --config=remotion.site.config.js
import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import type { CardSpec } from "../../src/lib/cards.ts";
import { kitFromStored } from "../../src/lib/design/kits.ts";
import { formatById, type FormatId } from "../../src/lib/formats.ts";
import { planLayouts } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import LayoutSvg from "../../src/components/LayoutSvg";
import { DISPLAY, MONO, TEXT } from "./Ad";
import { BADGE_FPS, BADGE_FRAMES, LumeoXIdlexBadges, StatsBadgeStill } from "./IdlexBadges";
import { COLLAB_FPS, COLLAB_FRAMES, LumeoXIdlexCollab } from "./IdlexCollab";
import kitFile from "../../brand/x/idlex-collab/kit/idlex.lumeo-kit.json";
import stats from "../../brand/x/idlex-collab/stats.json";

const POST = "Idlex × Lumeo: Same team, now rendering on Idlex";

const SIZE: Record<string, [number, number]> = { "post-16x9": [1920, 1080], square: [1080, 1080], story: [1080, 1920] };
type StillProps = { kind: "card" | "post"; format: FormatId };

/** One export in the Idlex kit: the stats card (badge style), or the announcement post (Lumeo's engine). */
const IdlexStill: React.FC<StillProps> = ({ kind, format }) => {
  if (kind === "card") return <StatsBadgeStill spec={stats.spec as CardSpec} format={format} />;
  const kit = kitFromStored(kitFile as Parameters<typeof kitFromStored>[0]);
  const f = formatById(format)!;
  const ls = planLayouts(kit, f, parseAnnouncement(POST), 3, {});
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
    <Composition id="LumeoXIdlexCollab" component={LumeoXIdlexCollab} defaultProps={{ spec: stats.spec as CardSpec }} durationInFrames={COLLAB_FRAMES} fps={COLLAB_FPS} width={1920} height={1080} />
    <Composition id="LumeoXIdlex" component={LumeoXIdlexBadges} defaultProps={{ colors: kitFile.colors, spec: stats.spec as CardSpec }} durationInFrames={BADGE_FRAMES} fps={BADGE_FPS} width={1920} height={1080} />
    <Composition id="IdlexStill" component={IdlexStill} defaultProps={{ kind: "card", format: "post-16x9" } as StillProps} durationInFrames={1} fps={30} width={1920} height={1080}
      calculateMetadata={({ props }) => { const [width, height] = SIZE[props.format]; return { width, height }; }} />
  </>
);

registerRoot(Root);
