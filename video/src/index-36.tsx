import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update36, UPDATE_36_FRAMES } from "./Update36";

/** Update 36 (What is Lumeo) in the light ad look, as its own entry (render with src/index-36.tsx). */
const Root36: React.FC = () => <Composition id="Update36" component={Update36} durationInFrames={UPDATE_36_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(Root36);
