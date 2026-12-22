import React from "react";
import { Composition, registerRoot } from "remotion";
import { HoloFilm, HOLO_FRAMES } from "./HoloFilm";

/** Holo card (/holo): its own entry. */
const RootHolo: React.FC = () => <Composition id="Holo" component={HoloFilm} durationInFrames={HOLO_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootHolo);
