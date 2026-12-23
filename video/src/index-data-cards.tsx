import React from "react";
import { Composition, registerRoot } from "remotion";
import { DataCardsFilm, DATA_FRAMES } from "./DataCardsFilm";

/** Studio data cards (Self-reported badge, Stats from the chain, the QR recount): its own entry. */
const RootDataCards: React.FC = () => <Composition id="DataCards" component={DataCardsFilm} durationInFrames={DATA_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootDataCards);
