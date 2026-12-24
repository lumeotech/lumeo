import React from "react";
import { Composition, registerRoot } from "remotion";
import { RealStencilFilm, STENCIL_FRAMES } from "./RealStencilFilm";

/** Logo stencil (/stencil) from real takes of the page: its own entry. */
const RootRealStencil: React.FC = () => <Composition id="RealStencil" component={RealStencilFilm} durationInFrames={STENCIL_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealStencil);
