// Entry for the motion-graphics recap only, so Root.tsx stays untouched. It draws with the site's own components, so
// render with the site config:
// npx remotion render src/index-recap-motion.tsx RecapMotion ../brand/video/lumeo-recap-motion.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { MOTION_FPS, MOTION_FRAMES, RecapMotion } from "./RecapMotion";

const RecapMotionRoot: React.FC = () => (
  <Composition id="RecapMotion" component={RecapMotion} durationInFrames={MOTION_FRAMES} fps={MOTION_FPS} width={1920} height={1080} />
);

registerRoot(RecapMotionRoot);
