import React from "react";
import { Composition, registerRoot } from "remotion";
import { RadarPaste, RADAR_PASTE_FRAMES } from "./RadarPaste";

/** Paste any token link into Radar: its own entry (render with src/index-radar-paste.tsx). */
const RootRadarPaste: React.FC = () => (
  <Composition id="RadarPaste" component={RadarPaste} durationInFrames={RADAR_PASTE_FRAMES} fps={30} width={1920} height={1080} defaultProps={{ music: true }} />
);

registerRoot(RootRadarPaste);
