import React from "react";
import { Composition, registerRoot } from "remotion";
import { RealSnapFilm, SNAP_FRAMES } from "./RealSnapFilm";

/** Snap a brand (/snap) from real takes of the live site: its own entry. */
const RootRealSnap: React.FC = () => <Composition id="RealSnap" component={RealSnapFilm} durationInFrames={SNAP_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealSnap);
