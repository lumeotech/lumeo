import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update42Pixel, UPDATE_42P_FRAMES } from "./Update42Pixel";

/** Update 42 in the pixel look on warm paper, as its own entry (render with src/index-42p.tsx). */
const Root42p: React.FC = () => <Composition id="Update42Pixel" component={Update42Pixel} durationInFrames={UPDATE_42P_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(Root42p);
