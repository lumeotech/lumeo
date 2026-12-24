import React from "react";
import { Composition, registerRoot } from "remotion";
import { PYRAMID_FRAMES, RealPyramidFilm } from "./RealPyramidFilm";

/** Phone hologram (/pyramid) from real takes of the page: its own entry. */
const RootRealPyramid: React.FC = () => <Composition id="RealPyramid" component={RealPyramidFilm} durationInFrames={PYRAMID_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealPyramid);
