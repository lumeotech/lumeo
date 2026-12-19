import React from "react";
import { Composition, registerRoot } from "remotion";
import { RadarApi, RADAR_API_FRAMES } from "./RadarApi";

/** Radar for bots and automation: its own entry (render with src/index-radar-api.tsx). */
const RootRadarApi: React.FC = () => (
  <Composition id="RadarApi" component={RadarApi} durationInFrames={RADAR_API_FRAMES} fps={30} width={1920} height={1080} defaultProps={{ music: true }} />
);

registerRoot(RootRadarApi);
