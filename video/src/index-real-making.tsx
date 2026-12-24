import React from "react";
import { Composition, registerRoot } from "remotion";
import { RealMakingFilm, MAKING_FRAMES } from "./RealMakingFilm";

/** Making-of (/design) from real takes of the page: its own entry. */
const RootRealMaking: React.FC = () => <Composition id="RealMaking" component={RealMakingFilm} durationInFrames={MAKING_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealMaking);
