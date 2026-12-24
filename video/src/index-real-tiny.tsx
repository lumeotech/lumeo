import React from "react";
import { Composition, registerRoot } from "remotion";
import { RealTinyFilm, TINY_FRAMES } from "./RealTinyFilm";

/** Logo in a tweet (/tiny) from real takes of the page: its own entry. */
const RootRealTiny: React.FC = () => <Composition id="RealTiny" component={RealTinyFilm} durationInFrames={TINY_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealTiny);
