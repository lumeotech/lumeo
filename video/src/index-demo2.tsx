import React from "react";
import { Composition, registerRoot } from "remotion";
import { DEMO2_FRAMES, Demo2 } from "./Demo2";

// "What Lumeo is for", demo v2 (120 BPM grid, UI sounds), on its own entry so Root.tsx stays untouched.
const RootDemo2: React.FC = () => <Composition id="Demo2" component={Demo2} durationInFrames={DEMO2_FRAMES} fps={30} width={1920} height={1080} />;
registerRoot(RootDemo2);
