import React from "react";
import { Composition, registerRoot } from "remotion";
import { DRONES_FRAMES, RealDronesFilm } from "./RealDronesFilm";

/** Film 36: /drones recorded on the live site, with the page's own 1080p export. Its own entry. */
const RootRealDrones: React.FC = () => <Composition id="RealDrones" component={RealDronesFilm} durationInFrames={DRONES_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealDrones);
