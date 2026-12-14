// Cast, from video/. First: node scripts/record-cast.mjs <playwright dir> turns, then the same with clips
// npx remotion render src/index-cast.tsx Cast ../brand/x/cast/cast.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { CAST_FRAMES, CastFilm } from "./CastFilm";

registerRoot(() => <Composition id="Cast" component={CastFilm} durationInFrames={CAST_FRAMES} fps={60} width={1920} height={1080} />);
