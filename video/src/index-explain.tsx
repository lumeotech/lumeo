import React from "react";
import { Composition, registerRoot } from "remotion";
import { EXPLAINER_FRAMES, Explainer } from "./Explainer";

/** "What Lumeo is for", as its own entry (render with src/index-explain.tsx). */
const RootExplain: React.FC = () => <Composition id="Explainer" component={Explainer} durationInFrames={EXPLAINER_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootExplain);
