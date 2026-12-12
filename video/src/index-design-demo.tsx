// The new editor, in 32 seconds (DesignDemo.tsx). Render with the site config:
// npx remotion render src/index-design-demo.tsx DesignDemo ../brand/video/lumeo-design-demo.mp4 --codec h264 --crf 16 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { DEMO_FPS, DESIGN_DEMO_FRAMES, DesignDemo } from "./DesignDemo";

const Root: React.FC = () => <Composition id="DesignDemo" component={DesignDemo} durationInFrames={DESIGN_DEMO_FRAMES} fps={DEMO_FPS} width={1920} height={1080} />;

registerRoot(Root);
