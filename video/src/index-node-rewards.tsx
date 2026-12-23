import React from "react";
import { Composition, registerRoot } from "remotion";
import { NodeRewardsFilm, NODE_FRAMES } from "./NodeRewardsFilm";

/** $LUMEO for Idlex node owners who run Lumeo jobs: its own entry. */
const RootNodeRewards: React.FC = () => <Composition id="NodeRewards" component={NodeRewardsFilm} durationInFrames={NODE_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootNodeRewards);
