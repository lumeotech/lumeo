// Entry for the recap video only, so Root.tsx stays untouched.
// Render: npx remotion render src/index-recap.tsx Recap ../brand/video/lumeo-recap.mp4 --codec h264 --crf 18
import React from "react";
import { Composition, registerRoot } from "remotion";
import { RECAP_FPS, RECAP_FRAMES, Recap } from "./Recap";

const RecapRoot: React.FC = () => (
  <Composition id="Recap" component={Recap} durationInFrames={RECAP_FRAMES} fps={RECAP_FPS} width={1920} height={1080} />
);

registerRoot(RecapRoot);
