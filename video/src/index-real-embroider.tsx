import React from "react";
import { Composition, registerRoot } from "remotion";
import { EMB_FRAMES, RealEmbroiderFilm } from "./RealEmbroiderFilm";

/** Embroider your logo (/embroider) from real takes of the page: its own entry. */
const RootRealEmbroider: React.FC = () => <Composition id="RealEmbroider" component={RealEmbroiderFilm} durationInFrames={EMB_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealEmbroider);
