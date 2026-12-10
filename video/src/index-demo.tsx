import React from "react";
import { Composition, registerRoot } from "remotion";
import { DEMO_FRAMES, Demo } from "./Demo";

/** "What Lumeo is for", the cinematic demo, as its own entry (render with src/index-demo.tsx and --gl=angle). */
const RootDemo: React.FC = () => <Composition id="Demo" component={Demo} durationInFrames={DEMO_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootDemo);
