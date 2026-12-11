import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update39, UPDATE_39_FRAMES } from "./Update39";

/** Update 39 (a kit from your link) in the light ad look, as its own entry (render with src/index-39.tsx). */
const Root39: React.FC = () => <Composition id="Update39" component={Update39} durationInFrames={UPDATE_39_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(Root39);
