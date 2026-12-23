import React from "react";
import { Composition, registerRoot } from "remotion";
import { HolderMosaicFilm, MOSAIC_FRAMES } from "./HolderMosaicFilm";

/** Holder mosaic on the /design canvas (holders read from the chain, drawn as the logo, one dot each): its own entry. */
const RootHolderMosaic: React.FC = () => <Composition id="HolderMosaic" component={HolderMosaicFilm} durationInFrames={MOSAIC_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootHolderMosaic);
