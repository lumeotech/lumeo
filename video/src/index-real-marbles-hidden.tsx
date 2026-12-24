import React from "react";
import { Composition, registerRoot } from "remotion";
import { HIDDEN_FRAMES, RealHiddenFilm } from "./RealHiddenFilm";
import { MARBLES_FRAMES, RealMarblesFilm } from "./RealMarblesFilm";

/** Marble drop (/marbles) and Hidden logo (/hidden) from real takes of the pages: their own entry. */
const RootRealMarblesHidden: React.FC = () => (
  <>
    <Composition id="RealMarbles" component={RealMarblesFilm} durationInFrames={MARBLES_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="RealHidden" component={RealHiddenFilm} durationInFrames={HIDDEN_FRAMES} fps={30} width={1920} height={1080} />
  </>
);

registerRoot(RootRealMarblesHidden);
