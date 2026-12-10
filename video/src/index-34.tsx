import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update34, UPDATE_34_FRAMES } from "./Update34";

/** Update 34 (Languages, wider) in the light ad look, as its own entry (render with src/index-34.tsx). */
const Root34: React.FC = () => <Composition id="Update34" component={Update34} durationInFrames={UPDATE_34_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(Root34);
