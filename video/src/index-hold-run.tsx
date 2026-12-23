import React from "react";
import { Composition, registerRoot } from "remotion";
import { HoldRunFilm, HOLD_RUN_FRAMES } from "./HoldRunFilm";

/** One $LUMEO holder, two ways in (hold for NVDA, run a node for $LUMEO): its own entry. */
const RootHoldRun: React.FC = () => <Composition id="HoldRun" component={HoldRunFilm} durationInFrames={HOLD_RUN_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootHoldRun);
