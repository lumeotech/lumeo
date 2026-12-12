// The intro film for brand video series (update 49b). See SeriesIntro.tsx.
// npx remotion render src/index-series-intro.tsx SeriesIntro ../brand/video/lumeo-brand-video-series.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
// npx remotion still src/index-series-intro.tsx SeriesIntro out.png --frame=580 --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { INTRO_FPS, INTRO_FRAMES, SeriesIntro } from "./SeriesIntro";

const Root: React.FC = () => <Composition id="SeriesIntro" component={SeriesIntro} durationInFrames={INTRO_FRAMES} fps={INTRO_FPS} width={1920} height={1080} />;
registerRoot(Root);
