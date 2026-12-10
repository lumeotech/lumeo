import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update35, UPDATE_35_FRAMES } from "./Update35";

/** Update 35 (On brand, with proof) in the light ad look, as its own entry (render with src/index-35.tsx). */
const Root35: React.FC = () => <Composition id="Update35" component={Update35} durationInFrames={UPDATE_35_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(Root35);
