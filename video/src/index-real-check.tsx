import React from "react";
import { Composition, registerRoot } from "remotion";
import { CHECK_FRAMES, RealCheckFilm } from "./RealCheckFilm";

const RootRealCheck: React.FC = () => <Composition id="RealCheck" component={RealCheckFilm} durationInFrames={CHECK_FRAMES} fps={30} width={1920} height={1080} />;
registerRoot(RootRealCheck);
