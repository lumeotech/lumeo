import React from "react";
import { Composition, registerRoot } from "remotion";
import { PRINT_FRAMES, RealPrintFilm } from "./RealPrintFilm";

/** Print your logo (/print) from real takes of the live site: its own entry. */
const RootRealPrint: React.FC = () => <Composition id="RealPrint" component={RealPrintFilm} durationInFrames={PRINT_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealPrint);
