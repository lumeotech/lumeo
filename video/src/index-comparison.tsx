// The comparison post (two hours by hand, or one sentence in Lumeo). It draws with the site's own components, so render
// with the site config:
// npx remotion render src/index-comparison.tsx Comparison ../brand/video/lumeo-comparison.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { COMPARISON_FRAMES, Comparison } from "./Comparison";

const Root: React.FC = () => <Composition id="Comparison" component={Comparison} durationInFrames={COMPARISON_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(Root);
