import React from "react";
import { Composition, registerRoot } from "remotion";
import { CrewFilm, CREW_FRAMES } from "./CrewFilm";

/** Crew photos (/crew): its own entry. */
const RootCrew: React.FC = () => <Composition id="Crew" component={CrewFilm} durationInFrames={CREW_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootCrew);
