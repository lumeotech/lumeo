import React from "react";
import { Composition, registerRoot } from "remotion";
import { RadarPage, RADAR_PAGE_FRAMES } from "./RadarPage";

/** The new Radar Page (app shell, Live trace, Latest catch, case file, By original): its own entry, with and without music. */
const RootRadarPage: React.FC = () => (
  <>
    <Composition id="RadarPage" component={RadarPage} durationInFrames={RADAR_PAGE_FRAMES} fps={30} width={1920} height={1080} defaultProps={{ music: true }} />
    <Composition id="RadarPageSilent" component={RadarPage} durationInFrames={RADAR_PAGE_FRAMES} fps={30} width={1920} height={1080} defaultProps={{ music: false }} />
  </>
);

registerRoot(RootRadarPage);
