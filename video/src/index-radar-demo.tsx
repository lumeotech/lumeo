import React from "react";
import { Composition, registerRoot } from "remotion";
import { RadarDemo, RADAR_DEMO_FRAMES } from "./RadarDemo";

/** Copycat radar, how to use it: its own entry (render with src/index-radar-demo.tsx). */
const RootRadarDemo: React.FC = () => (
  <Composition id="RadarDemo" component={RadarDemo} durationInFrames={RADAR_DEMO_FRAMES} fps={30} width={1920} height={1080} />
);

registerRoot(RootRadarDemo);
