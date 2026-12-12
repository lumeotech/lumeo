import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update40Motion, UPDATE_40_MOTION_FRAMES } from "./Update40Motion";

/** Update 40 (your own rules) as a dark 3D motion explainer (render with src/index-40m.tsx, --gl=angle --config=remotion.site.config.js). */
const Root: React.FC = () => <Composition id="Update40Motion" component={Update40Motion} durationInFrames={UPDATE_40_MOTION_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(Root);
