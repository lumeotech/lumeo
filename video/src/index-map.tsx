import React from "react";
import { Composition, registerRoot } from "remotion";
import { MapFilm, MAP_FRAMES } from "./MapFilm";

/** The map (/map): its own entry. */
const RootMap: React.FC = () => <Composition id="Map" component={MapFilm} durationInFrames={MAP_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootMap);
