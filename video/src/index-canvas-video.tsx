import React from "react";
import { Composition, registerRoot } from "remotion";
import { CanvasVideo, CANVAS_VIDEO_FRAMES } from "./CanvasVideo";

/** A design becomes a brand video (the /design timeline): its own entry. */
const RootCanvasVideo: React.FC = () => (
  <Composition id="CanvasVideo" component={CanvasVideo} durationInFrames={CANVAS_VIDEO_FRAMES} fps={30} width={1920} height={1080} defaultProps={{ music: true }} />
);

registerRoot(RootCanvasVideo);
