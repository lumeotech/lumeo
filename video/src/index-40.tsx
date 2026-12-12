import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update40, UPDATE_40_FRAMES } from "./Update40";

/** Update 40 (your own rules as a seventh check) in the light ad look, as its own entry (render with src/index-40.tsx). */
const Root40: React.FC = () => <Composition id="Update40" component={Update40} durationInFrames={UPDATE_40_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(Root40);
