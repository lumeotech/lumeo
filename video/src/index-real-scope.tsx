import React from "react";
import { Composition, registerRoot } from "remotion";
import { RealScopeFilm, SCOPE_FRAMES } from "./RealScopeFilm";

/** Logo in sound (/scope) from real takes of the page: its own entry. */
const RootRealScope: React.FC = () => <Composition id="RealScope" component={RealScopeFilm} durationInFrames={SCOPE_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealScope);
