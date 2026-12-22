import React from "react";
import { Composition, registerRoot } from "remotion";
import { RebrandFilm, REBRAND_FRAMES } from "./RebrandFilm";

/** Rebrand all (/rebrand): its own entry. */
const RootRebrand: React.FC = () => <Composition id="Rebrand" component={RebrandFilm} durationInFrames={REBRAND_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRebrand);
