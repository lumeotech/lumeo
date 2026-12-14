// Cast, from video/. First: node scripts/record-cast.mjs <playwright dir> turns, then the same with clips (and own, for CastColors)
// npx remotion render src/index-cast.tsx Cast ../brand/x/cast/cast.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
// npx remotion render src/index-cast.tsx CastColors ../brand/x/cast/cast-colors.mp4 (same flags), CastPons the same way (first: turns pons public/cast/pons.png "#0C1500,#00C805,#F5F5F7,#DFF7E1")
import React from "react";
import { Composition, registerRoot } from "remotion";
import { CAST_COLORS_FRAMES, CAST_FRAMES, CAST_PONS_FRAMES, CastColors, CastFilm, CastPons } from "./CastFilm";

registerRoot(() => (
  <>
    <Composition id="Cast" component={CastFilm} durationInFrames={CAST_FRAMES} fps={60} width={1920} height={1080} />
    <Composition id="CastColors" component={CastColors} durationInFrames={CAST_COLORS_FRAMES} fps={60} width={1920} height={1080} />
    <Composition id="CastPons" component={CastPons} durationInFrames={CAST_PONS_FRAMES} fps={60} width={1920} height={1080} />
  </>
));
