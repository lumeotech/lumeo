import React from "react";
import { Composition, registerRoot } from "remotion";
import { HomeNew, HOME_NEW_FRAMES } from "./HomeNew";

/** The new lumeo.technology home in the light ad look, as its own entry (render with src/index-home.tsx). */
const RootHome: React.FC = () => <Composition id="HomeNew" component={HomeNew} durationInFrames={HOME_NEW_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootHome);
