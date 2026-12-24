import React from "react";
import { Composition, registerRoot } from "remotion";
import { RealDuoFilm, DUO_FRAMES } from "./RealDuoFilm";

/** Two in one picture (/duo) from real takes of the page: its own entry. */
const RootRealDuo: React.FC = () => <Composition id="RealDuo" component={RealDuoFilm} durationInFrames={DUO_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealDuo);
